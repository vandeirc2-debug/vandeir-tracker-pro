import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  DollarSign,
  Target,
  TrendingUp,
  Trophy,
  Wallet,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { computeStats, formatCurrency, formatPercent } from "@/lib/bets";
import { useBets, useLookup, useProfile } from "@/lib/queries";
import { PERIOD_OPTIONS, filterByPeriod, spToday, type PeriodKey } from "@/lib/period";
import { drawdown, streaks } from "@/lib/analytics";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Vandeir Tracker Pro" },
      {
        name: "description",
        content: "Resumo da banca: lucro, ROI, taxa de acerto e evolução das suas apostas.",
      },
    ],
  }),
  component: Dashboard,
});

// Períodos e fuso vêm de src/lib/period.ts (America/Sao_Paulo) para todas as telas.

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

function Dashboard() {
  const [period, setPeriod] = useState<PeriodKey>("30");
  const { data: bets = [], isLoading } = useBets();
  const { data: profile } = useProfile();
  const { user } = useAuth();
  const { data: tipsters = [] } = useLookup("tipsters");
  const { data: sports = [] } = useLookup("sports");
  const { data: bookmakers = [] } = useLookup("bookmakers");
  const currency = profile?.currency ?? "BRL";

  const [calendarDate, setCalendarDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const userName =
    profile?.display_name?.trim().split(" ")[0] || user?.email?.split("@")[0] || "Apostador";

  const filtered = useMemo(() => filterByPeriod(bets, period), [bets, period]);

  const stats = useMemo(() => computeStats(filtered), [filtered]);
  const resolvedBets = stats.total - stats.pending;

  // Unidade configurada pelo usuário no Perfil
  const unitValue = Number(profile?.unit_value ?? 0) || 1;
  const totalUnits = stats.profit / unitValue;

  const handlePrevMonth = () => {
    setCalendarDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCalendarDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const calendarDays = useMemo(() => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    let startDayOfWeek = firstDayOfMonth.getDay();
    const totalDaysInMonth = lastDayOfMonth.getDate();

    const prevMonthLastDay = new Date(year, month, 0).getDate();
    const days = [];

    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      days.push({ dateObj: d, isCurrentMonth: false });
    }

    for (let i = 1; i <= totalDaysInMonth; i++) {
      const d = new Date(year, month, i);
      days.push({ dateObj: d, isCurrentMonth: true });
    }

    const remainingDays = 35 - days.length > 0 ? 35 - days.length : 42 - days.length;
    for (let i = 1; i <= remainingDays; i++) {
      const d = new Date(year, month + 1, i);
      days.push({ dateObj: d, isCurrentMonth: false });
    }

    const profitMap = new Map<string, number>();
    for (const b of bets) {
      if (!b.bet_date) continue;
      const current = profitMap.get(b.bet_date) ?? 0;
      const profit = Number(b.profit) || 0;
      profitMap.set(b.bet_date, current + profit);
    }

    const todayStr = spToday();

    return days.map(({ dateObj, isCurrentMonth }) => {
      const isoString = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(dateObj.getDate()).padStart(2, "0")}`;
      const profitVal = profitMap.get(isoString);
      const isToday = isoString === todayStr;

      return {
        date: dateObj.getDate(),
        isCurrentMonth,
        isToday,
        profit: profitVal !== undefined ? profitVal : null,
      };
    });
  }, [calendarDate, bets]);

  const dailySeries = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const bet of filtered) {
      if (!bet.bet_date) continue;
      grouped.set(bet.bet_date, (grouped.get(bet.bet_date) ?? 0) + Number(bet.profit));
    }

    const sortedDates = Array.from(grouped.keys()).sort();
    let accumulatedProfit = 0;
    const data = [];

    for (const date of sortedDates) {
      const dailyProfit = grouped.get(date) ?? 0;
      accumulatedProfit += dailyProfit;

      const [y, m, d] = date.split("-");
      const dateObj = new Date(Number(y), Number(m) - 1, Number(d));
      const formatter = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
      const label = formatter.format(dateObj).replace(".", "");

      data.push({
        label,
        diario: dailyProfit,
        acumulado: accumulatedProfit,
      });
    }
    return data;
  }, [filtered]);

  const byTipster = useMemo(() => {
    const map = new Map<string, number>();
    for (const bet of filtered) {
      const name = tipsters.find((t) => t.id === bet.tipster_id)?.name ?? "Próprias";
      map.set(name, (map.get(name) ?? 0) + Number(bet.profit));
    }
    return Array.from(map, ([name, lucro]) => ({ name, lucro: Number(lucro.toFixed(2)) })).sort(
      (a, b) => b.lucro - a.lucro,
    );
  }, [filtered, tipsters]);

  const bySport = useMemo(() => {
    const map = new Map<string, number>();
    for (const bet of filtered) {
      const name = sports.find((s) => s.id === bet.sport_id)?.name ?? "Outros";
      map.set(name, (map.get(name) ?? 0) + 1);
    }
    return Array.from(map, ([name, value]) => ({ name, value }));
  }, [filtered, sports]);

  const byBookmaker = useMemo(() => {
    const map = new Map<string, number>();
    for (const bet of filtered) {
      const name = bookmakers.find((b) => b.id === bet.bookmaker_id)?.name ?? "Outras";
      map.set(name, (map.get(name) ?? 0) + Number(bet.profit));
    }
    return Array.from(map, ([name, lucro]) => ({ name, lucro: Number(lucro.toFixed(2)) })).sort(
      (a, b) => b.lucro - a.lucro,
    );
  }, [filtered, bookmakers]);

  const streak = useMemo(() => streaks(filtered), [filtered]);
  const dd = useMemo(() => drawdown(filtered), [filtered]);

  // Pendentes de hoje (mesma base já carregada, sem consulta extra).
  const pendingToday = useMemo(() => {
    const todayStr = spToday();
    return bets.filter((b) => b.bet_date === todayStr && b.status === "pendente").length;
  }, [bets]);

  const secondaryKpis: { label: string; value: string; hint: string; to?: "/pendentes-hoje" }[] = [
    {
      label: "Taxa de acerto",
      value: formatPercent(stats.hitRate),
      hint: `${stats.greens} green(s) x ${stats.reds} red(s)`,
    },
    {
      label: "Sequência atual",
      value:
        streak.currentKind === null
          ? "—"
          : `${streak.current} ${streak.currentKind === "green" ? "green" : "red"}${streak.current > 1 ? "s" : ""}`,
      hint: `Melhor: ${streak.maxGreen} green(s) · Pior: ${streak.maxRed} red(s)`,
    },
    {
      label: "Drawdown máximo",
      value: formatCurrency(-dd.maxDrawdown, currency),
      hint:
        dd.recoveryDays === null
          ? dd.maxDrawdown > 0
            ? "Ainda não recuperado"
            : "Sem queda registrada"
          : `Recuperado em ${dd.recoveryDays} dia(s)`,
    },
    {
      label: "Pendentes no período",
      value: String(stats.pending),
      hint: `${pendingToday} hoje · abrir central de resultados`,
      to: "/pendentes-hoje" as const,
    },
  ];

  const pieColors = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6"];

  return (
    <div className="kt-page space-y-6 rounded-2xl p-4 sm:p-8 min-h-[calc(100vh-4rem)]">
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 px-5 py-6 shadow-xl sm:px-7">
        <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="absolute -bottom-24 right-1/3 h-48 w-48 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Visão da banca
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white">Olá, {userName}</h1>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              Acompanhe desempenho, exposição e resultados das suas apostas em um só lugar.
            </p>
          </div>
          <Select value={period} onValueChange={(value) => setPeriod(value as PeriodKey)}>
            <SelectTrigger className="w-[190px] border-white/15 bg-white/10 text-sm font-semibold text-white shadow-none backdrop-blur hover:bg-white/15">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border-slate-200 bg-white text-slate-800">
              {PERIOD_OPTIONS.map((p) => (
                <SelectItem
                  key={p.value}
                  value={p.value}
                  className="cursor-pointer focus:bg-slate-100 focus:text-slate-900"
                >
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Apostas Concluídas</span>
              <Target className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">{resolvedBets}</p>
            <p className="mt-1 text-xs text-slate-500">de {stats.total} apostas totais</p>
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Total Investido</span>
              <DollarSign className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">
              {formatCurrency(stats.staked, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Stake total das apostas</p>
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Lucro Total</span>
              <TrendingUp className="h-4 w-4 text-emerald-500" />
            </div>
            <p
              className={`mt-4 text-3xl font-bold ${stats.profit >= 0 ? "text-emerald-500" : "text-red-500"}`}
            >
              {formatCurrency(stats.profit, currency)}
            </p>
            <p
              className={`mt-0.5 text-xs font-semibold ${totalUnits >= 0 ? "text-emerald-600" : "text-red-600"}`}
            >
              {totalUnits >= 0 ? "+" : ""}
              {totalUnits.toFixed(2)}u
            </p>
            <p className="mt-1 text-xs text-slate-500">Resultado líquido das apostas</p>
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">ROI</span>
              <BarChart3 className="h-4 w-4 text-slate-400" />
            </div>
            <p
              className={`mt-4 text-3xl font-bold ${stats.roi >= 0 ? "text-emerald-500" : "text-red-500"}`}
            >
              {formatPercent(stats.roi)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Retorno sobre investimento</p>
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Saldo da Banca</span>
              <Wallet className="h-4 w-4 text-emerald-500" />
            </div>
            <p
              className={`mt-4 text-3xl font-bold ${
                Number(profile?.initial_bankroll ?? 0) + stats.profit >= 0
                  ? "text-emerald-500"
                  : "text-red-500"
              }`}
            >
              {formatCurrency(Number(profile?.initial_bankroll ?? 0) + stats.profit, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Resultado líquido + saldo inicial da banca.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {secondaryKpis.map((kpi) => (
          <Card
            key={kpi.label}
            className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <CardContent className="pt-6">
              <p className="text-sm font-semibold text-slate-700">{kpi.label}</p>
              <p className="mt-3 text-2xl font-bold text-slate-900">{kpi.value}</p>
              {kpi.to ? (
                <Link
                  to={kpi.to}
                  className="mt-1 inline-block text-xs font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                >
                  {kpi.hint}
                </Link>
              ) : (
                <p className="mt-1 text-xs text-slate-500">{kpi.hint}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="bg-white border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-slate-700" />
            <CardTitle className="text-lg font-bold text-slate-900">
              {MONTH_NAMES[calendarDate.getMonth()]} {calendarDate.getFullYear()}
            </CardTitle>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
              onClick={handlePrevMonth}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
              onClick={handleNextMonth}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1 text-center font-semibold text-xs text-slate-500 mb-2">
            <span>DOM</span>
            <span>SEG</span>
            <span>TER</span>
            <span>QUA</span>
            <span>QUI</span>
            <span>SEX</span>
            <span>SÁB</span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((day, idx) => {
              const hasProfit = day.profit !== null;
              const isPositive = (day.profit ?? 0) >= 0;

              return (
                <div
                  key={idx}
                  className={`min-h-[100px] p-2 rounded-lg border flex flex-col justify-between transition-colors ${
                    day.isToday
                      ? "bg-blue-50/70 border-blue-400 ring-1 ring-blue-400 shadow-sm"
                      : day.isCurrentMonth
                        ? "bg-slate-50 border-slate-200"
                        : "bg-slate-100/50 border-slate-100 opacity-40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold ${day.isToday ? "bg-blue-600 text-white px-1.5 py-0.5 rounded-full" : day.isCurrentMonth ? "text-slate-700" : "text-slate-400"}`}
                    >
                      {day.date}
                    </span>
                  </div>

                  {hasProfit && (
                    <div className="my-auto text-center py-1">
                      <span
                        className={`block text-sm font-bold ${isPositive ? "text-emerald-600" : "text-red-600"}`}
                      >
                        {isPositive ? "+" : ""}
                        {formatCurrency(day.profit!, currency)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="bg-white border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-slate-700" />
            <CardTitle className="text-base font-bold text-slate-900">Taxa de Acerto</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-end justify-between mb-2">
            <span className="text-sm font-medium text-slate-500">Taxa atual</span>
            <span className="text-sm font-bold text-slate-900">{formatPercent(stats.hitRate)}</span>
          </div>
          <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#65a30d] transition-all duration-500"
              style={{ width: `${stats.hitRate}%` }}
            ></div>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {formatPercent(stats.hitRate)} ({stats.reds} derrotas de {resolvedBets} apostas)
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="bg-white border-slate-200 shadow-sm rounded-xl">
          <CardHeader>
            <CardTitle className="text-base font-bold text-slate-900">
              Lucro Diário e Acumulado
            </CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {isLoading || dailySeries.length === 0 ? (
              <p className="text-sm text-slate-500">Registre apostas para ver a evolução.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />

                  <YAxis
                    yAxisId="left"
                    orientation="left"
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />

                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />

                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      backgroundColor: "#ffffff",
                      color: "#0f172a",
                    }}
                    formatter={(value: number, name: string) => [
                      formatCurrency(value, currency),
                      name === "diario" ? "Lucro Diário" : "Lucro Acumulado",
                    ]}
                  />

                  <Bar yAxisId="left" dataKey="diario" radius={[4, 4, 0, 0]} maxBarSize={40}>
                    {dailySeries.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.diario >= 0 ? "#10b981" : "#ef4444"}
                      />
                    ))}
                  </Bar>

                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="acumulado"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={{ r: 4, fill: "#3b82f6" }}
                    activeDot={{ r: 6 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-sm rounded-xl">
          <CardHeader>
            <CardTitle className="text-base font-bold text-slate-900">Lucro por Tipster</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {byTipster.length === 0 ? (
              <p className="text-sm text-slate-500">Sem dados no período.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byTipster}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      backgroundColor: "#ffffff",
                      color: "#0f172a",
                    }}
                    formatter={(value: number) => formatCurrency(value, currency)}
                  />
                  <Bar dataKey="lucro" radius={[4, 4, 0, 0]}>
                    {byTipster.map((row) => (
                      <Cell key={row.name} fill={row.lucro >= 0 ? "#10b981" : "#ef4444"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="bg-white border-slate-200 shadow-sm rounded-xl">
          <CardHeader>
            <CardTitle className="text-base font-bold text-slate-900">Resumo por Esporte</CardTitle>
            <CardDescription className="text-slate-500">
              Performance detalhada por modalidade esportiva
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {bySport.length === 0 ? (
              <p className="text-sm text-slate-500">Sem dados no período.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={bySport}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={60}
                    outerRadius={90}
                    stroke="none"
                  >
                    {bySport.map((row, index) => (
                      <Cell key={row.name} fill={pieColors[index % pieColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      backgroundColor: "#ffffff",
                      color: "#0f172a",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-sm rounded-xl">
          <CardHeader>
            <CardTitle className="text-base font-bold text-slate-900">
              Resumo por Casa de Aposta
            </CardTitle>
            <CardDescription className="text-slate-500">
              Performance detalhada por bookmaker
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {byBookmaker.length === 0 ? (
              <p className="text-sm text-slate-500">Sem dados no período.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byBookmaker}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      backgroundColor: "#ffffff",
                      color: "#0f172a",
                    }}
                    formatter={(value: number) => formatCurrency(value, currency)}
                  />
                  <Bar dataKey="lucro" radius={[4, 4, 0, 0]}>
                    {byBookmaker.map((row) => (
                      <Cell key={row.name} fill={row.lucro >= 0 ? "#10b981" : "#ef4444"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
