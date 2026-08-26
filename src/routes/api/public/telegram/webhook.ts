import { createFileRoute } from "@tanstack/react-router";
import { parseCaption } from "@/lib/telegram-caption";
import { normalizeName } from "@/lib/normalize";
import { normalizeSportForStorage } from "@/lib/bet-image-parser.server";
import {
  answerCallback,
  deriveWebhookSecret,
  downloadPhotoAsDataUrl,
  editMessageText,
  parseBetFromImage,
  safeEqual,
  sendMessage,
} from "@/lib/telegram.server";
import {
  DRAFT_FIELDS,
  draftConfidence,
  draftKeyboard,
  draftText,
  fieldsKeyboard,
  findDuplicateReasons,
  parseFieldValue,
  type DraftField,
  type DraftPayload,
} from "@/lib/telegram-drafts.server";
import {
  alertsMuted,
  evaluateRisk,
  reportBanca,
  reportCasa,
  reportHoje,
  reportResumo,
  reportRisco,
  reportSemana,
  reportTipster,
  money,
} from "@/lib/telegram-reports.server";

type SupabaseAdmin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

type LookupTableName = "tipsters" | "bookmakers" | "sports" | "bankrolls";

type Prefs = {
  detect_bookmaker_from_image: boolean;
  last_bookmaker_id: string | null;
  last_tipster_id: string | null;
  last_bankroll_id: string | null;
};

const STATUS_LABEL: Record<string, string> = {
  pendente: "⏳ Pendente",
  green: "✅ Green",
  meio_green: "🟢 Meio Green",
  red: "❌ Red",
  meio_red: "🔴 Meio Red",
  anulada: "⚪ Anulada",
  cashout: "🪙 Cashout",
};

const STATUS_ALIASES: Record<string, string> = {
  green: "green",
  ganhou: "green",
  ganha: "green",
  win: "green",
  "meio green": "meio_green",
  meiogreen: "meio_green",
  "half green": "meio_green",
  red: "red",
  perdeu: "red",
  loss: "red",
  lose: "red",
  "meio red": "meio_red",
  meiored: "meio_red",
  "half red": "meio_red",
  void: "anulada",
  anulada: "anulada",
  anulado: "anulada",
  devolvida: "anulada",
  cancelada: "anulada",
  cashout: "cashout",
  pendente: "pendente",
};

const HELP = `Eu registro suas apostas na sua planilha pela <b>foto do bilhete</b>.

━━━ 1) Pela foto do bilhete ━━━

Só mandar a imagem do bilhete aqui no chat. Eu leio os dados (casa, jogo, odd, valor…) e registro sozinho. Acompanhe o processamento com /fila.

A legenda é opcional. Se mandar só a imagem, eu detecto a casa pela foto e uso sua banca padrão.

💎 Para bilhetes longos ou com letras pequenas, envie a print como <b>arquivo</b> (sem compressão). Assim a leitura fica mais precisa.

💡 Prefere não usar a detecção pela foto? Desligue em /config — aí eu repito a casa da sua última aposta quando a legenda não informar uma. No envio em massa, informe a casa uma vez e as próximas repetem casa e tipster.

<b>Modo simples (sem prefixo)</b>
<pre>bet365
joão</pre>
Mande 2 linhas na ordem: <b>1ª linha = casa de aposta</b>, <b>2ª linha = tipster</b>. Se mandar só uma linha, ela é a casa.

<b>Modo explícito (com prefixo)</b>
Use prefixos pra escolher a banca ou trocar a ordem das linhas. Não diferencia maiúscula/minúscula:
• <code>c:</code> ou <code>casa:</code> → casa
• <code>t:</code> ou <code>tipster:</code> → tipster
• <code>b:</code> ou <code>banca:</code> → banca

<b>Exemplos</b>
Só trocar a banca (casa vem da imagem):
<pre>b: trader</pre>
Casa + banca:
<pre>bet365
b: trader</pre>
Tudo, em qualquer ordem:
<pre>b: trader
c: bet365
t: joão</pre>

⚠️ Banca só funciona com prefixo (<code>b:</code> ou <code>banca:</code>) — sem ele, o nome vira tipster.

━━━ 2) Revisão antes de salvar ━━━

Quando a leitura ficar com baixa confiança, ou parecer repetida, eu mostro um resumo com os botões <b>✅ Confirmar</b>, <b>✏️ Editar</b> e <b>🚫 Cancelar</b>. Na edição você escolhe o campo e me manda só o novo valor.

Quer revisar <i>sempre</i> antes de salvar? Use /confirmacao.

━━━ 3) Relatórios rápidos ━━━
/resumo — resultado do mês, ROI e sequência
/hoje — abrir as pendentes de hoje no painel
/semana — resultado dos últimos 7 dias
/banca — saldo por casa e banca total
/tipster NOME — desempenho de um tipster
/casa NOME — desempenho de uma casa
/risco — limites e alertas de gestão

━━━ 4) Alertas e lembretes ━━━
/lembretes — lembrete de pendentes e resumo diário
/limite stake 100 — ajusta limites (stake, perda, casa, reds, abertas)
/silenciar 12 — pausa alertas por algumas horas

Outros comandos:
/fila — prints na fila, com cancelamento em massa
/cancelarfila — cancela o que ainda não foi processado
/revisar — reenvia as leituras aguardando revisão
/pendentes — todas as apostas pendentes, com botões de status
/config — ligar/desligar a detecção da casa pela foto
/ultimas — últimas apostas com botões de resultado
/cancelar — encerra uma edição em andamento
/status — ver vinculação
/vincular CODIGO — vincular este chat (código na página Cadastros do site)
/limparapostas — apaga TODAS as apostas da sua planilha`;

function keyboard(betId: string, currentStatus: string) {
  const row = (items: [string, string][]) =>
    items.map(([label, status]) => ({ text: label, callback_data: `s|${status}|${betId}` }));

  // Depois que o resultado é marcado, o lucro é calculado automaticamente e o
  // status deixa de ser editável pelo bot: só sobra a edição dos demais campos.
  if (currentStatus !== "pendente") {
    return { inline_keyboard: [row([["✏️ Editar", "edit"]])] };
  }

  return {
    inline_keyboard: [
      row([
        ["✅ Green", "green"],
        ["🟢 Meio Green", "meio_green"],
      ]),
      row([
        ["❌ Red", "red"],
        ["🔴 Meio Red", "meio_red"],
      ]),
      row([
        ["⚪ Void/Anulada", "anulada"],
        ["✏️ Editar", "edit"],
      ]),
    ],
  };
}

async function getAdmin(): Promise<SupabaseAdmin> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function findUserByChat(admin: SupabaseAdmin, chatId: number) {
  const { data } = await admin.from("telegram_links").select("user_id").eq("chat_id", chatId).maybeSingle();
  return data?.user_id ?? null;
}

async function resolveLookup(
  admin: SupabaseAdmin,
  table: LookupTableName,
  userId: string,
  name: string | null,
): Promise<string | null> {
  const clean = name?.trim();
  if (!clean) return null;
  // Evita duplicidade: compara pela chave normalizada (sem acento/plural/pontuação).
  const key = normalizeName(clean);
  const { data: candidates } = await admin
    .from(table)
    .select("id, name")
    .eq("user_id", userId);
  const existing = (candidates ?? []).find((row) => normalizeName(row.name) === key);
  if (existing?.id) return existing.id;
  const { data: created, error } = await admin
    .from(table)
    .insert({ name: clean, user_id: userId })
    .select("id")
    .single();
  if (error) {
    console.error(`resolveLookup(${table}) failed: ${error.message}`);
    return null;
  }
  return created?.id ?? null;
}

