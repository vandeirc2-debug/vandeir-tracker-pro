// Rascunhos de aposta lidos de imagens: revisão antes de salvar, edição guiada
// por etapas e detecção de duplicidade. Server-only.
import { normalizeName } from "@/lib/normalize";
import { money, br, spDate } from "@/lib/telegram-reports.server";

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

export type DraftPayload = {
  date: string | null;
  entry: string | null;
  market: string | null;
  odd: number | null;
  stake: number | null;
  bookmaker: string | null;
  tipster: string | null;
  sport: string | null;
  bankroll: string | null;
};

export type DraftField = keyof DraftPayload;

export const DRAFT_FIELDS: { key: DraftField; label: string }[] = [
  { key: "bookmaker", label: "🏠 Casa" },
  { key: "entry", label: "🆚 Jogo/Entrada" },
  { key: "market", label: "📌 Mercado" },
  { key: "odd", label: "🏷️ Odd" },
  { key: "stake", label: "💰 Stake" },
  { key: "sport", label: "⚽ Esporte" },
  { key: "tipster", label: "👨‍💻 Tipster" },
  { key: "bankroll", label: "🗂️ Banca" },
  { key: "date", label: "📆 Data" },
];

const escapeHtml = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/** 0 a 1. Leituras abaixo de 0.7 nunca são salvas automaticamente. */
export function draftConfidence(payload: DraftPayload): number {
  let score = 1;
  if (!payload.entry || payload.entry.trim().length < 6) score -= 0.35;
  if (!payload.odd || payload.odd < 1.01) score -= 0.3;
  if (!payload.stake || payload.stake <= 0) score -= 0.3;
  if (!payload.bookmaker) score -= 0.15;
  if (!payload.sport) score -= 0.1;
  if (!payload.market) score -= 0.05;
  if (!payload.date) score -= 0.05;
  return Math.max(0, Math.round(score * 100) / 100);
}

export function draftText(
  payload: DraftPayload,
  confidence: number,
  options?: { title?: string; warnings?: string[]; queue?: number },
) {
  const value = (candidate: string | null | undefined, fallback: string) =>
    escapeHtml(candidate?.toString().trim() || fallback);
  const confidenceLabel = confidence >= 0.85 ? "alta" : confidence >= 0.7 ? "média" : "baixa";
  const lines = [
    `<b>${options?.title ?? "🔎 Revise antes de salvar"}</b>`,
    "",
    `🏠 Casa: <b>${value(payload.bookmaker, "não identificada")}</b>`,
    `🆚 Jogo/Entrada: <b>${value(payload.entry, "não identificado")}</b>`,
    `📌 Mercado: <b>${value(payload.market, "não informado")}</b>`,
    `🏷️ Odd: <b>${payload.odd ? Number(payload.odd).toFixed(2) : "não identificada"}</b>`,
    `💰 Stake: <b>${payload.stake ? money(payload.stake) : "não identificada"}</b>`,
    `⚽ Esporte: <b>${value(payload.sport, "não informado")}</b>`,
    `👨‍💻 Tipster: <b>${value(payload.tipster, "aposta própria")}</b>`,
    `🗂️ Banca: <b>${value(payload.bankroll, "banca padrão")}</b>`,
    `📆 Data: <b>${payload.date ? br(payload.date) : br(spDate())}</b>`,
    "",
    `Confiança da leitura: <b>${confidenceLabel}</b> (${Math.round(confidence * 100)}%)`,
  ];
  if (options?.warnings?.length) {
    lines.push("", "⚠️ <b>Possível duplicidade</b>", ...options.warnings.map((item) => `• ${escapeHtml(item)}`));
  }
  if (options?.queue) lines.push("", `🗂️ Ainda na fila: <b>${options.queue}</b>`);
  return lines.join("\n");
}

export function draftKeyboard(draftId: string, options?: { duplicate?: boolean }) {
  if (options?.duplicate) {
    return {
      inline_keyboard: [
        [{ text: "⚠️ Salvar mesmo assim", callback_data: `d|force|${draftId}` }],
        [
          { text: "✏️ Editar", callback_data: `d|edit|${draftId}` },
          { text: "🚫 Cancelar", callback_data: `d|cancel|${draftId}` },
        ],
      ],
    };
  }
  return {
    inline_keyboard: [
      [{ text: "✅ Confirmar e salvar", callback_data: `d|ok|${draftId}` }],
      [
        { text: "✏️ Editar", callback_data: `d|edit|${draftId}` },
        { text: "🚫 Cancelar", callback_data: `d|cancel|${draftId}` },
      ],
    ],
  };
}

