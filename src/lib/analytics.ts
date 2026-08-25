// Cálculos centralizados de desempenho (usados em Dashboard, Análise e Relatórios).
import { computeStats, type Bet, type BetStatus, type Stats } from "@/lib/bets";
import { WEEKDAY_LABELS, weekdayOf } from "@/lib/period";

export const SMALL_SAMPLE = 30;

export type Group = {
  key: string;
  label: string;
  bets: number;
  stats: Stats;
  smallSample: boolean;
  /** true quando o acerto é irrelevante estatisticamente (amostra mínima) */
  unreliable: boolean;
};

export function groupBy(bets: Bet[], labelOf: (bet: Bet) => string): Group[] {
  const map = new Map<string, Bet[]>();
  for (const bet of bets) {
    const label = labelOf(bet) || "Não informado";
    map.set(label, [...(map.get(label) ?? []), bet]);
  }
  return Array.from(map.entries())
    .map(([label, subset]) => {
      const stats = computeStats(subset);
      return {
        key: label,
        label,
        bets: subset.length,
        stats,
        smallSample: subset.length < SMALL_SAMPLE,
        unreliable: stats.resolved < 5,
      };
    })
    .sort((a, b) => b.stats.profit - a.stats.profit);
}

export const ODD_RANGES: { label: string; min: number; max: number }[] = [
  { label: "até 1.50", min: 0, max: 1.5 },
  { label: "1.50–2.00", min: 1.5, max: 2 },
  { label: "2.00–3.00", min: 2, max: 3 },
  { label: "3.00–5.00", min: 3, max: 5 },
  { label: "5.00+", min: 5, max: Infinity },
];

export function stakeRanges(bets: Bet[]) {
  const stakes = bets.map((b) => b.stake).filter((s) => s > 0);
  const max = stakes.length ? Math.max(...stakes) : 0;
  const step = Math.max(10, Math.ceil(max / 5 / 10) * 10);
  return [0, 1, 2, 3, 4].map((i) => ({
    label: i === 4 ? `${step * 4}+` : `${step * i}–${step * (i + 1)}`,
    min: step * i,
    max: i === 4 ? Infinity : step * (i + 1),
  }));
}

export function rangeGroups(
  bets: Bet[],
  ranges: { label: string; min: number; max: number }[],
  valueOf: (bet: Bet) => number,
): Group[] {
  return ranges.map((range) => {
    const subset = bets.filter((b) => valueOf(b) >= range.min && valueOf(b) < range.max);
    const stats = computeStats(subset);
    return {
      key: range.label,
      label: range.label,
      bets: subset.length,
      stats,
      smallSample: subset.length < SMALL_SAMPLE,
      unreliable: stats.resolved < 5,
    };
  });
}

export function byWeekday(bets: Bet[]): Group[] {
  return groupBy(bets, (bet) => WEEKDAY_LABELS[weekdayOf(bet.bet_date)] ?? "—").sort((a, b) =>
    WEEKDAY_LABELS.indexOf(a.label) - WEEKDAY_LABELS.indexOf(b.label),
  );
}

const WINS: BetStatus[] = ["green", "meio_green"];
const LOSSES: BetStatus[] = ["red", "meio_red"];

/** Sequência atual e maiores sequências de greens/reds (ordem cronológica). */
export function streaks(bets: Bet[]) {
  const ordered = [...bets]
    .filter((b) => WINS.includes(b.status) || LOSSES.includes(b.status))
    .sort((a, b) => a.bet_date.localeCompare(b.bet_date));

  let current = 0;
  let currentKind: "green" | "red" | null = null;
  let maxGreen = 0;
  let maxRed = 0;
  let run = 0;
  let runKind: "green" | "red" | null = null;

  for (const bet of ordered) {
    const kind = WINS.includes(bet.status) ? "green" : "red";
    if (kind === runKind) run += 1;
    else {
      run = 1;
      runKind = kind;
    }
    if (kind === "green") maxGreen = Math.max(maxGreen, run);
    else maxRed = Math.max(maxRed, run);
    current = run;
    currentKind = kind;
  }

  return { current, currentKind, maxGreen, maxRed };
}

/** Drawdown máximo em valor e tempo de recuperação (em dias corridos). */
export function drawdown(bets: Bet[]) {
  const byDate = new Map<string, number>();
  for (const bet of bets) {
    byDate.set(bet.bet_date, (byDate.get(bet.bet_date) ?? 0) + bet.profit);
  }
  const days = Array.from(byDate.entries()).sort((a, b) => a[0].localeCompare(b[0]));

  let equity = 0;
  let peak = 0;
  let peakDate: string | null = null;
  let maxDrawdown = 0;
  let troughDate: string | null = null;
  let ddPeakDate: string | null = null;
  let recoveryDays: number | null = null;
  let pendingRecoveryPeak: number | null = null;

  for (const [date, profit] of days) {
    equity += profit;
    if (equity > peak) {
      peak = equity;
      peakDate = date;
    }
    const dd = peak - equity;
    if (dd > maxDrawdown) {
      maxDrawdown = dd;
      troughDate = date;
      ddPeakDate = peakDate;
      pendingRecoveryPeak = peak;
      recoveryDays = null;
    } else if (
      pendingRecoveryPeak !== null &&
      recoveryDays === null &&
      troughDate &&
      equity >= pendingRecoveryPeak
    ) {
      recoveryDays = Math.round(
        (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${troughDate}T00:00:00Z`)) / 86400000,
      );
    }
  }

  return { maxDrawdown, peakDate: ddPeakDate, troughDate, recoveryDays };
}

export type MatrixRow = { tipster: string; sport: string; market: string; bets: number; stats: Stats };

export function tipsterSportMarketMatrix(
  bets: Bet[],
  tipsterName: (id: string | null) => string,
  sportName: (id: string | null) => string,
): MatrixRow[] {
  const map = new Map<string, Bet[]>();
  for (const bet of bets) {
    const key = `${tipsterName(bet.tipster_id)}||${sportName(bet.sport_id)}||${bet.market ?? "Não informado"}`;
    map.set(key, [...(map.get(key) ?? []), bet]);
  }
  return Array.from(map.entries())
    .map(([key, subset]) => {
      const [tipster, sport, market] = key.split("||");
      return {
        tipster: tipster!,
        sport: sport!,
        market: market!,
        bets: subset.length,
        stats: computeStats(subset),
      };
    })
    .sort((a, b) => b.stats.profit - a.stats.profit);
}

/** Detecta possível aposta duplicada antes de salvar. */
export function findPossibleDuplicate(
  bets: Bet[],
  candidate: { id?: string; bet_date: string; entry: string; odd: number; stake: number },
): Bet | undefined {
  const entry = candidate.entry.trim().toLowerCase();
  return bets.find(
    (bet) =>
      bet.id !== candidate.id &&
      bet.bet_date === candidate.bet_date &&
      bet.entry.trim().toLowerCase() === entry &&
      Math.abs(bet.odd - candidate.odd) < 0.011 &&
      Math.abs(bet.stake - candidate.stake) < 0.011,
  );
}