async function getPrefs(admin: SupabaseAdmin, userId: string): Promise<Prefs> {
  const { data } = await admin
    .from("telegram_prefs")
    .select("detect_bookmaker_from_image, last_bookmaker_id, last_tipster_id, last_bankroll_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (data) return data as Prefs;
  const { data: created } = await admin
    .from("telegram_prefs")
    .insert({ user_id: userId })
    .select("detect_bookmaker_from_image, last_bookmaker_id, last_tipster_id, last_bankroll_id")
    .single();
  return (
    (created as Prefs | null) ?? {
      detect_bookmaker_from_image: true,
      last_bookmaker_id: null,
      last_tipster_id: null,
      last_bankroll_id: null,
    }
  );
}

async function bookmakerNames(admin: SupabaseAdmin, userId: string): Promise<string[]> {
  const { data } = await admin.from("bookmakers").select("name").eq("user_id", userId);
  return (data ?? []).map((row) => row.name);
}

function configKeyboard(enabled: boolean) {
  return {
    inline_keyboard: [
      [
        {
          text: enabled ? "🖼️ Detecção da casa pela foto: LIGADA" : "🖼️ Detecção da casa pela foto: DESLIGADA",
          callback_data: `cfg|detect|${enabled ? "off" : "on"}`,
        },
      ],
    ],
  };
}

function configText(enabled: boolean) {
  return (
    "<b>⚙️ Configurações</b>\n\n" +
    (enabled
      ? "Detecção da casa pela foto está <b>ligada</b>: quando a legenda não informar a casa, eu uso a que aparecer na imagem."
      : "Detecção da casa pela foto está <b>desligada</b>: quando a legenda não informar a casa, eu repito a casa da sua última aposta.") +
    "\n\nToque no botão para alternar."
  );
}

function saoPauloDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = parts.reduce<Record<string, string>>((result, part) => {
    if (part.type !== "literal") result[part.type] = part.value;
    return result;
  }, {});
  return `${values["year"]}-${values["month"]}-${values["day"]}`;
}

function betSummary(
  bet: {
    bet_date: string;
    entry: string;
    market: string | null;
    odd: number;
    stake: number;
    status: string;
    profit: number;
  },
  extras: {
    tipster?: string | null;
    bookmaker?: string | null;
    sport?: string | null;
    bankroll?: string | null;
  },
) {
  const money = (value: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);

  const escapeHtml = (value: string | number | null | undefined) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;");

  const value = (candidate: string | null | undefined, fallback: string) =>
    escapeHtml(candidate?.trim() || fallback);

  const sport = value(extras.sport, "Esporte não informado");
  const bookmaker = value(extras.bookmaker, "Casa não informada");
  const tipster = value(extras.tipster, "Aposta própria");
  const entry = value(bet.entry, "Entrada não identificada");
  const market = value(bet.market, "Mercado não informado");
  const date = bet.bet_date ? String(bet.bet_date).split("-").reverse().join("/") : "Data não informada";

  return [
    `🏠 ${bookmaker}`,
    `📆 ${date}`,
    `🆚 ${entry}`,
    `⚽ ${sport}`,
    `📌 ${market}`,
    `🏷️ ${Number(bet.odd).toFixed(2)} 💰 ${money(bet.stake)}`,
    `👨‍💻 ${tipster}`,
    `Status: ${STATUS_LABEL[bet.status] ?? escapeHtml(bet.status)} · ${bet.profit >= 0 ? "Lucro" : "Prejuízo"}: ${money(bet.profit)}`,
  ].join("\n");
}

async function handleStatusUpdate(admin: SupabaseAdmin, userId: string, betId: string, status: string) {
  const { data, error } = await admin
    .from("bets")
    .update({ status: status as never })
    .eq("id", betId)
    .eq("user_id", userId)
    .select("id, bet_date, entry, market, odd, stake, status, profit, tipster_id, bookmaker_id, sport_id, bankroll_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const names = await lookupNames(admin, data);
  return { bet: data, text: betSummary(data as never, names) };
}

async function lookupNames(
  admin: SupabaseAdmin,
  bet: {
    tipster_id: string | null;
    bookmaker_id: string | null;
    sport_id: string | null;
    bankroll_id?: string | null;
  },
) {
  const one = async (table: LookupTableName, id: string | null) => {
    if (!id) return null;
    const { data } = await admin.from(table).select("name").eq("id", id).maybeSingle();
    return data?.name ?? null;
  };
  return {
    tipster: await one("tipsters", bet.tipster_id),
    bookmaker: await one("bookmakers", bet.bookmaker_id),
    sport: await one("sports", bet.sport_id),
    bankroll: await one("bankrolls", bet.bankroll_id ?? null),
  };
}

// ===================== REVISÃO, EDIÇÃO GUIADA E RISCO =====================

type FullPrefs = Prefs & {
  require_confirmation: boolean;
  pending_alert_hours: number;
  daily_summary_hour: number;
  max_open_bets: number;
  max_stake: number;
  max_daily_loss: number;
  max_red_streak: number;
  max_house_exposure: number;
  alerts_muted_until: string | null;
};

type DraftRow = {
  id: string;
  chat_id: number;
  message_id: number | null;
  job_id: string | null;
  file_id: string | null;
  file_unique_id: string | null;
  payload: DraftPayload;
  confidence: number | null;
  status: string;
};

async function getFullPrefs(admin: SupabaseAdmin, userId: string): Promise<FullPrefs> {
  await getPrefs(admin, userId); // garante que a linha existe
  const { data } = await admin.from("telegram_prefs").select("*").eq("user_id", userId).maybeSingle();
  return data as unknown as FullPrefs;
}

function muteKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "🔇 2h", callback_data: "mute|2" },
        { text: "🔇 12h", callback_data: "mute|12" },
        { text: "🔇 24h", callback_data: "mute|24" },
        { text: "🔔 Reativar", callback_data: "mute|0" },
      ],
    ],
  };
}

function remindersText(prefs: FullPrefs) {
  const muted = prefs.alerts_muted_until && new Date(prefs.alerts_muted_until).getTime() > Date.now();
  return [
    "<b>⏰ Lembretes e alertas</b>",
    "",
    `Aviso de pendentes: ${prefs.pending_alert_hours > 0 ? `após <b>${prefs.pending_alert_hours}h</b>` : "<b>desligado</b>"}`,
    `Resumo diário: ${prefs.daily_summary_hour >= 0 ? `às <b>${String(prefs.daily_summary_hour).padStart(2, "0")}:00</b>` : "<b>desligado</b>"}`,
    `Alerta de muitas apostas abertas: ${prefs.max_open_bets > 0 ? `acima de <b>${prefs.max_open_bets}</b>` : "<b>desligado</b>"}`,
    `Confirmação antes de salvar: <b>${prefs.require_confirmation ? "ligada" : "desligada"}</b>`,
    muted ? "\n🔇 Alertas silenciados temporariamente." : "",
    "\nToque para ajustar. Limites de risco em /limites.",
  ]
    .filter(Boolean)
    .join("\n");
}

function remindersKeyboard(prefs: FullPrefs) {
  const mark = (active: boolean, label: string) => (active ? `• ${label} •` : label);
  return {
    inline_keyboard: [
      [
        { text: mark(prefs.pending_alert_hours === 6, "Pendentes 6h"), callback_data: "rem|hours|6" },
        { text: mark(prefs.pending_alert_hours === 12, "12h"), callback_data: "rem|hours|12" },
        { text: mark(prefs.pending_alert_hours === 24, "24h"), callback_data: "rem|hours|24" },
        { text: mark(prefs.pending_alert_hours === 0, "Off"), callback_data: "rem|hours|0" },
      ],
      [
        { text: mark(prefs.daily_summary_hour === 9, "Resumo 09h"), callback_data: "rem|summary|9" },
        { text: mark(prefs.daily_summary_hour === 21, "21h"), callback_data: "rem|summary|21" },
        { text: mark(prefs.daily_summary_hour === 23, "23h"), callback_data: "rem|summary|23" },
        { text: mark(prefs.daily_summary_hour < 0, "Off"), callback_data: "rem|summary|-1" },
      ],
      [
        { text: mark(prefs.max_open_bets === 10, "Abertas 10"), callback_data: "rem|open|10" },
        { text: mark(prefs.max_open_bets === 15, "15"), callback_data: "rem|open|15" },
        { text: mark(prefs.max_open_bets === 25, "25"), callback_data: "rem|open|25" },
        { text: mark(prefs.max_open_bets === 0, "Off"), callback_data: "rem|open|0" },
      ],
      [{ text: "🔇 Silenciar alertas por 12h", callback_data: "mute|12" }],
    ],
  };
}