/** Menu de campos da edição guiada. target: "d" = rascunho, "b" = aposta salva. */
export function fieldsKeyboard(target: "d" | "b", id: string) {
  const rows: { text: string; callback_data: string }[][] = [];
  for (let i = 0; i < DRAFT_FIELDS.length; i += 2) {
    rows.push(
      DRAFT_FIELDS.slice(i, i + 2).map((field) => ({
        text: field.label,
        callback_data: `f|${target}|${id}|${field.key}`,
      })),
    );
  }
  rows.push([
    target === "d"
      ? { text: "⬅️ Voltar para a revisão", callback_data: `d|show|${id}` }
      : { text: "🚫 Sair da edição", callback_data: `f|exit|${id}|none` },
  ]);
  return { inline_keyboard: rows };
}

export function parseFieldValue(field: DraftField, raw: string): { value: string | number | null; error?: string } {
  const text = raw.trim();
  if (!text) return { value: null, error: "Envie um valor." };
  if (field === "odd" || field === "stake") {
    const numeric = Number(text.replace(/r\$/i, "").replace(/\./g, "").replace(",", ".").trim());
    if (!Number.isFinite(numeric) || numeric <= 0) return { value: null, error: "Envie um número válido (ex.: 1,85)." };
    return { value: Math.round(numeric * 100) / 100 };
  }
  if (field === "date") {
    const parts = text.split(/[/\-.]/).map((part) => part.trim());
    if (parts.length === 3 && (parts[0] ?? "").length <= 2) {
      const [d, m, y] = parts;
      const year = (y ?? "").length === 2 ? `20${y}` : y;
      return { value: `${year}-${(m ?? "").padStart(2, "0")}-${(d ?? "").padStart(2, "0")}` };
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return { value: text };
    return { value: null, error: "Envie a data como DD/MM/AAAA." };
  }
  if (text === "-" || text.toLowerCase() === "limpar") return { value: null };
  return { value: text };
}

/**
 * Compara a leitura com o que já está salvo: mesma imagem, ou mesmo jogo/data/odd/stake/casa.
 * Retorna os motivos encontrados (vazio = sem duplicidade aparente).
 */
export async function findDuplicateReasons(
  admin: Admin,
  userId: string,
  payload: DraftPayload,
  fileUniqueId: string | null,
): Promise<string[]> {
  const reasons: string[] = [];
  if (fileUniqueId) {
    const { data: sameImage } = await admin
      .from("bets")
      .select("id, entry")
      .eq("user_id", userId)
      .eq("telegram_file_unique_id", fileUniqueId)
      .limit(1);
    if (sameImage?.length) reasons.push("Esta mesma imagem já foi registrada antes.");
  }

  const date = payload.date ?? spDate();
  const { data: sameDay } = await admin
    .from("bets")
    .select("id, entry, odd, stake, bookmaker_id")
    .eq("user_id", userId)
    .eq("bet_date", date)
    .limit(500);

  const entryKey = normalizeName(payload.entry ?? "");
  const houseKey = normalizeName(payload.bookmaker ?? "");
  let houseId: string | null = null;
  if (houseKey) {
    const { data: houses } = await admin.from("bookmakers").select("id, name").eq("user_id", userId);
    houseId = (houses ?? []).find((row) => normalizeName(row.name) === houseKey)?.id ?? null;
  }

  const similar = (sameDay ?? []).find((bet) => {
    const sameEntry = entryKey && normalizeName(bet.entry ?? "") === entryKey;
    const sameOdd = payload.odd != null && Math.abs(Number(bet.odd) - payload.odd) < 0.02;
    const sameStake = payload.stake != null && Math.abs(Number(bet.stake) - payload.stake) < 0.01;
    const sameHouse = !houseId || bet.bookmaker_id === houseId;
    return sameEntry && sameOdd && sameStake && sameHouse;
  });
  if (similar) {
    reasons.push(`Já existe aposta igual em ${br(date)} (mesmo jogo, odd e stake).`);
  }
  return reasons;
}
