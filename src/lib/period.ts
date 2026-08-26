// Regra única de período e fuso (America/Sao_Paulo) usada por Dashboard,
// Histórico, Financeiro, Análise e Relatórios.
export const APP_TIMEZONE = "America/Sao_Paulo";

const fmt = new Intl.DateTimeFormat("en-US", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** ISO literal (YYYY-MM-DD) do instante informado no fuso do app, sem depender da locale. */
function isoInAppTz(base: Date): string {
  const parts = fmt.formatToParts(base);
  const values: Record<string, string> = {};
  for (const part of parts) if (part.type !== "literal") values[part.type] = part.value;
  return `${values["year"]}-${values["month"]}-${values["day"]}`;
}

/** Data ISO (YYYY-MM-DD) no fuso do app, com deslocamento opcional em dias. */
export function spDate(offsetDays = 0, base: Date = new Date()): string {
  const iso = isoInAppTz(base);
  if (!offsetDays) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  const shifted = new Date(Date.UTC(y!, m! - 1, d! + offsetDays));
  return shifted.toISOString().slice(0, 10);
}

export function spToday(): string {
  return spDate(0);
}

export type PeriodKey =
  "today" | "tomorrow" | "yesterday" | "7" | "30" | "90" | "month" | "lastmonth" | "year" | "all";

export const PERIOD_OPTIONS: { value: PeriodKey; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "tomorrow", label: "Amanhã" },
  { value: "yesterday", label: "Ontem" },
  { value: "7", label: "Últimos 7 dias" },
  { value: "30", label: "Últimos 30 dias" },
  { value: "90", label: "Últimos 90 dias" },
  { value: "month", label: "Mês atual" },
  { value: "lastmonth", label: "Mês anterior" },
  { value: "year", label: "Ano atual" },
  { value: "all", label: "Todo o período" },
];

export type DateRange = { start: string | null; end: string | null };

/** Intervalo inclusivo em datas ISO no fuso do app. `null` = sem limite. */
export function periodRange(period: PeriodKey): DateRange {
  const today = spToday();
  switch (period) {
    case "today":
      return { start: today, end: today };
    case "tomorrow": {
      const t = spDate(1);
      return { start: t, end: t };
    }
    case "yesterday": {
      const y = spDate(-1);
      return { start: y, end: y };
    }
    case "7":
      return { start: spDate(-6), end: today };
    case "30":
      return { start: spDate(-29), end: today };
    case "90":
      return { start: spDate(-89), end: today };
    case "month":
      return { start: `${today.slice(0, 7)}-01`, end: null };
    case "lastmonth": {
      const [y, m] = today.split("-").map(Number);
      const prev = new Date(Date.UTC(y!, m! - 2, 1));
      const month = prev.toISOString().slice(0, 7);
      const lastDay = new Date(Date.UTC(y!, m! - 1, 0)).toISOString().slice(0, 10);
      return { start: `${month}-01`, end: lastDay };
    }
    case "year":
      return { start: `${today.slice(0, 4)}-01-01`, end: null };
    case "all":
    default:
      return { start: null, end: null };
  }
}

export function inRange(date: string, range: DateRange): boolean {
  if (range.start && date < range.start) return false;
  if (range.end && date > range.end) return false;
  return true;
}

export function filterByPeriod<T extends { bet_date: string }>(rows: T[], period: PeriodKey): T[] {
  const range = periodRange(period);
  if (!range.start && !range.end) return rows;
  return rows.filter((row) => inRange(row.bet_date, range));
}

/** Semana corrente (segunda a domingo) no fuso do app. */
export function currentWeekRange(): DateRange {
  const today = spToday();
  const [y, m, d] = today.split("-").map(Number);
  const dow = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay(); // 0=dom
  const back = dow === 0 ? 6 : dow - 1;
  return { start: spDate(-back), end: today };
}

export const WEEKDAY_LABELS = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
}