async function loadDraft(admin: SupabaseAdmin, userId: string, draftId: string): Promise<DraftRow | null> {
  if (!draftId) return null;
  const { data } = await admin
    .from("telegram_drafts")
    .select("id, chat_id, message_id, job_id, file_id, file_unique_id, payload, confidence, status")
    .eq("id", draftId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  return { ...data, payload: (data.payload ?? {}) as unknown as DraftPayload } as DraftRow;
}

async function setSession(
  admin: SupabaseAdmin,
  chatId: number,
  userId: string,
  mode: "edit_draft" | "edit_bet",
  targetId: string,
  field: string,
) {
  await admin.from("telegram_sessions").upsert(
    {
      chat_id: chatId,
      user_id: userId,
      mode,
      draft_id: mode === "edit_draft" ? targetId : null,
      bet_id: mode === "edit_bet" ? targetId : null,
      field,
    },
    { onConflict: "chat_id" },
  );
}

async function clearSession(admin: SupabaseAdmin, chatId: number) {
  await admin.from("telegram_sessions").delete().eq("chat_id", chatId);
}

async function getSession(admin: SupabaseAdmin, chatId: number, userId: string) {
  const { data } = await admin
    .from("telegram_sessions")
    .select("chat_id, mode, draft_id, bet_id, field")
    .eq("chat_id", chatId)
    .eq("user_id", userId)
    .maybeSingle();
  return data ?? null;
}

async function pendingQueueCount(admin: SupabaseAdmin, userId: string): Promise<number> {
  const { count } = await admin
    .from("telegram_jobs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("status", ["pending", "processing"]);
  return count ?? 0;
}

async function cancelQueue(admin: SupabaseAdmin, userId: string): Promise<number> {
  const { data } = await admin
    .from("telegram_jobs")
    .update({ status: "cancelled", error: "cancelado pelo usuário" })
    .eq("user_id", userId)
    .in("status", ["pending"])
    .select("id");
  return data?.length ?? 0;
}

/** Envia os alertas de risco (respeitando o silenciamento). */
async function riskFollowUp(
  admin: SupabaseAdmin,
  userId: string,
  chatId: number,
  prefs: FullPrefs,
  context: { stake?: number; bookmakerId?: string | null },
) {
  if (alertsMuted(prefs)) return;
  try {
    const alerts = await evaluateRisk(admin, userId, prefs, context);
    if (!alerts.length) return;
    await sendMessage(
      chatId,
      `🛡️ <b>Alerta de gestão de risco</b>\n${alerts.map((item) => `• ${item}`).join("\n")}\n\nVeja tudo em /risco.`,
      muteKeyboard(),
    );
  } catch (error) {
    console.error("[TELEGRAM] falha ao avaliar risco", error);
  }
}

/** Salva o rascunho como aposta, checando duplicidade (a menos que force). */
async function saveDraftBet(
  admin: SupabaseAdmin,
  draft: DraftRow,
  options: { force?: boolean; messageId?: number },
) {
  const chatId = Number(draft.chat_id);
  const userId = (await findUserByChat(admin, chatId)) ?? "";
  if (!userId) return;
  const payload = draft.payload;

  if (!options.force) {
    const reasons = await findDuplicateReasons(admin, userId, payload, draft.file_unique_id);
    if (reasons.length) {
      const text = draftText(payload, draft.confidence ?? 1, {
        title: "⚠️ Possível aposta duplicada",
        warnings: reasons,
      });
      if (options.messageId) await editMessageText(chatId, options.messageId, text, draftKeyboard(draft.id, { duplicate: true }));
      else await sendMessage(chatId, text, draftKeyboard(draft.id, { duplicate: true }));
      return;
    }
  }

  if (!payload.entry || payload.odd == null || payload.stake == null) {
    await sendMessage(chatId, "⚠️ Faltam entrada, odd ou stake. Toque em ✏️ Editar para completar.");
    return;
  }

  const prefs = await getFullPrefs(admin, userId);
  const bookmakerId = (await resolveLookup(admin, "bookmakers", userId, payload.bookmaker)) ?? prefs.last_bookmaker_id;
  const tipsterId = (await resolveLookup(admin, "tipsters", userId, payload.tipster)) ?? prefs.last_tipster_id;
  const bankrollId = (await resolveLookup(admin, "bankrolls", userId, payload.bankroll)) ?? prefs.last_bankroll_id;
  const sportId = await resolveLookup(admin, "sports", userId, normalizeSportForStorage(payload.sport));

  const { data: bet, error } = await admin
    .from("bets")
    .insert({
      user_id: userId,
      bet_date: payload.date ?? saoPauloDate(),
      tipster_id: tipsterId,
      bookmaker_id: bookmakerId,
      sport_id: sportId,
      bankroll_id: bankrollId,
      entry: payload.entry,
      market: payload.market,
      odd: payload.odd,
      stake: payload.stake,
      status: "pendente" as never,
      source: "telegram",
      telegram_file_unique_id: draft.file_unique_id,
    })
    .select("id, bet_date, entry, market, odd, stake, status, profit, tipster_id, bookmaker_id, sport_id, bankroll_id")
    .single();

  if (error || !bet) {
    console.error("[SUPABASE] Erro ao salvar aposta do rascunho:", error);
    if (draft.job_id) {
      await admin.from("telegram_jobs").update({ status: "error", error: error?.message ?? "falha ao salvar" }).eq("id", draft.job_id);
    }
    await sendMessage(chatId, "⚠️ Não consegui salvar a aposta. Use o botão Tentar novamente na fila (/fila).");
    return;
  }

  await admin
    .from("telegram_prefs")
    .update({ last_bookmaker_id: bookmakerId, last_tipster_id: tipsterId, last_bankroll_id: bankrollId })
    .eq("user_id", userId);
  await admin.from("telegram_drafts").update({ status: "saved", bet_id: bet.id }).eq("id", draft.id);
  if (draft.job_id) {
    await admin.from("telegram_jobs").update({ status: "done", bet_id: bet.id, error: null }).eq("id", draft.job_id);
  }
  await clearSession(admin, chatId);

  const names = await lookupNames(admin, bet);
  const text = "✅ <b>Aposta registrada!</b>\n\n" + betSummary(bet as never, names) + "\n\nMarque o resultado quando encerrar:";
  if (options.messageId) await editMessageText(chatId, options.messageId, text, keyboard(bet.id, bet.status as string));
  else await sendMessage(chatId, text, keyboard(bet.id, bet.status as string));

  const queue = await pendingQueueCount(admin, userId);
  if (queue > 0) await sendMessage(chatId, `🗂️ Ainda processando <b>${queue}</b> item(ns) da fila.`);

  await riskFollowUp(admin, userId, chatId, prefs, { stake: Number(payload.stake), bookmakerId });
}

/** Cria o rascunho e envia o resumo para revisão. */
async function requestDraftReview(
  admin: SupabaseAdmin,
  userId: string,
  chatId: number,
  payload: DraftPayload,
  meta: { jobId: string | null; fileId: string | null; fileUniqueId: string | null; confidence: number; reasons: string[] },
) {
  const { data: draft } = await admin
    .from("telegram_drafts")
    .insert({
      user_id: userId,
      chat_id: chatId,
      job_id: meta.jobId,
      file_id: meta.fileId,
      file_unique_id: meta.fileUniqueId,
      payload: payload as never,
      confidence: meta.confidence,
      status: "review",
    })
    .select("id")
    .single();
  if (!draft) {
    await sendMessage(chatId, "⚠️ Não consegui abrir a revisão desta leitura. Tente novamente.");
    return;
  }
  if (meta.jobId) await admin.from("telegram_jobs").update({ status: "review" }).eq("id", meta.jobId);
  const queue = await pendingQueueCount(admin, userId);
  await sendMessage(
    chatId,
    draftText(payload, meta.confidence, {
      title: meta.reasons.length ? "⚠️ Possível aposta duplicada" : "🔎 Revise antes de salvar",
      warnings: meta.reasons,
      queue,
    }),
    draftKeyboard(draft.id, { duplicate: meta.reasons.length > 0 }),
  );
}

/** Aplica o valor recebido na edição guiada (rascunho ou aposta salva). */
async function applyGuidedEdit(
  admin: SupabaseAdmin,
  userId: string,
  chatId: number,
  session: { mode: string; draft_id: string | null; bet_id: string | null; field: string | null },
  raw: string,
) {
  const field = (session.field ?? "") as DraftField;
  const known = DRAFT_FIELDS.some((item) => item.key === field);
  if (!known) {
    await clearSession(admin, chatId);
    return;
  }
  const parsed = parseFieldValue(field, raw);
  if (parsed.error) {
    await sendMessage(chatId, `⚠️ ${parsed.error}`);
    return;
  }

  if (session.mode === "edit_draft" && session.draft_id) {
    const draft = await loadDraft(admin, userId, session.draft_id);
    if (!draft) {
      await clearSession(admin, chatId);
      await sendMessage(chatId, "⚠️ Revisão não encontrada.");
      return;
    }
    const payload = { ...draft.payload, [field]: parsed.value } as DraftPayload;
    await admin.from("telegram_drafts").update({ payload: payload as never, confidence: draftConfidence(payload) }).eq("id", draft.id);
    await clearSession(admin, chatId);
    await sendMessage(
      chatId,
      draftText(payload, draftConfidence(payload), { title: "👀 Prévia final — confirme as alterações" }),
      draftKeyboard(draft.id),
    );
    return;
  }

  if (session.mode === "edit_bet" && session.bet_id) {
    const updates: Record<string, unknown> = {};
    if (field === "entry") updates["entry"] = parsed.value ?? "Aposta";
    if (field === "market") updates["market"] = parsed.value;
    if (field === "odd") updates["odd"] = parsed.value;
    if (field === "stake") updates["stake"] = parsed.value;
    if (field === "date") updates["bet_date"] = parsed.value;
    if (field === "bookmaker") updates["bookmaker_id"] = await resolveLookup(admin, "bookmakers", userId, String(parsed.value ?? "") || null);
    if (field === "tipster") updates["tipster_id"] = await resolveLookup(admin, "tipsters", userId, String(parsed.value ?? "") || null);
    if (field === "sport") updates["sport_id"] = await resolveLookup(admin, "sports", userId, String(parsed.value ?? "") || null);
    if (field === "bankroll") updates["bankroll_id"] = await resolveLookup(admin, "bankrolls", userId, String(parsed.value ?? "") || null);

    const { error } = await admin.from("bets").update(updates as never).eq("id", session.bet_id).eq("user_id", userId);
    await clearSession(admin, chatId);
    if (error) {
      await sendMessage(chatId, "⚠️ Não consegui aplicar a alteração. Tente novamente.");
      return;
    }
    const { data: bet } = await admin
      .from("bets")
      .select("id, bet_date, entry, market, odd, stake, status, profit, tipster_id, bookmaker_id, sport_id, bankroll_id")
      .eq("id", session.bet_id)
      .maybeSingle();
    if (bet) {
      const names = await lookupNames(admin, bet);
      await sendMessage(
        chatId,
        "✅ <b>Aposta atualizada!</b>\n\n" + betSummary(bet as never, names),
        keyboard(bet.id, bet.status as string),
      );
    }
    return;
  }

  await clearSession(admin, chatId);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function handleMessage(admin: SupabaseAdmin, message: any) {
  const chatId = message.chat?.id as number;
  const text = ((message.text ?? message.caption ?? "") as string).trim();
  const lower = text.toLowerCase();

  if (lower.startsWith("/start") || lower.startsWith("/help") || lower.startsWith("/ajuda")) {
    await sendMessage(chatId, HELP);
    return;
  }

  if (lower.startsWith("/vincular") || lower.startsWith("/link")) {
    const code = text.split(/\s+/)[1]?.trim().toUpperCase();
    if (!code) {
      await sendMessage(chatId, "Envie assim: <code>/vincular SEUCODIGO</code>");
      return;
    }
    const { data: link } = await admin
      .from("telegram_links")
      .select("id, user_id, expires_at, chat_id")
      .eq("code", code)
      .maybeSingle();
    if (!link) {
      await sendMessage(chatId, "Código inválido. Confira o código na página Cadastros do site.");
      return;
    }
    if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
      await sendMessage(
        chatId,
        "⏰ Este código expirou. Gere um novo na página Cadastros do site (o código vale 30 minutos).",
      );
      return;
    }
    if (link.chat_id && Number(link.chat_id) !== chatId) {
      await sendMessage(
        chatId,
        "⚠️ Este código já foi usado em outro chat. Gere um novo na página Cadastros para vincular aqui.",
      );
      return;
    }
    await admin.from("telegram_links").update({ chat_id: null }).eq("chat_id", chatId);
    const { error } = await admin
      .from("telegram_links")
      .update({ chat_id: chatId, linked_at: new Date().toISOString(), expires_at: null })
      .eq("id", link.id);
    if (error) {
      await sendMessage(chatId, "Não consegui vincular agora. Tente novamente em instantes.");
      return;
    }
    await sendMessage(
      chatId,
      "✅ Conta vinculada com sucesso!\n\nAgora você pode enviar prints de apostas e eu registrarei automaticamente.\n\nUse /ajuda para ver todos os comandos.",
    );
    return;
  }

  const userId = await findUserByChat(admin, chatId);
  if (!userId) {
    await sendMessage(chatId, "Sua conta ainda não está vinculada.\n\n" + HELP);
    return;
  }

  if (lower.startsWith("/status")) {
    await sendMessage(chatId, "✅ Este chat está vinculado à sua conta do Vandeir Tracker Pro.");
    return;
  }

  // --- EDIÇÃO GUIADA: o próximo texto enviado é o valor do campo escolhido ---
  if (text && !text.startsWith("/")) {
    const session = await getSession(admin, chatId, userId);
    if (session) {
      await applyGuidedEdit(admin, userId, chatId, session, text);
      return;
    }
  }
  if (lower.startsWith("/cancelar")) {
    await clearSession(admin, chatId);
    await sendMessage(chatId, "🚫 Edição encerrada.");
    return;
  }

  // --- RELATÓRIOS RÁPIDOS ---
  if (lower.startsWith("/resumo")) {
    await sendMessage(chatId, await reportResumo(admin, userId));
    return;
  }
  if (lower.startsWith("/semana")) {
    await sendMessage(chatId, await reportSemana(admin, userId));
    return;
  }
  if (lower.startsWith("/banca")) {
    await sendMessage(chatId, await reportBanca(admin, userId));
    return;
  }
  if (lower.startsWith("/tipster")) {
    const name = text.split(/\s+/).slice(1).join(" ").trim();
    if (!name) {
      await sendMessage(chatId, "Envie assim: <code>/tipster NOME</code>");
      return;
    }
    await sendMessage(chatId, await reportTipster(admin, userId, name));
    return;
  }
  if (lower.startsWith("/casa")) {
    const name = text.split(/\s+/).slice(1).join(" ").trim();
    if (!name) {
      await sendMessage(chatId, "Envie assim: <code>/casa NOME</code>");
      return;
    }
    await sendMessage(chatId, await reportCasa(admin, userId, name));
    return;
  }
  if (lower.startsWith("/risco")) {
    const prefs = await getFullPrefs(admin, userId);
    await sendMessage(chatId, await reportRisco(admin, userId, prefs), muteKeyboard());
    return;
  }
  if (lower.startsWith("/lembretes")) {
    const prefs = await getFullPrefs(admin, userId);
    await sendMessage(chatId, remindersText(prefs), remindersKeyboard(prefs));
    return;
  }
  if (lower.startsWith("/silenciar")) {
    const hours = Number((text.split(/\s+/)[1] ?? "12").replace(/\D/g, "")) || 12;
    const until = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    await admin.from("telegram_prefs").update({ alerts_muted_until: until }).eq("user_id", userId);
    await sendMessage(chatId, `🔇 Alertas silenciados por <b>${hours}h</b>.`, muteKeyboard());
    return;
  }
  if (lower.startsWith("/limites") || lower.startsWith("/limite")) {
    const args = text.split(/\s+/).slice(1);
    const prefs = await getFullPrefs(admin, userId);
    if (args.length >= 2) {
      const target = (args[0] ?? "").toLowerCase();
      const numeric = Number((args[1] ?? "").replace(/\./g, "").replace(",", "."));
      const patch: {
        max_stake?: number;
        max_daily_loss?: number;
        max_house_exposure?: number;
        max_red_streak?: number;
        max_open_bets?: number;
      } = {};
      if (!Number.isFinite(numeric) || numeric < 0) {
        await sendMessage(chatId, "⚠️ Envie um número válido. Ex.: <code>/limite stake 100</code>");
        return;
      }
      if (target.startsWith("stake")) patch.max_stake = numeric;
      else if (target.startsWith("perda")) patch.max_daily_loss = numeric;
      else if (target.startsWith("casa")) patch.max_house_exposure = numeric;
      else if (target.startsWith("red")) patch.max_red_streak = Math.round(numeric);
      else if (target.startsWith("abert")) patch.max_open_bets = Math.round(numeric);
      else {
        await sendMessage(chatId, "⚠️ Use: stake, perda, casa, reds ou abertas.");
        return;
      }
      await admin.from("telegram_prefs").update(patch).eq("user_id", userId);
      await sendMessage(chatId, "✅ Limite atualizado.\n\n" + (await reportRisco(admin, userId, await getFullPrefs(admin, userId))));
      return;
    }
    await sendMessage(
      chatId,
      `${await reportRisco(admin, userId, prefs)}\n\nPara ajustar: <code>/limite stake 100</code>, <code>/limite perda 300</code>, <code>/limite casa 500</code>, <code>/limite reds 3</code>, <code>/limite abertas 15</code>. Use 0 para desligar.`,
      muteKeyboard(),
    );
    return;
  }
  if (lower.startsWith("/revisar")) {
    const { data: drafts } = await admin
      .from("telegram_drafts")
      .select("id, payload, confidence")
      .eq("user_id", userId)
      .eq("status", "review")
      .order("created_at", { ascending: false })
      .limit(5);
    if (!drafts?.length) {
      await sendMessage(chatId, "✅ Nenhuma leitura aguardando revisão.");
      return;
    }
    for (const draft of drafts) {
      const payload = (draft.payload ?? {}) as unknown as DraftPayload;
      await sendMessage(chatId, draftText(payload, Number(draft.confidence ?? 1)), draftKeyboard(draft.id));
    }
    return;
  }
  if (lower.startsWith("/cancelarfila")) {
    const cancelled = await cancelQueue(admin, userId);
    await sendMessage(chatId, `🚫 <b>${cancelled}</b> item(ns) da fila cancelado(s).`);
    return;
  }
  if (lower.startsWith("/confirmacao")) {
    const prefs = await getFullPrefs(admin, userId);
    const next = !prefs.require_confirmation;
    await admin.from("telegram_prefs").update({ require_confirmation: next }).eq("user_id", userId);
    await sendMessage(
      chatId,
      next
        ? "✅ Confirmação ligada: sempre mostro o resumo antes de salvar."
        : "⚡ Confirmação desligada: leituras com alta confiança são salvas direto (as de baixa confiança continuam indo para revisão).",
    );
    return;
  }

  // --- COMANDO LIMPAR APOSTAS ---
  if (lower.startsWith("/limparapostas")) {
    const { error } = await admin.from("bets").delete().eq("user_id", userId);

    if (error) {
      await sendMessage(chatId, `⚠️ Erro ao limpar as apostas: ${error.message}`);
    } else {
      await sendMessage(
        chatId,
        "🗑️ <b>Todas as suas apostas foram apagadas com sucesso!</b>\n\nSua planilha está zerada e pronta para recomeçar.",
      );
    }
    return;
  }

  // --- LÓGICA DE EDIÇÃO (COM DATA) ---
  if (lower.startsWith("/editar")) {
    const lines = text.split(/\r?\n/);
    const firstLineParts = (lines[0] || "").trim().split(/\s+/);
    const editBetId = firstLineParts[1];

    if (!editBetId) {
      await sendMessage(chatId, "⚠️ ID da aposta não encontrado no comando.");
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updates: any = {};
    for (let i = 1; i < lines.length; i++) {
      const line = (lines[i] || "").trim();
      const lowerLine = line.toLowerCase();

      if (lowerLine.startsWith("data:")) {
        const val = line.substring(line.indexOf(":") + 1).trim();
        const parts = val.split("/");
        if (parts.length === 3) {
          updates.bet_date = `${parts[2]}-${parts[1]}-${parts[0]}`;
        } else {
          updates.bet_date = val;
        }
      } else if (lowerLine.startsWith("odd:")) {
        const oddPart = line.split(":")[1];
        const val = parseFloat((oddPart || "").replace(",", ".").trim());
        if (!isNaN(val)) updates.odd = val;
      } else if (lowerLine.startsWith("stake:")) {
        const stakePart = line.split(":")[1];
        const val = parseFloat((stakePart || "").replace("R$", "").replace(",", ".").trim());
        if (!isNaN(val)) updates.stake = val;
      } else if (lowerLine.startsWith("entrada:")) {
        const val = line.substring(line.indexOf(":") + 1).trim();
        if (val) updates.entry = val;
      } else if (lowerLine.startsWith("mercado:")) {
        const val = line.substring(line.indexOf(":") + 1).trim();
        updates.market = val || null;
      } else if (lowerLine.startsWith("esporte:")) {
        const val = line.substring(line.indexOf(":") + 1).trim();
        updates.sport_id = await resolveLookup(admin, "sports", userId, val || null);
      } else if (lowerLine.startsWith("casa:")) {
        const val = line.substring(line.indexOf(":") + 1).trim();
        updates.bookmaker_id = await resolveLookup(admin, "bookmakers", userId, val || null);
      } else if (lowerLine.startsWith("tipster:")) {
        const val = line.substring(line.indexOf(":") + 1).trim();
        updates.tipster_id = await resolveLookup(admin, "tipsters", userId, val || null);
      }
    }

    if (Object.keys(updates).length > 0) {
      const { error } = await admin.from("bets").update(updates).eq("id", editBetId).eq("user_id", userId);

      if (error) {
        await sendMessage(chatId, `⚠️ Erro ao atualizar: ${error.message}`);
      } else {
        const { data: updatedBet } = await admin
          .from("bets")
          .select(
            "id, bet_date, entry, market, odd, stake, status, profit, tipster_id, bookmaker_id, sport_id, bankroll_id",
          )
          .eq("id", editBetId)
          .maybeSingle();

        if (updatedBet) {
          const names = await lookupNames(admin, updatedBet);
          await sendMessage(
            chatId,
            "✅ <b>Aposta atualizada com sucesso!</b>\n\n" + betSummary(updatedBet as never, names),
            keyboard(updatedBet.id, updatedBet.status),
          );
        }
      }
    } else {
      await sendMessage(chatId, "⚠️ Nenhuma alteração válida encontrada. Verifique se formatou como no exemplo.");
    }
    return;
  }
  // -----------------------------

  const photos = message.photo as { file_id: string; file_unique_id?: string }[] | undefined;
  const document = message.document as { file_id: string; file_unique_id?: string; mime_type?: string } | undefined;

  let fileId = null;
  let fileUniqueId: string | null = null;

  if (photos?.length) {
    const largest = photos[photos.length - 1]!;
    fileId = largest.file_id;
    fileUniqueId = largest.file_unique_id ?? null;
    console.log(`[TELEGRAM] Imagem recebida (photo). file_id: ${fileId}`);
  } else if (document?.mime_type?.startsWith("image/")) {
    fileId = document.file_id;
    fileUniqueId = document.file_unique_id ?? null;
    console.log(`[TELEGRAM] Imagem recebida (documento). file_id: ${fileId}, mime_type: ${document.mime_type}`);
  }

  if (fileId) {
    const receivedAt = typeof message.date === "number" ? new Date(message.date * 1000) : new Date();
    console.log(`[TELEGRAM] Iniciando handlePhoto para file_id: ${fileId} às ${receivedAt.toISOString()}`);
    try {
      await handlePhoto(
        admin,
        userId,
        chatId,
        fileId,
        message.caption as string | undefined,
        saoPauloDate(receivedAt),
        fileUniqueId,
      );
      console.log(`[TELEGRAM] handlePhoto concluído com sucesso para file_id: ${fileId}`);
    } catch (err: any) {
      console.error(`[TELEGRAM] Falha crítica no processamento da imagem ${fileId}:`, err);
      await sendMessage(chatId, `⚠️ Erro no processamento: ${err.message || 'Erro desconhecido'}`);
    }
    return;
  }

  if (lower.startsWith("/fila")) {
    const { data: jobs } = await admin
      .from("telegram_jobs")
      .select("status, caption, error, created_at, attempts")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (!jobs?.length) {
      await sendMessage(chatId, "📭 Nenhuma print enviada ainda.");
      return;
    }
    const count = (statuses: string[]) => jobs.filter((job) => statuses.includes(job.status)).length;
    const waiting = count(["pending", "processing"]);
    const icon: Record<string, string> = {
      pending: "⏳",
      processing: "🔎",
      review: "🔎",
      done: "✅",
      error: "⚠️",
      cancelled: "🚫",
      retried: "🔁",
    };
    const lines = jobs.slice(0, 10).map((job) => {
      const when = new Date(job.created_at).toLocaleTimeString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        hour: "2-digit",
        minute: "2-digit",
      });
      const detail = job.status === "error" ? ` — ${job.error ?? "erro"}` : "";
      const tries = Number(job.attempts ?? 1) > 1 ? ` (tentativa ${job.attempts})` : "";
      const caption = job.caption ? ` · ${job.caption.split(/\r?\n/).join(" / ")}` : "";
      return `${icon[job.status] ?? "•"} ${when}${caption}${tries}${detail}`;
    });
    await sendMessage(
      chatId,
      [
        "<b>🗂️ Fila de prints</b>",
        `Na fila: <b>${waiting}</b> · Salvas: <b>${count(["done"])}</b> · Em revisão: <b>${count(["review"])}</b>`,
        `Ignoradas/canceladas: <b>${count(["cancelled"])}</b> · Com erro: <b>${count(["error"])}</b>`,
        "",
        ...lines,
      ].join("\n"),
      {
        inline_keyboard: [
          [{ text: "🚫 Cancelar o que ainda não foi processado", callback_data: "q|cancel" }],
          [{ text: "🔎 Ver leituras em revisão", callback_data: "q|noop" }],
        ],
      },
    );
    return;
  }

  if (lower.startsWith("/config")) {
    const prefs = await getPrefs(admin, userId);
    await sendMessage(
      chatId,
      configText(prefs.detect_bookmaker_from_image),
      configKeyboard(prefs.detect_bookmaker_from_image),
    );
    return;
  }

  if (lower.startsWith("/ultimas") || lower.startsWith("/últimas")) {
    const { data: bets } = await admin
      .from("bets")
      .select("id, bet_date, entry, market, odd, stake, status, profit, tipster_id, bookmaker_id, sport_id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(5);
    if (!bets?.length) {
      await sendMessage(chatId, "Você ainda não tem apostas registradas.");
      return;
    }
    for (const bet of bets) {
      const names = await lookupNames(admin, bet);
      await sendMessage(chatId, betSummary(bet as never, names), keyboard(bet.id, bet.status as string));
    }
    return;
  }

  if (lower.startsWith("/hoje")) {
    const today = saoPauloDate();
    const { count } = await admin
      .from("bets")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("bet_date", today)
      .eq("status", "pendente");

    const pendingCount = count ?? 0;
    const appUrl = (process.env["APP_URL"] ?? "https://vandeir-bot-buddy.lovable.app").replace(
      /\/+$/,
      "",
    );
    const text = pendingCount
      ? `📋 <b>Você tem ${pendingCount} aposta(s) pendente(s) hoje.</b>\nAtualize os resultados pelo painel.`
      : "✅ <b>Nenhuma aposta pendente hoje.</b>\nAbra o painel para conferir.";

    await sendMessage(chatId, text, {
      inline_keyboard: [
        [{ text: "Abrir pendentes de hoje", url: `${appUrl}/pendentes-hoje` }],
      ],
    });
    return;
  }


  if (lower.startsWith("/pendentes")) {
    const { data: bets } = await admin
      .from("bets")
      .select("id, bet_date, entry, market, odd, stake, status, profit, tipster_id, bookmaker_id, sport_id")
      .eq("user_id", userId)
      .eq("status", "pendente")
      .order("bet_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (!bets?.length) {
      await sendMessage(chatId, "📭 Você não tem apostas pendentes.");
      return;
    }

    await sendMessage(chatId, `<b>📋 Apostas pendentes (${bets.length})</b>\nToque no resultado para atualizar:`);
    for (const bet of bets) {
      const names = await lookupNames(admin, bet);
      await sendMessage(chatId, betSummary(bet as never, names), keyboard(bet.id, bet.status as string));
    }
    return;
  }

  const alias = STATUS_ALIASES[lower.replace(/^\//, "")];
  if (alias) {
    const { data: last } = await admin
      .from("bets")
      .select("id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!last) {
      await sendMessage(chatId, "Não encontrei uma aposta para atualizar.");
      return;
    }
    const result = await handleStatusUpdate(admin, userId, last.id, alias);
    await sendMessage(
      chatId,
      result ? `✏️ Atualizado para <b>${STATUS_LABEL[alias]}</b>\n\n${result.text}` : "Não consegui atualizar.",
      result ? keyboard(last.id, result.bet.status) : undefined,
    );
    return;
  }

  await sendMessage(chatId, "Não entendi. Envie a print da aposta ou use /ajuda.");
}

// Exported so the dashboard retry endpoint can reprocess a failed print.
export async function handlePhoto(
  admin: SupabaseAdmin,
  userId: string,
  chatId: number,
  fileId: string,
  caption: string | undefined,
  referenceDate: string,
  fileUniqueId?: string | null,
) {
  // Lock mechanism: ignore duplicates within 30 seconds
  const { data: recentJob } = await admin
    .from("telegram_jobs")
    .select("id")
    .eq("file_id", fileId)
    .gt("created_at", new Date(Date.now() - 30 * 1000).toISOString())
    .maybeSingle();

  if (recentJob) {
    console.log(`[TELEGRAM] Ignorando job duplicado para file_id: ${fileId}`);
    return;
  }

  const { data: job } = await admin
    .from("telegram_jobs")
    .insert({
      user_id: userId,
      chat_id: chatId,
      file_id: fileId,
      file_unique_id: fileUniqueId ?? null,
      caption: caption ?? null,
      status: "processing",
    })
    .select("id")
    .single();
  const jobId = job?.id ?? null;
  const failJob = async (error: string) => {
    if (jobId) await admin.from("telegram_jobs").update({ status: "error", error }).eq("id", jobId);
  };

  const queueBefore = await pendingQueueCount(admin, userId);
  await sendMessage(
    chatId,
    `🔎 Lendo a print da aposta…${queueBefore > 1 ? ` (${queueBefore} na fila)` : ""}\nAcompanhe com /fila · cancele o que falta com /cancelarfila`,
  );

  const prefs = await getPrefs(admin, userId);
  const parts = parseCaption(caption, await bookmakerNames(admin, userId));

  let parsed;
  try {
    console.log(`[TELEGRAM] [1/12 WEBHOOK_RECEIVED] SUCCESS - file_id: ${fileId}`);
    const dataUrl = await downloadPhotoAsDataUrl(fileId);
    console.log(`[TELEGRAM] [2/12 IMAGE_DOWNLOADED] SUCCESS`);
    
    // As dimensões reais viriam de um processamento de imagem, aqui logamos o tamanho do base64 como proxy
    console.log(`[TELEGRAM] [3/12 IMAGE_DIMENSIONS] SUCCESS - DataUrl length: ${dataUrl.length}`);
    
    console.log(`[TELEGRAM] [4/12 AI_REQUEST_STARTED] SUCCESS`);
    parsed = await parseBetFromImage(dataUrl, caption, { referenceDate });
    console.log(`[TELEGRAM] [5/12 AI_RESPONSE] SUCCESS`);
    console.log(`[TELEGRAM] [6/12 PARSED_DATA] SUCCESS - Values:`, JSON.stringify(parsed));
  } catch (error) {
    console.error(`[TELEGRAM] Erro no processamento da imagem: ${(error as Error).message}`);
    await failJob((error as Error).message);
    await sendMessage(chatId, `⚠️ ${(error as Error).message}`);
    return;
  }

  const selectedSport = normalizeSportForStorage(parts.sport ?? parsed.sport);
  console.log(`[TELEGRAM] [7/12 SPORT_INFERENCE] ${selectedSport ? 'SUCCESS' : 'FAIL'} - Value: ${selectedSport}`);

  const entryStatus = parsed.entry ? 'SUCCESS' : 'FAIL';
  console.log(`[TELEGRAM] [8/12 ENTRY_VALIDATION] ${entryStatus} - Value: ${parsed.entry}`);

  const oddsStatus = parsed.odds !== null ? 'SUCCESS' : 'FAIL';
  console.log(`[TELEGRAM] [9/12 ODDS_VALIDATION] ${oddsStatus} - Value: ${parsed.odds}`);

  const stakeStatus = parsed.stake !== null ? 'SUCCESS' : 'FAIL';
  console.log(`[TELEGRAM] [10/12 STAKE_VALIDATION] ${stakeStatus} - Value: ${parsed.stake}`);
  if (!parsed.entry) {
    const errorMessage = "Não consegui confirmar as seleções desta aposta. Envie uma print mais nítida ou como arquivo.";
    console.log(`[TELEGRAM] [11/12 FINAL_VALIDATION] FAIL - Missing entry`);
    await failJob(errorMessage);
    await sendMessage(chatId, `⚠️ ${errorMessage}`);
    return;
  }
  if (parsed.odds === null || parsed.stake === null) {
    const missing = [parsed.odds === null ? "odds" : null, parsed.stake === null ? "stake" : null].filter(Boolean).join(" e ");
    const errorMessage = `Não consegui confirmar ${missing} nesta aposta. Não salvei a aposta para evitar lançar um valor incorreto. Envie a print como arquivo/documento.`;
    console.log(`[TELEGRAM] [11/12 FINAL_VALIDATION] FAIL - Missing ${missing}`);
    await failJob(errorMessage);
    await sendMessage(chatId, `⚠️ ${errorMessage}`);
    return;
  }
  if (!selectedSport) {
    // Sem esporte a leitura vira baixa confiança e segue para revisão manual.
    console.warn(`[TELEGRAM] SPORT_INFERENCE_FAILED para file_id: ${fileId}. Entry: ${parsed.entry}`);
  }

  console.log(`[TELEGRAM] [11/12 FINAL_VALIDATION] SUCCESS`);

  const bookmakerName = parts.bookmaker ?? (prefs.detect_bookmaker_from_image ? parsed.bookmaker : null);
  const lastNames = await lookupNames(admin, {
    tipster_id: prefs.last_tipster_id,
    bookmaker_id: prefs.last_bookmaker_id,
    sport_id: null,
    bankroll_id: prefs.last_bankroll_id,
  });

  const payload: DraftPayload = {
    date: parsed.date ?? referenceDate,
    entry: parsed.entry,
    market: parsed.market,
    odd: parsed.odds,
    stake: parsed.stake,
    bookmaker: bookmakerName ?? lastNames.bookmaker,
    tipster: parts.tipster ?? parsed.tipster ?? lastNames.tipster,
    sport: selectedSport,
    bankroll: parts.bankroll ?? lastNames.bankroll,
  };

  const confidence = draftConfidence(payload);
  const reasons = await findDuplicateReasons(admin, userId, payload, fileUniqueId ?? null);
  const fullPrefs = await getFullPrefs(admin, userId);
  const needsReview = fullPrefs.require_confirmation || confidence < 0.7 || reasons.length > 0;

  console.log(`[TELEGRAM] Confiança da leitura: ${confidence} · revisão: ${needsReview}`);

  if (needsReview) {
    await requestDraftReview(admin, userId, chatId, payload, {
      jobId,
      fileId,
      fileUniqueId: fileUniqueId ?? null,
      confidence,
      reasons,
    });
    return;
  }

  // Confiança alta e sem duplicidade: salva direto reaproveitando o mesmo caminho.
  const { data: draft } = await admin
    .from("telegram_drafts")
    .insert({
      user_id: userId,
      chat_id: chatId,
      job_id: jobId,
      file_id: fileId,
      file_unique_id: fileUniqueId ?? null,
      payload: payload as never,
      confidence,
      status: "review",
    })
    .select("id, chat_id, message_id, job_id, file_id, file_unique_id, payload, confidence, status")
    .single();

  if (!draft) {
    await failJob("falha ao preparar o registro");
    await sendMessage(chatId, "⚠️ Não consegui registrar a aposta agora. Use /fila para tentar novamente.");
    return;
  }

  await saveDraftBet(admin, { ...draft, payload } as never, { force: true });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function handleCallback(admin: SupabaseAdmin, callback: any) {
  const chatId = callback.message?.chat?.id as number | undefined;
  const messageId = callback.message?.message_id as number | undefined;
  const rawData = String(callback.data ?? "");
  const [kind, status, betId] = rawData.split("|");
  const parts = rawData.split("|");

  // --- REVISÃO DO RASCUNHO (confirmar / editar / cancelar) ---
  if (kind === "d" && chatId) {
    const userId = await findUserByChat(admin, chatId);
    if (!userId) {
      await answerCallback(callback.id, "Conta não vinculada.");
      return;
    }
    const draftId = parts[2] ?? "";
    const draft = await loadDraft(admin, userId, draftId);
    if (!draft) {
      await answerCallback(callback.id, "Revisão não encontrada.");
      return;
    }
    if (status === "cancel") {
      await admin.from("telegram_drafts").update({ status: "cancelled" }).eq("id", draft.id);
      if (draft.job_id) {
        await admin.from("telegram_jobs").update({ status: "cancelled", error: "cancelada na revisão" }).eq("id", draft.job_id);
      }
      await clearSession(admin, chatId);
      await answerCallback(callback.id, "Cancelada.");
      if (messageId) await editMessageText(chatId, messageId, "🚫 <b>Leitura cancelada.</b> Nada foi salvo.");
      return;
    }
    if (status === "edit") {
      await answerCallback(callback.id, "Escolha o campo.");
      if (messageId) {
        await editMessageText(
          chatId,
          messageId,
          `${draftText(draft.payload, draft.confidence ?? 1, { title: "✏️ Qual campo você quer corrigir?" })}`,
          fieldsKeyboard("d", draft.id),
        );
      }
      return;
    }
    if (status === "show") {
      await clearSession(admin, chatId);
      await answerCallback(callback.id, "Revisão");
      if (messageId) {
        await editMessageText(chatId, messageId, draftText(draft.payload, draft.confidence ?? 1), draftKeyboard(draft.id));
      }
      return;
    }
    if (status === "ok" || status === "force") {
      await answerCallback(callback.id, "Salvando…");
      await saveDraftBet(admin, draft, {
        force: status === "force",
        ...(messageId ? { messageId } : {}),
      });
      return;
    }
    await answerCallback(callback.id, "Ação inválida.");
    return;
  }

  // --- EDIÇÃO GUIADA: escolha do campo ---
  if (kind === "f" && chatId) {
    const userId = await findUserByChat(admin, chatId);
    if (!userId) {
      await answerCallback(callback.id, "Conta não vinculada.");
      return;
    }
    const target = parts[1] === "b" ? "b" : parts[1] === "exit" ? "exit" : "d";
    const targetId = parts[2] ?? "";
    const field = (parts[3] ?? "") as DraftField;
    if (parts[1] === "exit") {
      await clearSession(admin, chatId);
      await answerCallback(callback.id, "Edição encerrada.");
      return;
    }
    const label = DRAFT_FIELDS.find((item) => item.key === field)?.label ?? field;
    await setSession(admin, chatId, userId, target === "b" ? "edit_bet" : "edit_draft", targetId, field);
    await answerCallback(callback.id, "Envie o novo valor.");
    await sendMessage(
      chatId,
      `✏️ Envie agora o novo valor para <b>${label}</b>.\n\nDicas: odd como <code>1,85</code>, stake como <code>50</code>, data como <code>25/08/2026</code>. Envie <code>-</code> para limpar o campo.`,
    );
    return;
  }

  // --- SILENCIAR ALERTAS ---
  if (kind === "mute" && chatId) {
    const userId = await findUserByChat(admin, chatId);
    if (!userId) {
      await answerCallback(callback.id, "Conta não vinculada.");
      return;
    }
    const hours = Number(parts[1] ?? 0);
    const until = hours > 0 ? new Date(Date.now() + hours * 3600 * 1000).toISOString() : null;
    await admin.from("telegram_prefs").update({ alerts_muted_until: until }).eq("user_id", userId);
    await answerCallback(callback.id, hours > 0 ? `Silenciado por ${hours}h` : "Alertas reativados");
    await sendMessage(
      chatId,
      hours > 0 ? `🔇 Alertas silenciados por <b>${hours}h</b>.` : "🔔 Alertas reativados.",
    );
    return;
  }

  // --- LEMBRETES ---
  if (kind === "rem" && chatId) {
    const userId = await findUserByChat(admin, chatId);
    if (!userId) {
      await answerCallback(callback.id, "Conta não vinculada.");
      return;
    }
    const patch: {
      pending_alert_hours?: number;
      daily_summary_hour?: number;
      max_open_bets?: number;
    } = {};
    if (parts[1] === "hours") patch.pending_alert_hours = Number(parts[2] ?? 12);
    if (parts[1] === "summary") patch.daily_summary_hour = Number(parts[2] ?? 21);
    if (parts[1] === "open") patch.max_open_bets = Number(parts[2] ?? 15);
    if (Object.keys(patch).length) await admin.from("telegram_prefs").update(patch).eq("user_id", userId);
    const prefs = await getFullPrefs(admin, userId);
    await answerCallback(callback.id, "Atualizado.");
    if (messageId) await editMessageText(chatId, messageId, remindersText(prefs), remindersKeyboard(prefs));
    return;
  }

  // --- CANCELAR ITENS AINDA NÃO PROCESSADOS DA FILA ---
  if (kind === "q" && chatId) {
    const userId = await findUserByChat(admin, chatId);
    if (!userId) {
      await answerCallback(callback.id, "Conta não vinculada.");
      return;
    }
    if (parts[1] === "cancel") {
      const cancelled = await cancelQueue(admin, userId);
      await answerCallback(callback.id, `${cancelled} item(ns) cancelado(s).`);
      await sendMessage(chatId, `🚫 <b>${cancelled}</b> item(ns) da fila cancelado(s).`);
      return;
    }
    const { data: drafts } = await admin
      .from("telegram_drafts")
      .select("id, payload, confidence")
      .eq("user_id", userId)
      .eq("status", "review")
      .order("created_at", { ascending: false })
      .limit(5);
    await answerCallback(callback.id, drafts?.length ? "Enviando revisões" : "Nada em revisão");
    if (!drafts?.length) {
      await sendMessage(chatId, "✅ Nenhuma leitura aguardando revisão.");
      return;
    }
    for (const draft of drafts) {
      await sendMessage(
        chatId,
        draftText((draft.payload ?? {}) as unknown as DraftPayload, Number(draft.confidence ?? 1)),
        draftKeyboard(draft.id),
      );
    }
    return;
  }

  if (kind === "cfg" && chatId) {
    const userId = await findUserByChat(admin, chatId);
    if (!userId) {
      await answerCallback(callback.id, "Conta não vinculada.");
      return;
    }
    const enabled = betId === "on";
    await admin.from("telegram_prefs").update({ detect_bookmaker_from_image: enabled }).eq("user_id", userId);
    await answerCallback(callback.id, enabled ? "Detecção ligada" : "Detecção desligada");
    if (messageId) {
      await editMessageText(chatId, messageId, configText(enabled), configKeyboard(enabled));
    }
    return;
  }

  // --- LÓGICA DE EDIÇÃO ---
  if (kind === "s" && status === "edit") {
    const userId = await findUserByChat(admin, chatId as number);
    if (!userId) return;

    const { data: bet } = await admin
      .from("bets")
      .select("id, bet_date, odd, stake, entry, market, tipster_id, bookmaker_id, sport_id, bankroll_id")
      .eq("id", betId || "")
      .eq("user_id", userId)
      .maybeSingle();

    if (!bet) {
      await answerCallback(callback.id, "Aposta não encontrada.");
      return;
    }

    await answerCallback(callback.id, "Escolha o campo.");

    const names = await lookupNames(admin, bet);
    const payload: DraftPayload = {
      date: bet.bet_date ?? null,
      entry: bet.entry ?? null,
      market: bet.market ?? null,
      odd: bet.odd != null ? Number(bet.odd) : null,
      stake: bet.stake != null ? Number(bet.stake) : null,
      bookmaker: names.bookmaker,
      tipster: names.tipster,
      sport: names.sport,
      bankroll: names.bankroll,
    };

    await sendMessage(
      chatId as number,
      `${draftText(payload, 1, { title: "✏️ Edição guiada — qual campo você quer alterar?" })}\n\nO status/lucro continua nos botões de resultado.`,
      fieldsKeyboard("b", bet.id),
    );
    return;
  }
  // -----------------------------

  if (kind !== "s" || !status || !betId || !chatId) {
    await answerCallback(callback.id, "Ação inválida.");
    return;
  }
  const userId = await findUserByChat(admin, chatId);
  if (!userId) {
    await answerCallback(callback.id, "Conta não vinculada.");
    return;
  }
  if (!STATUS_LABEL[status]) {
    await answerCallback(callback.id, "Status inválido.");
    return;
  }
  try {
    const result = await handleStatusUpdate(admin, userId, betId, status);
    if (!result) {
      await answerCallback(callback.id, "Aposta não encontrada.");
      return;
    }
    await answerCallback(callback.id, `Marcada como ${STATUS_LABEL[status]}`);
    if (messageId) {
      await editMessageText(
        chatId,
        messageId,
        `⚠️ <b>Aposta atualizada</b> ⚠️\n\n${result.text}`,
        keyboard(betId, result.bet.status),
      );
    }
  } catch (error) {
    console.error("callback status update failed", error);
    await answerCallback(callback.id, "Erro ao atualizar.");
  }
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = deriveWebhookSecret();
        if (secret === "disabled") {
          return new Response("Bot is not configured", { status: 503 });
        }
        const provided = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
        if (!safeEqual(provided, secret)) {
          return new Response("Unauthorized", { status: 401 });
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const update = (await request.json()) as any;
        // Idempotência: se o Telegram reenviar a mesma atualização, ignoramos.
        if (typeof update.update_id === "number") {
          const admin = await getAdmin();
          const { error: seenError } = await admin
            .from("telegram_updates")
            .insert({ update_id: update.update_id });
          if (seenError) {
            console.log(`[TELEGRAM] update_id ${update.update_id} já processado — ignorando.`);
            return Response.json({ ok: true, duplicate: true });
          }
        }
        try {
          if (update.callback_query) {
            await handleCallback(await getAdmin(), update.callback_query);
          } else {
            const message = update.message ?? update.edited_message;
            if (message?.chat?.id) await handleMessage(await getAdmin(), message);
          }
        } catch (error) {
          console.error("telegram webhook error", error);
        }
        return Response.json({ ok: true });
      },
    },
  },
});
