import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Download, FileText, Percent, Target, TrendingUp, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { STATUS_LABEL, computeStats, formatCurrency, formatPercent, type Bet } from "@/lib/bets";
import { useBets, useLookup, useProfile } from "@/lib/queries";
import { PERIOD_OPTIONS, filterByPeriod, type PeriodKey } from "@/lib/period";
import {
  ODD_RANGES,
  byWeekday,
  drawdown,
  groupBy,
  rangeGroups,
  stakeRanges,
  streaks,
  type Group,
} from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios — Vandeir Tracker Pro" },
      {
        name: "description",
        content: "Relatórios de desempenho, lucro, ROI e resultados por origem.",
      },
    ],
  }),
  component: ReportsPage,
});

const PERIODS = PERIOD_OPTIONS;

const STATUS_ORDER = [
  "green",
  "meio_green",
  "red",
  "meio_red",
  "pendente",
  "anulada",
  "cashout",
] as const;

function ReportTable({
  title,
  subtitle,
  rows,
  currency,
}: {
  title: string;
  subtitle: string;
  rows: Array<{ name: string; bets: Bet[] }>;
  currency: string;
}) {
  return (
    <Card className="kt-card border bg-white dark:bg-[#03271c]">
      <CardHeader className="border-b border-slate-100 pb-4">
        <CardTitle className="text-base font-bold text-slate-900">{title}</CardTitle>
        <CardDescription className="text-slate-500">{subtitle}</CardDescription>
      </CardHeader>
      <CardContent className="max-h-[420px] overflow-auto pt-4">
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Sem dados para o período selecionado.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-slate-200 hover:bg-transparent">
                <TableHead>Nome</TableHead>
                <TableHead className="text-right">Apostas</TableHead>
                <TableHead className="text-right">Investido</TableHead>
                <TableHead className="text-right">Resultado</TableHead>
                <TableHead className="text-right">ROI</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const stats = computeStats(row.bets);
                return (
                  <TableRow key={row.name} className="border-slate-100">
                    <TableCell className="font-medium text-slate-900">{row.name}</TableCell>
                    <TableCell className="text-right text-slate-600">{stats.total}</TableCell>
                    <TableCell className="text-right text-slate-700">
                      {formatCurrency(stats.staked, currency)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${stats.profit < 0 ? "text-red-500" : "text-emerald-600"}`}
                    >
                      {formatCurrency(stats.profit, currency)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${stats.roi < 0 ? "text-red-500" : "text-emerald-600"}`}
                    >
                      {formatPercent(stats.roi)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function GroupTable({
  title,
  subtitle,
  groups,
  currency,
}: {
  title: string;
  subtitle: string;
  groups: Group[];
  currency: string;
}) {
  return (
    <Card className="kt-card border bg-white dark:bg-[#03271c]">
      <CardHeader className="border-b border-slate-100 pb-4">
        <CardTitle className="text-base font-bold text-slate-900">{title}</CardTitle>
        <CardDescription className="text-slate-500">{subtitle}</CardDescription>
      </CardHeader>
      <CardContent className="max-h-[420px] overflow-auto pt-4">
        {groups.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Sem dados para o período selecionado.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-slate-200 hover:bg-transparent">
                <TableHead>Categoria</TableHead>
                <TableHead className="text-right">Apostas</TableHead>
                <TableHead className="text-right">Investido</TableHead>
                <TableHead className="text-right">Resultado</TableHead>
                <TableHead className="text-right">ROI</TableHead>
                <TableHead className="text-right">Acerto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.map((group) => (
                <TableRow key={group.key} className="border-slate-100">
                  <TableCell className="font-medium text-slate-900">
                    {group.label}
                    {group.smallSample && (
                      <span
                        className="ml-2 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                        title="Amostra pequena: menos de 30 apostas"
                      >
                        amostra pequena
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-slate-600">{group.bets}</TableCell>
                  <TableCell className="text-right text-slate-700">
                    {formatCurrency(group.stats.staked, currency)}
                  </TableCell>
                  <TableCell
                    className={`text-right font-semibold ${group.stats.profit < 0 ? "text-red-500" : "text-emerald-600"}`}
                  >
                    {formatCurrency(group.stats.profit, currency)}
                  </TableCell>
                  <TableCell
                    className={`text-right font-semibold ${group.stats.roi < 0 ? "text-red-500" : "text-emerald-600"}`}
                  >
                    {formatPercent(group.stats.roi)}
                  </TableCell>
                  <TableCell className="text-right text-slate-700">
                    {group.unreliable ? "—" : formatPercent(group.stats.hitRate)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function ReportsPage() {
  const { data: bets = [] } = useBets();
  const { data: tipsters = [] } = useLookup("tipsters");
  const { data: bookmakers = [] } = useLookup("bookmakers");
  const { data: sports = [] } = useLookup("sports");
  const { data: profile } = useProfile();
  const [period, setPeriod] = useState<PeriodKey>("30");
  const currency = profile?.currency ?? "BRL";

  const filteredBets = useMemo(() => filterByPeriod(bets, period), [bets, period]);
  const stats = useMemo(() => computeStats(filteredBets), [filteredBets]);

  const rowsFor = (
    key: "tipster_id" | "bookmaker_id" | "sport_id",
    options: { id: string; name: string }[],
    fallback: string,
  ) => {
    const groups = new Map<string, Bet[]>();
    for (const bet of filteredBets) {
      const name = options.find((option) => option.id === bet[key])?.name ?? fallback;
      groups.set(name, [...(groups.get(name) ?? []), bet]);
    }
    return Array.from(groups, ([name, groupBets]) => ({ name, bets: groupBets })).sort(
      (a, b) => computeStats(b.bets).profit - computeStats(a.bets).profit,
    );
  };

  const byTipster = useMemo(
    () => rowsFor("tipster_id", tipsters, "Apostas próprias"),
    [filteredBets, tipsters],
  );
  const byBookmaker = useMemo(
    () => rowsFor("bookmaker_id", bookmakers, "Casa não informada"),
    [filteredBets, bookmakers],
  );
  const bySport = useMemo(
    () => rowsFor("sport_id", sports, "Não informado"),
    [filteredBets, sports],
  );
  const byStatus = useMemo(
    () =>
      STATUS_ORDER.map((status) => ({
        status,
        bets: filteredBets.filter((bet) => bet.status === status),
      })).filter((row) => row.bets.length),
    [filteredBets],
  );

  const chartData = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const bet of filteredBets)
      grouped.set(bet.bet_date, (grouped.get(bet.bet_date) ?? 0) + bet.profit);
    return Array.from(grouped.entries())
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([date, value]) => ({
        date: date.slice(8, 10) + "/" + date.slice(5, 7),
        resultado: Number(value.toFixed(2)),
      }));
  }, [filteredBets]);

  const byMarket = useMemo(
    () => groupBy(filteredBets, (bet) => bet.market ?? "Não informado"),
    [filteredBets],
  );
  const byCompetition = useMemo(
    () => groupBy(filteredBets, (bet) => bet.competition ?? "Não informada"),
    [filteredBets],
  );
  const byDay = useMemo(() => byWeekday(filteredBets), [filteredBets]);
  const byStake = useMemo(
    () => rangeGroups(filteredBets, stakeRanges(filteredBets), (bet) => bet.stake),
    [filteredBets],
  );
  const byOdd = useMemo(
    () => rangeGroups(filteredBets, ODD_RANGES, (bet) => bet.odd),
    [filteredBets],
  );
  const streak = useMemo(() => streaks(filteredBets), [filteredBets]);
  const dd = useMemo(() => drawdown(filteredBets), [filteredBets]);

  function exportReport() {
    const header = [
      "Data",
      "Entrada",
      "Casa",
      "Tipster",
      "Esporte",
      "Odd",
      "Valor apostado",
      "Status",
      "Resultado",
    ];
    const rows = filteredBets.map((bet) => [
      bet.bet_date,
      bet.entry,
      bookmakers.find((row) => row.id === bet.bookmaker_id)?.name ?? "",
      tipsters.find((row) => row.id === bet.tipster_id)?.name ?? "",
      sports.find((row) => row.id === bet.sport_id)?.name ?? "",
      bet.odd.toFixed(2),
      bet.stake.toFixed(2),
      STATUS_LABEL[bet.status],
      bet.profit.toFixed(2),
    ]);
    const content = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";"))
      .join("\n");
    const url = URL.createObjectURL(
      new Blob(["\ufeff" + content], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "relatorio-bet-planner-pro.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const highlights = [
    {
      label: "Apostas registradas",
      value: String(stats.total),
      note: `${stats.resolved} finalizadas`,
      icon: Target,
      color: "text-slate-900",
    },
    {
      label: "Valor investido",
      value: formatCurrency(stats.staked, currency),
      note: "em apostas concluídas",
      icon: Wallet,
      color: "text-slate-900",
    },
    {
      label: "Resultado líquido",
      value: formatCurrency(stats.profit, currency),
      note: stats.profit >= 0 ? "lucro no período" : "prejuízo no período",
      icon: TrendingUp,
      color: stats.profit >= 0 ? "text-emerald-600" : "text-red-500",
    },
    {
      label: "ROI",
      value: formatPercent(stats.roi),
      note: `acerto de ${formatPercent(stats.hitRate)}`,
      icon: Percent,
      color: stats.roi >= 0 ? "text-emerald-600" : "text-red-500",
    },
  ];

  return (
    <div className="kt-page min-h-[calc(100vh-4rem)] space-y-6 rounded-xl p-4 sm:p-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="kt-eyebrow">Visão consolidada</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Relatórios</h1>
          <p className="mt-1 text-sm text-slate-500">
            Resultados completos da operação, sempre em valores reais.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={period} onValueChange={(value) => setPeriod(value as PeriodKey)}>
            <SelectTrigger
              className="h-10 w-full min-w-[190px] rounded-lg border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition-all hover:border-emerald-300 hover:bg-emerald-50/40 focus:ring-2 focus:ring-emerald-500/20 dark:border-emerald-800 dark:bg-[#03271c] dark:text-slate-100 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/60 sm:w-[190px]"
              aria-label="Selecionar período do relatório"
            >
              <SelectValue placeholder="Selecionar período" />
            </SelectTrigger>
            <SelectContent
              position="popper"
              sideOffset={6}
              className="z-[100] w-[190px] overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10 dark:border-emerald-800 dark:bg-[#03271c] dark:shadow-black/30"
            >
              {PERIODS.map((option) => (
                <SelectItem
                  key={option.value}
                  value={option.value}
                  className="cursor-pointer rounded-md px-3 py-2.5 text-sm font-medium text-slate-700 outline-none transition-colors focus:bg-emerald-50 focus:text-emerald-800 data-[state=checked]:bg-emerald-50 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-800 dark:text-slate-100 dark:focus:bg-emerald-950 dark:focus:text-emerald-200 dark:data-[state=checked]:bg-emerald-950 dark:data-[state=checked]:text-emerald-200"
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button className="kt-primary font-bold" onClick={exportReport}>
            <Download /> Exportar CSV
          </Button>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {highlights.map((item) => (
          <Card key={item.label} className="kt-card border bg-white dark:bg-[#03271c]">
            <CardContent className="pt-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700">{item.label}</span>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <item.icon className="h-4 w-4" />
                </span>
              </div>
              <p className={`mt-4 text-2xl font-bold ${item.color}`}>{item.value}</p>
              <p className="mt-1 text-xs text-slate-500">{item.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.45fr_0.8fr]">
        <Card className="kt-card border bg-white dark:bg-[#03271c]">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <BarChart3 className="h-5 w-5 text-emerald-600" /> Resultado por dia
            </CardTitle>
            <CardDescription className="text-slate-500">
              Lucro ou prejuízo consolidado por data.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-80 pt-5">
            {chartData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid stroke="#d9eadf" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#6b8b79"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis stroke="#6b8b79" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #b9d6c3",
                      background: "#fff",
                      color: "#063521",
                    }}
                    formatter={(value: number) => formatCurrency(value, currency)}
                  />
                  <Bar dataKey="resultado" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.date}
                        fill={entry.resultado < 0 ? "#ef4444" : "#0bcf77"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="py-20 text-center text-sm text-slate-500">
                Registre apostas para gerar seu relatório.
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="kt-gradient-panel border">
          <CardContent className="flex h-full min-h-80 flex-col justify-between pt-6">
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/25">
                <FileText className="h-5 w-5" />
              </div>
              <p className="mt-5 text-sm font-bold uppercase tracking-[0.12em]">
                Resumo do período
              </p>
              <p className="mt-2 text-2xl font-bold leading-tight">
                Sua operação foi analisada em valores reais.
              </p>
            </div>
            <div className="space-y-3 rounded-xl border border-emerald-950/15 bg-white/20 p-4 text-sm">
              <div className="flex justify-between gap-4">
                <span>Odd média</span>
                <strong>{stats.avgOdd.toFixed(2)}</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span>Stake média</span>
                <strong>{formatCurrency(stats.avgStake, currency)}</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span>Taxa de acerto</span>
                <strong>{formatPercent(stats.hitRate)}</strong>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ReportTable
          title="Desempenho por tipster"
          subtitle="Compare a rentabilidade de cada origem de entrada."
          rows={byTipster}
          currency={currency}
        />
        <ReportTable
          title="Desempenho por casa"
          subtitle="Veja quais plataformas deram melhor resultado."
          rows={byBookmaker}
          currency={currency}
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ReportTable
          title="Desempenho por esporte"
          subtitle="Resultado e ROI por modalidade."
          rows={bySport}
          currency={currency}
        />
        <Card className="kt-card border bg-white dark:bg-[#03271c]">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-base font-bold text-slate-900">
              Resultados por status
            </CardTitle>
            <CardDescription className="text-slate-500">
              Distribuição da sua base de apostas.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {byStatus.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Sem dados para o período selecionado.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 hover:bg-transparent">
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Apostas</TableHead>
                    <TableHead className="text-right">Resultado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byStatus.map((row) => {
                    const statusStats = computeStats(row.bets);
                    return (
                      <TableRow key={row.status} className="border-slate-100">
                        <TableCell className="font-medium text-slate-900">
                          {STATUS_LABEL[row.status]}
                        </TableCell>
                        <TableCell className="text-right text-slate-600">
                          {row.bets.length}
                        </TableCell>
                        <TableCell
                          className={`text-right font-semibold ${statusStats.profit < 0 ? "text-red-500" : "text-emerald-600"}`}
                        >
                          {formatCurrency(statusStats.profit, currency)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <GroupTable
          title="Desempenho por mercado"
          subtitle="Quais mercados realmente entregam retorno."
          groups={byMarket}
          currency={currency}
        />
        <GroupTable
          title="Desempenho por competição"
          subtitle="Campeonatos com melhor e pior resultado."
          groups={byCompetition}
          currency={currency}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <GroupTable
          title="Por dia da semana"
          subtitle="Rotina de apostas ao longo da semana."
          groups={byDay}
          currency={currency}
        />
        <GroupTable
          title="Por faixa de stake"
          subtitle="Impacto do valor apostado."
          groups={byStake}
          currency={currency}
        />
        <GroupTable
          title="Por faixa de odd"
          subtitle="Retorno conforme o risco assumido."
          groups={byOdd}
          currency={currency}
        />
      </div>

      <Card className="kt-card border bg-white dark:bg-[#03271c]">
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="text-base font-bold text-slate-900">
            Drawdown e sequências
          </CardTitle>
          <CardDescription className="text-slate-500">
            Maior queda da banca, tempo de recuperação e sequências de resultados.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Drawdown máximo
            </p>
            <p className="mt-1 text-xl font-bold text-red-500">
              {formatCurrency(-dd.maxDrawdown, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Recuperação
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {dd.recoveryDays === null
                ? dd.maxDrawdown > 0
                  ? "Em andamento"
                  : "—"
                : `${dd.recoveryDays} dia(s)`}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Maior sequência de greens
            </p>
            <p className="mt-1 text-xl font-bold text-emerald-600">{streak.maxGreen}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Maior sequência de reds
            </p>
            <p className="mt-1 text-xl font-bold text-red-500">{streak.maxRed}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
