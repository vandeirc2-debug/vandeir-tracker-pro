// Relatórios rápidos e avaliação de risco usados pelo bot do Telegram.
// Server-only: recebe o client admin já autorizado pelo webhook.
import { normalizeName } from "@/lib/normalize";

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

export type BetRow = {
  id: string;
  bet_date: string;
  entry: string;
  odd: number;
  stake: number;
  status: string;
  profit: number;
  bookmaker_id: string | null;
  tipster_id: string | null;
  created_at?: string;
};

export const money = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);

export function spDate(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function spHour(date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }).format(date),
  );
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const base = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function br(isoDate: string): string {
  return String(isoDate).split("-").reverse().join("/");
}

async function fetchBets(admin: Admin, userId: string, from?: string, to?: string): Promise<BetRow[]> {
  let query = admin
    .from("bets")
    .select("id, bet_date, entry, odd, stake, status, profit, bookmaker_id, tipster_id, created_at")
    .eq("user_id", userId);
  if (from) query = query.gte("bet_date", from);
  if (to) query = query.lte("bet_date", to);
  const { data } = await query.order("bet_date", { ascending: false }).limit(5000);
  return (data ?? []) as BetRow[];
}

function settled(bets: BetRow[]) {
  return bets.filter((bet) => bet.status !== "pendente");
}

export function stats(bets: BetRow[]) {
  const closed = settled(bets);
  const pending = bets.filter((bet) => bet.status === "pendente");
  const profit = closed.reduce((sum, bet) => sum + Number(bet.profit || 0), 0);
  const staked = closed.reduce((sum, bet) => sum + Number(bet.stake || 0), 0);
  const greens = closed.filter((bet) => bet.status === "green" || bet.status === "meio_green").length;
  const roi = staked > 0 ? (profit / staked) * 100 : 0;
  const hit = closed.length > 0 ? (greens / closed.length) * 100 : 0;
  return {
    total: bets.length,
    closed: closed.length,
    pendingCount: pending.length,
    pendingExposure: pending.reduce((sum, bet) => sum + Number(bet.stake || 0), 0),
    profit,
    staked,
    roi,
    hit,
  };
}

async function nameMap(admin: Admin, table: "bookmakers" | "tipsters", userId: string) {
  const { data } = await admin.from(table).select("id, name").eq("user_id", userId);
  const map = new Map<string, string>();
  for (const row of data ?? []) map.set(row.id, row.name);
  return map;
}

export async function bankrollBalance(admin: Admin, userId: string) {
  const { data: profile } = await admin.from("profiles").select("initial_bankroll").eq("id", userId).maybeSingle();
  const initial = Number(profile?.initial_bankroll ?? 0);
  const { data: movements } = await admin
    .from("financial_transactions")
    .select("kind, amount")
    .eq("user_id", userId)
    .limit(5000);
  const cash = (movements ?? []).reduce((sum, row) => {
    const amount = Number(row.amount || 0);
    if (row.kind === "saque") return sum - Math.abs(amount);
    return sum + amount;
  }, 0);
  const bets = await fetchBets(admin, userId);
  const profit = settled(bets).reduce((sum, bet) => sum + Number(bet.profit || 0), 0);
  return { initial, cash, profit, balance: initial + cash + profit, bets };
}

function periodBlock(title: string, bets: BetRow[]) {
  const s = stats(bets);
  return [
    `<b>${title}</b>`,
    `Apostas: <b>${s.total}</b> (encerradas ${s.closed} · pendentes ${s.pendingCount})`,
    `Resultado: <b>${money(s.profit)}</b>`,
    `ROI: <b>${s.roi.toFixed(2)}%</b> · Acerto: <b>${s.hit.toFixed(1)}%</b>`,
    `Exposição pendente: <b>${money(s.pendingExposure)}</b>`,
  ].join("\n");
}

export async function reportResumo(admin: Admin, userId: string) {
  const today = spDate();
  const from = addDays(today, -29);
  const bets = await fetchBets(admin, userId, from, today);
  const { balance } = await bankrollBalance(admin, userId);
  return `${periodBlock(`📊 Resumo (${br(from)} a ${br(today)})`, bets)}\nSaldo da banca: <b>${money(balance)}</b>`;
}

