export type BetStatus =
  "pendente" | "green" | "meio_green" | "red" | "meio_red" | "anulada" | "cashout";

export const STATUS_LABEL: Record<BetStatus, string> = {
  pendente: "Pendente",
  green: "Green",
  meio_green: "Meio Green",
  red: "Red",
  meio_red: "Meio Red",
  anulada: "Anulada",
  cashout: "Cashout",
};

// Text marks so status is never conveyed by color alone (accessibility).
export const STATUS_MARK: Record<BetStatus, string> = {
  pendente: "⏳",
  green: "✓",
  meio_green: "½✓",
  red: "✕",
  meio_red: "½✕",
  anulada: "–",
  cashout: "↺",
};

export const STATUS_LIST: BetStatus[] = [
  "pendente",
  "green",
  "meio_green",
  "red",
  "meio_red",
  "anulada",
  "cashout",
];

export type NamedRow = { id: string; name: string };

export type Bet = {
  id: string;
  bet_date: string;
  tipster_id: string | null;
  bookmaker_id: string | null;
  sport_id: string | null;
  bankroll_id: string | null;
  competition: string | null;
  entry: string;
  market: string | null;
  odd: number;
  stake: number;
  status: BetStatus;
  profit: number;
  notes: string | null;
  created_at: string;
};

export const DEFAULT_SPORTS = ["Futebol", "Basquete", "Tênis", "MMA", "E-Sports", "Vôlei"];

export const DEFAULT_BOOKMAKERS = ["Bet365", "Betano", "Superbet", "KTO", "Novibet", "Betfair"];

export function formatCurrency(value: number, currency = "BRL") {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatPercent(value: number) {
  return `${value >= 0 ? "" : ""}${value.toFixed(2)}%`;
}

export type Stats = {
  total: number;
  resolved: number;
  pending: number;
  greens: number;
  reds: number;
  staked: number;
  profit: number;
  roi: number;
  hitRate: number;
  avgOdd: number;
  avgStake: number;
};

const RESOLVED: BetStatus[] = ["green", "meio_green", "red", "meio_red", "cashout"];

export function computeStats(bets: Bet[]): Stats {
  const resolvedBets = bets.filter((b) => RESOLVED.includes(b.status));
  const staked = resolvedBets.reduce((sum, b) => sum + Number(b.stake), 0);
  const profit = bets.reduce((sum, b) => sum + Number(b.profit), 0);
  const greens = resolvedBets.filter(
    (b) => b.status === "green" || b.status === "meio_green",
  ).length;
  const reds = resolvedBets.filter((b) => b.status === "red" || b.status === "meio_red").length;
  const oddSum = bets.reduce((sum, b) => sum + Number(b.odd), 0);
  const stakeSum = bets.reduce((sum, b) => sum + Number(b.stake), 0);

  return {
    total: bets.length,
    resolved: resolvedBets.length,
    pending: bets.filter((b) => b.status === "pendente").length,
    greens,
    reds,
    staked,
    profit,
    roi: staked > 0 ? (profit / staked) * 100 : 0,
    hitRate: greens + reds > 0 ? (greens / (greens + reds)) * 100 : 0,
    avgOdd: bets.length ? oddSum / bets.length : 0,
    avgStake: bets.length ? stakeSum / bets.length : 0,
  };
}

export function bankrollSeries(bets: Bet[], initialBankroll: number) {
  const ordered = [...bets].sort((a, b) => a.bet_date.localeCompare(b.bet_date));
  const byDate = new Map<string, number>();
  for (const bet of ordered) {
    byDate.set(bet.bet_date, (byDate.get(bet.bet_date) ?? 0) + Number(bet.profit));
  }
  let running = initialBankroll;
  return Array.from(byDate.entries()).map(([date, dayProfit]) => {
    running += dayProfit;
    return {
      date,
      label: date.slice(8, 10) + "/" + date.slice(5, 7),
      banca: Number(running.toFixed(2)),
      lucro: Number(dayProfit.toFixed(2)),
    };
  });
}
