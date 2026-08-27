import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Chrome,
  Percent,
  Plus,
  Send,
  ShieldCheck,
  Target,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BetDialog } from "@/components/BetDialog";
import { computeStats, formatCurrency, formatPercent } from "@/lib/bets";
import {
  useBets,
  useExtensionSessions,
  useFinancialTransactions,
  useLookup,
  useProfile,
  useTelegramJobs,
  useTelegramLink,
  useTelegramPrefs,
} from "@/lib/queries";
import { PERIOD_OPTIONS, filterByPeriod, spToday, type PeriodKey } from "@/lib/period";
import {
  RISK_BADGE,
  chartTheme,
  dailySeries,
  displayMarket,
  filterByRange,
  groupPerf,
  monthGrid,
  overallRisk,
  previousRange,
  rankPerf,
  recentDays,
  riskIndicators,
  riskLevel,
  type DayCell,
  type Perf,
} from "@/lib/dashboard";
import { useTheme } from "@/lib/theme";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Vandeir Tracker Pro" },
      {
        name: "description",
        content:
          "Painel de decisão diária: saldo, ROI, capital em risco, apostas abertas e integrações.",
      },
      { property: "og:title", content: "Dashboard — Vandeir Tracker Pro" },
      {
        property: "og:description",
        content: "Saldo, ROI, risco e apostas em aberto da sua operação em um só painel.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const WEEK_LABELS = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];

const CARD = "kt-card min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm";

type RangeTab = "current" | "previous" | "all";

function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.label}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
            value === option.value
              ? "bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white shadow"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Delta({ label }: { label: string | null }) {
  if (!label) return <p className="mt-1 text-xs text-slate-500">Sem comparação no período</p>;
  return <p className="mt-1 text-xs text-slate-500">{label}</p>;
}

function KpiCard({
  label,
  value,
  icon,
  tone,
  children,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  tone: "positive" | "negative" | "neutral" | "warn";
  children?: ReactNode;
}) {
  const valueClass =
    tone === "positive"
      ? "text-emerald-600"
      : tone === "negative"
        ? "text-red-600"
        : tone === "warn"
          ? "text-amber-600"
          : "text-slate-900";
  return (
    <Card className={CARD}>
      <CardContent className="pt-6">
        <div className="flex items-start justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
            {label}
          </span>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600">
            {icon}
          </span>
        </div>
        <p className={`mt-3 truncate text-2xl font-bold ${valueClass}`}>{value}</p>
        {children}
      </CardContent>
    </Card>
  );
}

function SampleBadge() {
  return (
    <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
      <AlertTriangle className="h-3 w-3" /> Amostra baixa
    </span>
  );
}

function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4">
      <p className="text-sm text-slate-500">{text}</p>
      {action}
    </div>
  );
}