export async function reportHoje(admin: Admin, userId: string) {
  const today = spDate();
  const bets = await fetchBets(admin, userId, today, today);
  if (!bets.length) return `📭 Nenhuma aposta registrada hoje (${br(today)}).`;
  const lines = bets
    .slice(0, 20)
    .map((bet) => `• ${bet.entry.slice(0, 60)} — ${money(bet.stake)} @ ${Number(bet.odd).toFixed(2)}`);
  return `${periodBlock(`📅 Hoje (${br(today)})`, bets)}\n\n${lines.join("\n")}`;
}

export async function reportSemana(admin: Admin, userId: string) {
  const today = spDate();
  const from = addDays(today, -6);
  const bets = await fetchBets(admin, userId, from, today);
  const byDay = new Map<string, number>();
  for (const bet of settled(bets)) {
    byDay.set(bet.bet_date, (byDay.get(bet.bet_date) ?? 0) + Number(bet.profit || 0));
  }
  const days = [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([day, profit]) => `• ${br(day)}: <b>${money(profit)}</b>`);
  return `${periodBlock(`🗓️ Semana (${br(from)} a ${br(today)})`, bets)}${days.length ? `\n\n${days.join("\n")}` : ""}`;
}

export async function reportBanca(admin: Admin, userId: string) {
  const { initial, cash, profit, balance, bets } = await bankrollBalance(admin, userId);
  const pending = bets.filter((bet) => bet.status === "pendente");
  const houses = await nameMap(admin, "bookmakers", userId);
  const exposure = new Map<string, number>();
  for (const bet of pending) {
    const label = houses.get(bet.bookmaker_id ?? "") ?? "Sem casa";
    exposure.set(label, (exposure.get(label) ?? 0) + Number(bet.stake || 0));
  }
  const lines = [...exposure.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => `• ${label}: <b>${money(value)}</b>`);
  return [
    "<b>💰 Banca</b>",
    `Banca inicial: ${money(initial)}`,
    `Movimentações: ${money(cash)}`,
    `Resultado das apostas: ${money(profit)}`,
    `Saldo atual: <b>${money(balance)}</b>`,
    "",
    `Apostas abertas: <b>${pending.length}</b>`,
    `Exposição total: <b>${money(pending.reduce((sum, bet) => sum + Number(bet.stake || 0), 0))}</b>`,
    ...(lines.length ? ["", "<b>Exposição por casa</b>", ...lines] : []),
  ].join("\n");
}

async function reportByEntity(
  admin: Admin,
  userId: string,
  table: "tipsters" | "bookmakers",
  field: "tipster_id" | "bookmaker_id",
  name: string,
  emoji: string,
) {
  const key = normalizeName(name);
  const map = await nameMap(admin, table, userId);
  const match = [...map.entries()].find(([, label]) => normalizeName(label) === key || normalizeName(label).includes(key));
  if (!match) return `Não encontrei <b>${name}</b> nos seus cadastros.`;
  const [id, label] = match;
  const bets = (await fetchBets(admin, userId)).filter((bet) => bet[field] === id);
  if (!bets.length) return `Sem apostas registradas para <b>${label}</b>.`;
  return periodBlock(`${emoji} ${label}`, bets);
}

export const reportTipster = (admin: Admin, userId: string, name: string) =>
  reportByEntity(admin, userId, "tipsters", "tipster_id", name, "👨‍💻");

export const reportCasa = (admin: Admin, userId: string, name: string) =>
  reportByEntity(admin, userId, "bookmakers", "bookmaker_id", name, "🏠");

export type RiskPrefs = {
  max_open_bets: number;
  max_stake: number;
  max_daily_loss: number;
  max_red_streak: number;
  max_house_exposure: number;
  alerts_muted_until: string | null;
};

export function alertsMuted(prefs: Pick<RiskPrefs, "alerts_muted_until">): boolean {
  if (!prefs.alerts_muted_until) return false;
  return new Date(prefs.alerts_muted_until).getTime() > Date.now();
}

