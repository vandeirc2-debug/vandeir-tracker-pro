// Cálculos puros do Dashboard V2. Reaproveita as regras de período, estatísticas
// e risco já existentes para evitar divergência entre painel, relatórios e bot.
import { computeStats, type Bet } from "@/lib/bets";
import { inRange, periodRange, spToday, type DateRange, type PeriodKey } from "@/lib/period";

/** Amostra mínima para considerar um agrupamento estatisticamente utilizável. */
export const MIN_SAMPLE = 10;

const RESOLVED_STATUSES = ["green", "meio_green", "red", "meio_red", "cashout"] as const;

export function isResolved(bet: Bet): boolean {
  return (RESOLVED_STATUSES as readonly string[]).includes(bet.status);
}

function daysBetween(start: string, end: string): number {
  return (
    Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1
  );
}

function shift(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}

/**
 * Período anterior de mesma duração. Retorna `null` quando não existe
 * comparação honesta (ex.: "Todo o período").
 */
export function previousRange(period: PeriodKey): DateRange | null {
  const range = periodRange(period);
  const start = range.start;
  if (!start) return null;
  const end = range.end ?? spToday();
  if (end < start) return null;
  const length = daysBetween(start, end);
  return { start: shift(start, -length), end: shift(start, -1) };
}

export function filterByRange(bets: Bet[], range: DateRange | null): Bet[] {
  if (!range) return [];
  return bets.filter((bet) => inRange(bet.bet_date, range));
}

export type Perf = {
  key: string;
  label: string;
  bets: number;
  resolved: number;
  greens: number;
  reds: number;
  staked: number;
  profit: number;
  roi: number;
  hitRate: number;
  avgOdd: number;
  lowSample: boolean;
};

/** Métricas por grupo, calculadas apenas com apostas resolvidas. */
export function groupPerf(
  bets: Bet[],
  keyOf: (bet: Bet) => string,
  labelOf: (key: string) => string,
): Perf[] {
  const map = new Map<string, Bet[]>();
  for (const bet of bets) {
    const key = keyOf(bet);
    const list = map.get(key);
    if (list) list.push(bet);
    else map.set(key, [bet]);
  }

  return Array.from(map.entries())
    .map(([key, subset]) => {
      const resolvedBets = subset.filter(isResolved);
      const stats = computeStats(subset);
      const oddSum = resolvedBets.reduce((sum, bet) => sum + Number(bet.odd), 0);
      return {
        key,
        label: labelOf(key),
        bets: subset.length,
        resolved: resolvedBets.length,
        greens: stats.greens,
        reds: stats.reds,
        staked: stats.staked,
        profit: resolvedBets.reduce((sum, bet) => sum + Number(bet.profit), 0),
        roi: stats.staked > 0 ? (stats.profit / stats.staked) * 100 : 0,
        hitRate: stats.hitRate,
        avgOdd: resolvedBets.length ? oddSum / resolvedBets.length : 0,
        lowSample: resolvedBets.length < MIN_SAMPLE,
      };
    })
    .filter((row) => row.resolved > 0);
}

/**
 * Ordena por lucro, mantendo itens com amostra baixa depois dos confiáveis e
 * sem posição no ranking (evita tratar 1 aposta com ROI alto como estratégia).
 */
export function rankPerf(rows: Perf[], limit = 5): (Perf & { position: number | null })[] {
  const reliable = rows.filter((row) => !row.lowSample).sort((a, b) => b.profit - a.profit);
  const low = rows.filter((row) => row.lowSample).sort((a, b) => b.profit - a.profit);
  return [
    ...reliable.map((row, index) => ({ ...row, position: index + 1 })),
    ...low.map((row) => ({ ...row, position: null })),
  ].slice(0, limit);
}