function Dashboard() {
  const [period, setPeriod] = useState<PeriodKey>("30");
  const [chartTab, setChartTab] = useState<"current" | "previous">("current");
  const [calendarMode, setCalendarMode] = useState<"month" | "30">("month");
  const [tipsterTab, setTipsterTab] = useState<RangeTab>("current");
  const [houseTab, setHouseTab] = useState<RangeTab>("current");
  const [segmentKind, setSegmentKind] = useState<"sports" | "markets">("sports");
  const [segmentTab, setSegmentTab] = useState<RangeTab>("current");
  const [betOpen, setBetOpen] = useState(false);
  const [calendarDate, setCalendarDate] = useState(() => {
    const [y, m] = spToday().split("-").map(Number);
    return { year: y!, month: m! - 1 };
  });

  const { user } = useAuth();
  const { theme } = useTheme();
  const chart = chartTheme(theme === "dark");

  const { data: bets = [], isLoading } = useBets();
  const { data: profile } = useProfile();
  const { data: tipsters = [] } = useLookup("tipsters");
  const { data: sports = [] } = useLookup("sports");
  const { data: bookmakers = [] } = useLookup("bookmakers");
  const { data: bankrolls = [] } = useLookup("bankrolls");
  const { data: transactions = [] } = useFinancialTransactions();
  const { data: prefs } = useTelegramPrefs();
  const { data: telegramLink } = useTelegramLink();
  const { data: telegramJobs = [] } = useTelegramJobs(30);
  const { data: extensionSessions = [] } = useExtensionSessions();

  const currency = profile?.currency ?? "BRL";
  const unitValue = Number(profile?.unit_value ?? 0);
  const userName =
    profile?.display_name?.trim().split(" ")[0] || user?.email?.split("@")[0] || "Apostador";

  const houseName = (id: string | null) =>
    bookmakers.find((row) => row.id === id)?.name ?? "Sem casa";

  const filtered = useMemo(() => filterByPeriod(bets, period), [bets, period]);
  const prevRange = useMemo(() => previousRange(period), [period]);
  const previousBets = useMemo(() => filterByRange(bets, prevRange), [bets, prevRange]);

  const stats = useMemo(() => computeStats(filtered), [filtered]);
  const prevStats = useMemo(() => computeStats(previousBets), [previousBets]);
  const allStats = useMemo(() => computeStats(bets), [bets]);

  const movements = useMemo(
    () => transactions.reduce((sum, item) => sum + Number(item.amount), 0),
    [transactions],
  );
  const balance = Number(profile?.initial_bankroll ?? 0) + movements + allStats.profit;

  const pendingBets = useMemo(() => bets.filter((bet) => bet.status === "pendente"), [bets]);
  const capitalAtRisk = pendingBets.reduce((sum, bet) => sum + Number(bet.stake), 0);
  const riskShare = balance > 0 ? (capitalAtRisk / balance) * 100 : 0;

  const indicators = useMemo(
    () =>
      riskIndicators(
        bets,
        filtered,
        {
          max_daily_loss: prefs?.max_daily_loss ?? 0,
          max_house_exposure: prefs?.max_house_exposure ?? 0,
          max_open_bets: prefs?.max_open_bets ?? 0,
          max_red_streak: prefs?.max_red_streak ?? 0,
          max_stake: prefs?.max_stake ?? 0,
        },
        houseName,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bets, filtered, prefs, bookmakers],
  );
  const level = overallRisk(indicators);

  const series = useMemo(() => dailySeries(filtered), [filtered]);
  const prevSeries = useMemo(() => dailySeries(previousBets), [previousBets]);
  const activeSeries = chartTab === "current" ? series : prevSeries;

  const calendarCells = useMemo<DayCell[]>(
    () =>
      calendarMode === "month"
        ? monthGrid(bets, calendarDate.year, calendarDate.month)
        : recentDays(bets, 30),
    [bets, calendarDate, calendarMode],
  );

  const monthProfit = useMemo(
    () =>
      monthGrid(bets, calendarDate.year, calendarDate.month)
        .filter((cell) => cell.isCurrentMonth && cell.profit !== null)
        .reduce((sum, cell) => sum + (cell.profit ?? 0), 0),
    [bets, calendarDate],
  );
  const prevMonthProfit = useMemo(
    () =>
      monthGrid(bets, calendarDate.year, calendarDate.month - 1)
        .filter((cell) => cell.isCurrentMonth && cell.profit !== null)
        .reduce((sum, cell) => sum + (cell.profit ?? 0), 0),
    [bets, calendarDate],
  );

  const datasetFor = (tab: RangeTab) =>
    tab === "current" ? filtered : tab === "previous" ? previousBets : bets;

  const tipsterRanking = useMemo(
    () =>
      rankPerf(
        groupPerf(
          datasetFor(tipsterTab),
          (bet) => bet.tipster_id ?? "none",
          (key) => tipsters.find((row) => row.id === key)?.name ?? "Próprias",
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tipsterTab, filtered, previousBets, bets, tipsters],
  );

  const houseRanking = useMemo(
    () =>
      rankPerf(
        groupPerf(
          datasetFor(houseTab),
          (bet) => bet.bookmaker_id ?? "none",
          (key) => bookmakers.find((row) => row.id === key)?.name ?? "Sem casa",
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [houseTab, filtered, previousBets, bets, bookmakers],
  );

  const segmentRanking = useMemo(() => {
    const dataset = datasetFor(segmentTab);
    const rows =
      segmentKind === "sports"
        ? groupPerf(
            dataset,
            (bet) => bet.sport_id ?? "none",
            (key) => sports.find((row) => row.id === key)?.name ?? "Sem esporte",
          )
        : groupPerf(
            dataset,
            (bet) => displayMarket(bet.market),
            (key) => key.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase()),
          );
    return rankPerf(rows, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segmentKind, segmentTab, filtered, previousBets, bets, sports]);

  const openBets = useMemo(
    () =>
      [...pendingBets]
        .sort((a, b) => a.bet_date.localeCompare(b.bet_date) || b.stake - a.stake)
        .slice(0, 5),
    [pendingBets],
  );

  const telegramQueue = telegramJobs.filter(
    (job) => job.status === "pending" || job.status === "processing" || job.status === "review",
  ).length;
  const telegramErrors = telegramJobs.filter((job) => job.status === "error").length;
  const telegramLastDone = telegramJobs.find((job) => job.status === "done");
  const telegramConnected = !!telegramLink?.chat_id;
  const extensionSession = extensionSessions[0];

  const compareLabel = (current: number, previous: number, kind: "money" | "percent") => {
    if (!prevRange) return null;
    const diff = current - previous;
    const formatted = kind === "money" ? formatCurrency(diff, currency) : `${diff.toFixed(2)} p.p.`;
    return `${diff >= 0 ? "▲" : "▼"} ${formatted} vs. período anterior`;
  };

  const unitsLabel = (value: number) =>
    unitValue > 0 ? ` · ${(value / unitValue).toFixed(2)}u` : "";

  if (isLoading) {
    return (
      <div className="kt-page min-h-[calc(100vh-4rem)] space-y-6 rounded-2xl p-4 sm:p-8">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[0, 1, 2, 3, 4].map((index) => (
            <Skeleton key={index} className="h-32 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-80 rounded-2xl lg:col-span-8" />
          <Skeleton className="h-80 rounded-2xl lg:col-span-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="kt-page min-h-[calc(100vh-4rem)] space-y-6 rounded-2xl p-4 sm:p-8">
      {/* 1. Cabeçalho de decisão */}
      <section className="kt-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${
                level === "danger"
                  ? "border-red-300 bg-red-50 text-red-700"
                  : level === "warn"
                    ? "border-amber-300 bg-amber-50 text-amber-700"
                    : "border-emerald-300 bg-emerald-50 text-emerald-700"
              }`}
            >
              {level === "ok" ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              {RISK_BADGE[level]}
            </span>
            <h1 className="mt-3 truncate text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Olá, {userName}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Painel de decisão diária com dados reais da sua operação.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={period} onValueChange={(value) => setPeriod(value as PeriodKey)}>
              <SelectTrigger className="h-10 w-[180px] border-slate-200 bg-white text-sm font-semibold text-slate-700">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-slate-200 bg-white text-slate-800">
                {PERIOD_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="cursor-pointer">
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              title="Registrar nova aposta"
              onClick={() => setBetOpen(true)}
              className="h-10 gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 font-semibold text-white hover:brightness-110"
            >
              <Plus className="h-4 w-4" /> Nova aposta
            </Button>

            <Button
              asChild
              variant="outline"
              className="kt-outline h-10 gap-2 rounded-xl border-slate-200 bg-white font-semibold"
            >
              <Link to="/pendentes-hoje" title="Ver apostas pendentes">
                Ver pendentes
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
                  {pendingBets.length}
                </span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <BetDialog
        open={betOpen}
        onOpenChange={setBetOpen}
        bet={null}
        tipsters={tipsters}
        bookmakers={bookmakers}
        sports={sports}
        bankrolls={bankrolls}
      />

      {/* 2. KPIs principais */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          label="Saldo da banca"
          value={formatCurrency(balance, currency)}
          icon={<Wallet className="h-4 w-4" />}
          tone={balance >= 0 ? "positive" : "negative"}
        >
          <p className="mt-1 text-xs text-slate-500">
            {stats.profit >= 0 ? "+" : ""}
            {formatCurrency(stats.profit, currency)}
            {unitsLabel(stats.profit)} no período
          </p>
        </KpiCard>

        <KpiCard
          label="Lucro líquido"
          value={formatCurrency(stats.profit, currency)}
          icon={<TrendingUp className="h-4 w-4" />}
          tone={stats.profit >= 0 ? "positive" : "negative"}
        >
          <Delta label={compareLabel(stats.profit, prevStats.profit, "money")} />
        </KpiCard>

        <KpiCard
          label="ROI"
          value={formatPercent(stats.roi)}
          icon={<Percent className="h-4 w-4" />}
          tone={stats.roi >= 0 ? "positive" : "negative"}
        >
          <Delta label={compareLabel(stats.roi, prevStats.roi, "percent")} />
        </KpiCard>

        <KpiCard
          label="Capital em risco"
          value={formatCurrency(capitalAtRisk, currency)}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={capitalAtRisk > 0 ? "warn" : "neutral"}
        >
          <p className="mt-1 text-xs text-slate-500">
            {pendingBets.length} aberta(s) · {riskShare.toFixed(1)}% da banca
          </p>
        </KpiCard>

        <KpiCard
          label="Taxa de acerto"
          value={formatPercent(stats.hitRate)}
          icon={<Target className="h-4 w-4" />}
          tone="neutral"
        >
          <p className="mt-1 text-xs text-slate-500">
            {stats.greens} greens · {stats.reds} reds
            {stats.avgOdd > 0 ? ` · odd méd. ${stats.avgOdd.toFixed(2)}` : ""}
          </p>
        </KpiCard>
      </div>

      {/* 3. Resultado e apostas em aberto */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className={`${CARD} lg:col-span-8`}>
          <CardHeader className="flex flex-col gap-3 pb-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-bold text-slate-900">
                Evolução da banca
              </CardTitle>
              <p className="text-xs text-slate-500">
                Resultado diário e lucro acumulado no período selecionado.
              </p>
            </div>
            <Segmented
              label="Série do gráfico"
              value={chartTab}
              onChange={setChartTab}
              options={[
                { value: "current", label: "Período selecionado" },
                { value: "previous", label: "Comparativo anterior" },
              ]}
            />
          </CardHeader>
          <CardContent className="h-72">
            {activeSeries.length === 0 ? (
              <EmptyState
                text={
                  chartTab === "previous"
                    ? "Sem apostas no período anterior equivalente."
                    : "Registre apostas para acompanhar a evolução da banca."
                }
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={activeSeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chart.grid} />
                  <XAxis
                    dataKey="label"
                    stroke={chart.axis}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    stroke={chart.axis}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    stroke={chart.axis}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={chart.tooltip}
                    formatter={(value: number, name: string) => [
                      formatCurrency(value, currency),
                      name === "diario" ? "Resultado do dia" : "Lucro acumulado",
                    ]}
                  />
                  <Legend
                    formatter={(name) => (
                      <span style={{ color: chart.axis, fontSize: 12 }}>
                        {name === "diario" ? "Resultado do dia" : "Lucro acumulado"}
                      </span>
                    )}
                  />
                  <Bar yAxisId="left" dataKey="diario" radius={[4, 4, 0, 0]} maxBarSize={34}>
                    {activeSeries.map((entry) => (
                      <Cell
                        key={entry.date}
                        fill={entry.diario >= 0 ? chart.positive : chart.negative}
                      />
                    ))}
                  </Bar>
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="acumulado"
                    stroke={chartTab === "current" ? chart.line : chart.lineCompare}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className={`${CARD} lg:col-span-4`}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold text-slate-900">
              Apostas abertas agora
            </CardTitle>
            <p className="text-xs text-slate-500">Capital e decisões que pedem acompanhamento.</p>
          </CardHeader>
          <CardContent className="space-y-2">
            {openBets.length === 0 ? (
              <EmptyState
                text="Nenhuma aposta pendente no momento."
                action={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="kt-outline rounded-lg"
                    onClick={() => setBetOpen(true)}
                  >
                    Registrar aposta
                  </Button>
                }
              />
            ) : (
              openBets.map((bet) => {
                const late = bet.bet_date < spToday();
                return (
                  <div
                    key={bet.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{bet.entry}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {houseName(bet.bookmaker_id)} · odd {Number(bet.odd).toFixed(2)} ·{" "}
                        {bet.bet_date.split("-").reverse().join("/")}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-slate-900">
                        {formatCurrency(Number(bet.stake), currency)}
                      </p>
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          late
                            ? "bg-amber-100 text-amber-700"
                            : "bg-sky-100 text-sky-700 dark:text-sky-300"
                        }`}
                      >
                        {late ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : (
                          <Target className="h-3 w-3" />
                        )}
                        {late ? "Atrasada" : "Em aberto"}
                      </span>
                    </div>
                  </div>
                );
              })
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-xs">
              <Link
                to="/pendentes-hoje"
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:text-emerald-400"
              >
                Ver todas as {pendingBets.length} pendentes <ArrowRight className="h-3 w-3" />
              </Link>
              <span className="font-semibold text-slate-600">
                {formatCurrency(capitalAtRisk, currency)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 4. Calendário e comparação de desempenho */}
      <Card className={CARD}>
        <CardHeader className="flex flex-col gap-3 pb-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="text-base font-bold text-slate-900">
              {calendarMode === "month"
                ? `${MONTH_NAMES[calendarDate.month]} ${calendarDate.year}`
                : "Últimos 30 dias"}
            </CardTitle>
            <p className="text-xs text-slate-500">
              {calendarMode === "month" ? (
                <>
                  Lucro do mês:{" "}
                  <span
                    className={
                      monthProfit >= 0
                        ? "font-semibold text-emerald-600"
                        : "font-semibold text-red-600"
                    }
                  >
                    {formatCurrency(monthProfit, currency)}
                  </span>{" "}
                  · mês anterior: {formatCurrency(prevMonthProfit, currency)}
                </>
              ) : (
                "Resultado diário dos últimos 30 dias"
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Modo do calendário"
              value={calendarMode}
              onChange={setCalendarMode}
              options={[
                { value: "month", label: "Comparativo mensal" },
                { value: "30", label: "Últimos 30 dias" },
              ]}
            />
            {calendarMode === "month" && (
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  title="Mês anterior"
                  aria-label="Mês anterior"
                  className="h-8 w-8 rounded-lg border-slate-200 bg-white"
                  onClick={() =>
                    setCalendarDate((prev) =>
                      prev.month === 0
                        ? { year: prev.year - 1, month: 11 }
                        : { year: prev.year, month: prev.month - 1 },
                    )
                  }
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  title="Próximo mês"
                  aria-label="Próximo mês"
                  className="h-8 w-8 rounded-lg border-slate-200 bg-white"
                  onClick={() =>
                    setCalendarDate((prev) =>
                      prev.month === 11
                        ? { year: prev.year + 1, month: 0 }
                        : { year: prev.year, month: prev.month + 1 },
                    )
                  }
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {calendarMode === "month" && (
            <div className="mb-3 grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-500 sm:text-sm">
              {WEEK_LABELS.map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>
          )}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {calendarCells.map((cell) => {
              const dim = !cell.isCurrentMonth || cell.isFuture || cell.profit === null;
              const positive = (cell.profit ?? 0) >= 0;
              return (
                <div
                  key={cell.iso}
                  className={`flex min-h-[76px] flex-col justify-between rounded-lg border p-2 sm:min-h-[84px] sm:p-2.5 ${
                    cell.isToday
                      ? "border-emerald-400 bg-emerald-50 ring-1 ring-emerald-400"
                      : dim
                        ? "border-slate-100 bg-slate-50 opacity-50"
                        : "border-slate-200 bg-white"
                  }`}
                >
                  <span
                    className={`text-xs font-bold sm:text-sm ${cell.isCurrentMonth ? "text-slate-700" : "text-slate-400"}`}
                  >
                    {cell.day}
                  </span>
                  {cell.profit !== null && (
                    <span className="leading-tight">
                      <span className="block text-xs text-slate-500">{cell.count} ap.</span>
                      <span
                        className={`flex items-center gap-0.5 text-xs font-bold sm:text-sm ${positive ? "text-emerald-600" : "text-red-600"}`}
                      >
                        {positive ? (
                          <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        ) : (
                          <X className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        )}
                        {formatCurrency(cell.profit, currency)}
                      </span>
                      {unitValue > 0 && (
                        <span className="block text-xs text-slate-500">
                          {(cell.profit / unitValue).toFixed(2)}u
                        </span>
                      )}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 5 e 6. Central de risco e integrações */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className={`${CARD} lg:col-span-7`}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold text-slate-900">Central de risco</CardTitle>
            <p className="text-xs text-slate-500">
              Os mesmos limites que protegem seus alertas do Telegram.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {indicators.map((item) => {
              const tone = riskLevel(item.ratio);
              const percent = item.ratio === null ? 0 : Math.min(100, item.ratio * 100);
              const fmt = (value: number) =>
                item.kind === "money" ? formatCurrency(value, currency) : String(value);
              return (
                <div key={item.key}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-800">{item.label}</span>
                    {item.ratio === null ? (
                      <Link
                        to="/cadastros"
                        className="text-xs font-semibold text-slate-500 underline underline-offset-2 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                      >
                        Sem limite configurado · configurar
                      </Link>
                    ) : (
                      <span
                        className={`text-xs font-bold ${
                          tone === "danger"
                            ? "text-red-600"
                            : tone === "warn"
                              ? "text-amber-600"
                              : "text-emerald-600"
                        }`}
                      >
                        {Math.round(percent)}% · {fmt(item.value)} / {fmt(item.limit)}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        tone === "danger"
                          ? "bg-red-500"
                          : tone === "warn"
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{item.detail}</p>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <div className="grid gap-4 lg:col-span-5">
          <Card className={CARD}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Send className="h-4 w-4" /> Telegram
              </CardTitle>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  telegramConnected
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {telegramConnected ? "Conectado" : "Desconectado"}
              </span>
            </CardHeader>
            <CardContent className="space-y-1 text-xs text-slate-500">
              {telegramConnected ? (
                <>
                  <p>
                    Última aposta processada:{" "}
                    <span className="font-semibold text-slate-700">
                      {telegramLastDone
                        ? new Date(telegramLastDone.updated_at).toLocaleString("pt-BR", {
                            timeZone: "America/Sao_Paulo",
                          })
                        : "nenhuma ainda"}
                    </span>
                  </p>
                  <p>
                    Na fila: {telegramQueue} · Erros recentes: {telegramErrors}
                  </p>
                </>
              ) : (
                <p>Vincule seu Telegram no Perfil para registrar apostas por print.</p>
              )}
              <Button
                asChild
                variant="outline"
                size="sm"
                className="kt-outline mt-2 rounded-lg border-slate-200 bg-white"
              >
                <Link to="/cadastros" title="Abrir monitor do Telegram">
                  Abrir monitor <ArrowRight className="ml-1 h-3 w-3" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card className={CARD}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Chrome className="h-4 w-4" /> Extensão Chrome
              </CardTitle>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  extensionSession
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {extensionSession ? "Conectada" : "Desconectada"}
              </span>
            </CardHeader>
            <CardContent className="space-y-1 text-xs text-slate-500">
              {extensionSession ? (
                <>
                  <p className="font-semibold text-slate-700">
                    {extensionSession.label ?? "Sessão da extensão"}
                  </p>
                  <p>
                    Conectada em{" "}
                    {new Date(extensionSession.created_at).toLocaleString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                    })}
                  </p>
                </>
              ) : (
                <p>Gere um código de pareamento no Perfil para conectar a extensão.</p>
              )}
              <Button
                asChild
                variant="outline"
                size="sm"
                className="kt-outline mt-2 rounded-lg border-slate-200 bg-white"
              >
                <Link to="/cadastros" title="Gerenciar extensão Chrome">
                  Gerenciar extensão <ArrowRight className="ml-1 h-3 w-3" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 7. Rankings */}
      <div className="grid gap-4 lg:grid-cols-2">
        <RankingCard
          title="Resumo de tipsters"
          subtitle="Top 5 do período"
          rows={tipsterRanking}
          tab={tipsterTab}
          onTab={setTipsterTab}
          currency={currency}
          ctaLabel="Ver tipsters"
          ctaTo="/tipsters"
        />
        <RankingCard
          title="Casas de apostas"
          subtitle="Volume, saldo e performance"
          rows={houseRanking}
          tab={houseTab}
          onTab={setHouseTab}
          currency={currency}
          showVolume
          ctaLabel="Ver financeiro"
          ctaTo="/financeiro"
        />
      </div>

      {/* 8. Top esportes e mercados */}
      <Card className={CARD}>
        <CardHeader className="flex flex-col gap-3 pb-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="text-base font-bold text-slate-900">
              Top esportes e mercados
            </CardTitle>
            <p className="text-xs text-slate-500">Segmentos mais e menos lucrativos.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Tipo de segmento"
              value={segmentKind}
              onChange={setSegmentKind}
              options={[
                { value: "sports", label: "Esportes" },
                { value: "markets", label: "Mercados" },
              ]}
            />
            <Segmented
              label="Período do segmento"
              value={segmentTab}
              onChange={setSegmentTab}
              options={[
                { value: "current", label: "Atual" },
                { value: "previous", label: "Anterior" },
                { value: "all", label: "Geral" },
              ]}
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {segmentRanking.length === 0 ? (
            <EmptyState text="Sem apostas resolvidas para este recorte." />
          ) : (
            segmentRanking.map((row) => (
              <div
                key={row.key}
                className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-xs font-bold text-slate-600">
                    {row.position ?? "–"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {row.label}
                      {row.lowSample && <SampleBadge />}
                    </p>
                    <p className="text-xs text-slate-500">
                      {row.resolved} resolvidas · {formatPercent(row.hitRate)} de acerto
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-left sm:text-right">
                  <p
                    className={`text-sm font-bold ${row.profit >= 0 ? "text-emerald-600" : "text-red-600"}`}
                  >
                    {row.profit >= 0 ? "+" : ""}
                    {formatCurrency(row.profit, currency)}
                  </p>
                  <p className="text-xs text-slate-500">ROI {formatPercent(row.roi)}</p>
                </div>
              </div>
            ))
          )}
          <div className="pt-1">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="kt-outline rounded-lg border-slate-200 bg-white"
            >
              <Link to="/analise" title="Abrir análise gráfica">
                Abrir análise completa <ArrowRight className="ml-1 h-3 w-3" />
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function RankingCard({
  title,
  subtitle,
  rows,
  tab,
  onTab,
  currency,
  showVolume,
  ctaLabel,
  ctaTo,
}: {
  title: string;
  subtitle: string;
  rows: (Perf & { position: number | null })[];
  tab: RangeTab;
  onTab: (value: RangeTab) => void;
  currency: string;
  showVolume?: boolean;
  ctaLabel: string;
  ctaTo: "/tipsters" | "/financeiro" | "/apostas";
}) {
  return (
    <Card className={CARD}>
      <CardHeader className="flex flex-col gap-3 pb-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base font-bold text-slate-900">{title}</CardTitle>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <Segmented
          label={`Período de ${title}`}
          value={tab}
          onChange={onTab}
          options={[
            { value: "current", label: "Atual" },
            { value: "previous", label: "Anterior" },
            { value: "all", label: "Geral" },
          ]}
        />
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.length === 0 ? (
          <EmptyState text="Sem apostas resolvidas para este recorte." />
        ) : (
          rows.map((row) => (
            <div
              key={row.key}
              className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-xs font-bold text-slate-600">
                  {row.position ?? "–"}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {row.label}
                    {row.lowSample && <SampleBadge />}
                  </p>
                  <p className="text-xs text-slate-500">
                    {row.resolved} resolvidas ({row.greens}G / {row.reds}R) · odd méd.{" "}
                    {row.avgOdd.toFixed(2)} · acerto {formatPercent(row.hitRate)}
                    {showVolume ? ` · volume ${formatCurrency(row.staked, currency)}` : ""}
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-left sm:text-right">
                <p
                  className={`text-sm font-bold ${row.profit >= 0 ? "text-emerald-600" : "text-red-600"}`}
                >
                  {row.profit >= 0 ? "+" : ""}
                  {formatCurrency(row.profit, currency)}
                </p>
                <p className="text-xs text-slate-500">ROI {formatPercent(row.roi)}</p>
              </div>
            </div>
          ))
        )}
        <div className="pt-1">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="kt-outline rounded-lg border-slate-200 bg-white"
          >
            <Link to={ctaTo} title={ctaLabel}>
              {ctaLabel} <ArrowRight className="ml-1 h-3 w-3" />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