/** Avalia as regras de risco. Retorna as mensagens de alerta (vazio = tudo dentro do limite). */
export async function evaluateRisk(
  admin: Admin,
  userId: string,
  prefs: RiskPrefs,
  context?: { stake?: number; bookmakerId?: string | null },
): Promise<string[]> {
  const alerts: string[] = [];
  const today = spDate();
  const bets = await fetchBets(admin, userId);
  const pending = bets.filter((bet) => bet.status === "pendente");

  if (prefs.max_stake > 0 && (context?.stake ?? 0) > prefs.max_stake) {
    alerts.push(`Stake de ${money(context?.stake ?? 0)} acima do seu limite de ${money(prefs.max_stake)}.`);
  }

  if (prefs.max_open_bets > 0 && pending.length > prefs.max_open_bets) {
    alerts.push(`${pending.length} apostas abertas ao mesmo tempo (limite ${prefs.max_open_bets}).`);
  }

  if (prefs.max_house_exposure > 0) {
    const houses = await nameMap(admin, "bookmakers", userId);
    const exposure = new Map<string, number>();
    for (const bet of pending) {
      const id = bet.bookmaker_id ?? "none";
      exposure.set(id, (exposure.get(id) ?? 0) + Number(bet.stake || 0));
    }
    for (const [id, value] of exposure) {
      if (value > prefs.max_house_exposure) {
        alerts.push(
          `Exposição de ${money(value)} em ${houses.get(id) ?? "casa sem nome"} (limite ${money(prefs.max_house_exposure)}).`,
        );
      }
    }
  }

  const todayClosed = bets.filter((bet) => bet.bet_date === today && bet.status !== "pendente");
  const todayProfit = todayClosed.reduce((sum, bet) => sum + Number(bet.profit || 0), 0);
  if (prefs.max_daily_loss > 0 && todayProfit < 0 && Math.abs(todayProfit) >= prefs.max_daily_loss) {
    alerts.push(`Perda de hoje em ${money(todayProfit)} — limite diário de ${money(prefs.max_daily_loss)} atingido.`);
  }

  if (prefs.max_red_streak > 0) {
    const ordered = [...bets]
      .filter((bet) => bet.status !== "pendente")
      .sort((a, b) => String(b.created_at ?? b.bet_date).localeCompare(String(a.created_at ?? a.bet_date)));
    let streak = 0;
    for (const bet of ordered) {
      if (bet.status === "red" || bet.status === "meio_red") streak += 1;
      else break;
    }
    if (streak >= prefs.max_red_streak) alerts.push(`Sequência de ${streak} reds seguidos.`);
  }

  return alerts;
}

export async function reportRisco(admin: Admin, userId: string, prefs: RiskPrefs) {
  const alerts = await evaluateRisk(admin, userId, prefs);
  const { balance, bets } = await bankrollBalance(admin, userId);
  const pending = bets.filter((bet) => bet.status === "pendente");
  const exposure = pending.reduce((sum, bet) => sum + Number(bet.stake || 0), 0);
  const limits = [
    `Stake máxima: ${prefs.max_stake > 0 ? money(prefs.max_stake) : "sem limite"}`,
    `Apostas abertas: ${prefs.max_open_bets > 0 ? prefs.max_open_bets : "sem limite"}`,
    `Exposição por casa: ${prefs.max_house_exposure > 0 ? money(prefs.max_house_exposure) : "sem limite"}`,
    `Perda diária: ${prefs.max_daily_loss > 0 ? money(prefs.max_daily_loss) : "sem limite"}`,
    `Sequência de reds: ${prefs.max_red_streak > 0 ? prefs.max_red_streak : "sem limite"}`,
  ];
  return [
    "<b>🛡️ Gestão de risco</b>",
    `Saldo: <b>${money(balance)}</b> · Exposição aberta: <b>${money(exposure)}</b> em ${pending.length} apostas`,
    "",
    alerts.length ? `⚠️ <b>Alertas ativos</b>\n${alerts.map((item) => `• ${item}`).join("\n")}` : "✅ Nenhum alerta ativo.",
    "",
    "<b>Limites</b>",
    ...limits.map((item) => `• ${item}`),
    alertsMuted(prefs) ? "\n🔇 Alertas silenciados temporariamente." : "",
  ]
    .filter(Boolean)
    .join("\n");
}