/** Normaliza mercados somente para exibição (sem alterar registros). */
export function displayMarket(raw: string | null | undefined): string {
  const clean = String(raw ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
  return clean || "não informado";
}

export type RiskPrefsLite = {
  max_daily_loss: number;
  max_house_exposure: number;
  max_open_bets: number;
  max_red_streak: number;
  max_stake: number;
};

export type RiskIndicator = {
  key: string;
  label: string;
  /** Valor atual do indicador (mesma unidade do limite). */
  value: number;
  limit: number;
  kind: "money" | "count";
  /** null quando não há limite configurado. */
  ratio: number | null;
  detail: string;
};

/** Sequência de reds mais recente (mesma regra do bot em telegram-reports). */
export function currentRedStreak(bets: Bet[]): number {
  const ordered = [...bets]
    .filter((bet) => bet.status !== "pendente")
    .sort((a, b) =>
      String(b.created_at ?? b.bet_date).localeCompare(String(a.created_at ?? a.bet_date)),
    );
  let streak = 0;
  for (const bet of ordered) {
    if (bet.status === "red" || bet.status === "meio_red") streak += 1;
    else break;
  }
  return streak;
}

export function riskIndicators(
  allBets: Bet[],
  periodBets: Bet[],
  prefs: RiskPrefsLite,
  houseName: (id: string | null) => string,
): RiskIndicator[] {
  const today = spToday();
  const pending = allBets.filter((bet) => bet.status === "pendente");

  const todayProfit = allBets
    .filter((bet) => bet.bet_date === today && bet.status !== "pendente")
    .reduce((sum, bet) => sum + Number(bet.profit), 0);
  const dailyLoss = todayProfit < 0 ? Math.abs(todayProfit) : 0;

  const exposure = new Map<string, number>();
  for (const bet of pending) {
    const id = bet.bookmaker_id ?? "none";
    exposure.set(id, (exposure.get(id) ?? 0) + Number(bet.stake));
  }
  const worstHouse = [...exposure.entries()].sort((a, b) => b[1] - a[1])[0];

  const stakeSource = periodBets.length ? periodBets : allBets;
  const maxStake = stakeSource.reduce((max, bet) => Math.max(max, Number(bet.stake)), 0);
  const redStreak = currentRedStreak(allBets);

  const ratio = (value: number, limit: number) => (limit > 0 ? value / limit : null);

  return [
    {
      key: "daily",
      label: "Perda diária",
      value: dailyLoss,
      limit: prefs.max_daily_loss,
      kind: "money",
      ratio: ratio(dailyLoss, prefs.max_daily_loss),
      detail: dailyLoss > 0 ? "Resultado negativo hoje" : "Sem perda registrada hoje",
    },
    {
      key: "house",
      label: "Exposição por casa",
      value: worstHouse?.[1] ?? 0,
      limit: prefs.max_house_exposure,
      kind: "money",
      ratio: ratio(worstHouse?.[1] ?? 0, prefs.max_house_exposure),
      detail: worstHouse
        ? `Maior exposição: ${houseName(worstHouse[0] === "none" ? null : worstHouse[0])}`
        : "Nenhuma aposta em aberto",
    },
    {
      key: "open",
      label: "Apostas abertas",
      value: pending.length,
      limit: prefs.max_open_bets,
      kind: "count",
      ratio: ratio(pending.length, prefs.max_open_bets),
      detail: `${pending.length} aguardando resultado`,
    },
    {
      key: "reds",
      label: "Sequência de reds",
      value: redStreak,
      limit: prefs.max_red_streak,
      kind: "count",
      ratio: ratio(redStreak, prefs.max_red_streak),
      detail: redStreak > 0 ? `${redStreak} red(s) seguidos` : "Sem sequência negativa",
    },
    {
      key: "stake",
      label: "Stake máxima",
      value: maxStake,
      limit: prefs.max_stake,
      kind: "money",
      ratio: ratio(maxStake, prefs.max_stake),
      detail: "Maior stake registrada no período",
    },
  ];
}

export type RiskLevel = "ok" | "warn" | "danger";

export function riskLevel(ratio: number | null): RiskLevel {
  if (ratio === null) return "ok";
  if (ratio >= 0.85) return "danger";
  if (ratio >= 0.6) return "warn";
  return "ok";
}

export function overallRisk(indicators: RiskIndicator[]): RiskLevel {
  const levels = indicators.map((item) => riskLevel(item.ratio));
  if (levels.includes("danger")) return "danger";
  if (levels.includes("warn")) return "warn";
  return "ok";
}

export const RISK_BADGE: Record<RiskLevel, string> = {
  ok: "Operação estável",
  warn: "Atenção à exposição",
  danger: "Limite de risco atingido",
};

/** Tokens de cor do Recharts por tema (evita hexadecimais repetidos). */
export function chartTheme(isDark: boolean) {
  return {
    grid: isDark ? "#243040" : "#e2e8f0",
    axis: isDark ? "#94a3b8" : "#64748b",
    positive: isDark ? "#34d399" : "#059669",
    negative: isDark ? "#f87171" : "#dc2626",
    line: isDark ? "#22d3ee" : "#0e7490",
    lineCompare: isDark ? "#94a3b8" : "#94a3b8",
    tooltip: {
      borderRadius: "10px",
      border: `1px solid ${isDark ? "#2a3540" : "#e2e8f0"}`,
      backgroundColor: isDark ? "#10151b" : "#ffffff",
      color: isDark ? "#f4f7fa" : "#0f172a",
    } as const,
  };
}

/** Série diária com resultado do dia e lucro acumulado. */
export function dailySeries(bets: Bet[]) {
  const grouped = new Map<string, number>();
  for (const bet of bets) {
    if (!bet.bet_date) continue;
    grouped.set(bet.bet_date, (grouped.get(bet.bet_date) ?? 0) + Number(bet.profit));
  }
  let accumulated = 0;
  return Array.from(grouped.keys())
    .sort()
    .map((date) => {
      const daily = grouped.get(date) ?? 0;
      accumulated += daily;
      return {
        date,
        label: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
        diario: Number(daily.toFixed(2)),
        acumulado: Number(accumulated.toFixed(2)),
      };
    });
}

export type DayCell = {
  iso: string;
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  count: number;
  profit: number | null;
};

/** Grade do mês (domingo a sábado) com quantidade e resultado por dia. */
export function monthGrid(bets: Bet[], year: number, month: number): DayCell[] {
  const byDate = new Map<string, { count: number; profit: number }>();
  for (const bet of bets) {
    if (!bet.bet_date) continue;
    const current = byDate.get(bet.bet_date) ?? { count: 0, profit: 0 };
    current.count += 1;
    current.profit += Number(bet.profit);
    byDate.set(bet.bet_date, current);
  }

  const first = new Date(Date.UTC(year, month, 1));
  const startOffset = first.getUTCDay();
  const total = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cellCount = Math.ceil((startOffset + total) / 7) * 7;
  const today = spToday();

  const cells: DayCell[] = [];
  for (let index = 0; index < cellCount; index += 1) {
    const cursor = new Date(Date.UTC(year, month, index - startOffset + 1));
    const iso = cursor.toISOString().slice(0, 10);
    const entry = byDate.get(iso);
    cells.push({
      iso,
      day: cursor.getUTCDate(),
      isCurrentMonth: cursor.getUTCMonth() === ((month % 12) + 12) % 12,
      isToday: iso === today,
      isFuture: iso > today,
      count: entry?.count ?? 0,
      profit: entry ? Number(entry.profit.toFixed(2)) : null,
    });
  }
  return cells;
}

/** Últimos N dias (inclui hoje) com quantidade e resultado por dia. */
export function recentDays(bets: Bet[], days = 30): DayCell[] {
  const byDate = new Map<string, { count: number; profit: number }>();
  for (const bet of bets) {
    if (!bet.bet_date) continue;
    const current = byDate.get(bet.bet_date) ?? { count: 0, profit: 0 };
    current.count += 1;
    current.profit += Number(bet.profit);
    byDate.set(bet.bet_date, current);
  }
  const today = spToday();
  const cells: DayCell[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const iso = shift(today, -offset);
    const entry = byDate.get(iso);
    cells.push({
      iso,
      day: Number(iso.slice(8, 10)),
      isCurrentMonth: true,
      isToday: iso === today,
      isFuture: false,
      count: entry?.count ?? 0,
      profit: entry ? Number(entry.profit.toFixed(2)) : null,
    });
  }
  return cells;
}
