import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { computeStats, formatCurrency, formatPercent } from "@/lib/bets";
import { useBets, useLookup, useProfile } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/analise")({
  head: () => ({
    meta: [
      { title: "Análise Gráfica — Vandeir Tracker Pro" },
      {
        name: "description",
        content: "ROI mensal, distribuição de odds e taxa de acerto por esporte das suas apostas.",
      },
    ],
  }),
  component: AnalisePage,
});

const tooltipStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  color: "#0f172a",
  boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
};

const ODD_BUCKETS = [
  [1, 1.5],
  [1.5, 2],
  [2, 2.5],
  [2.5, 3],
  [3, 4],
  [4, 5],
  [5, 6],
  [6, Infinity],
] as const;

function AnalisePage() {
  const { data: bets = [] } = useBets();
  const { data: sports = [] } = useLookup("sports");
  const { data: profile } = useProfile();
  const currency = profile?.currency ?? "BRL";
  const stats = useMemo(() => computeStats(bets), [bets]);

  const monthly = useMemo(() => {
    const map = new Map<string, { staked: number; profit: number }>();
    for (const bet of bets) {
      if (!bet.bet_date) continue;
      const key = bet.bet_date.slice(0, 7);
      const row = map.get(key) ?? { staked: 0, profit: 0 };
      row.staked += bet.stake;
      row.profit += bet.profit;
      map.set(key, row);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, row]) => ({
        label: `${key.slice(5)}/${key.slice(2, 4)}`,
        roi: Number((row.staked > 0 ? (row.profit / row.staked) * 100 : 0).toFixed(2)),
      }));
  }, [bets]);

  const oddDistribution = useMemo(
    () =>
      ODD_BUCKETS.map(([min, max]) => {
        const subset = bets.filter((b) => b.odd >= min && b.odd < max);
        const s = computeStats(subset);
        return {
          label: max === Infinity ? "6.0+" : `${min.toFixed(1)}-${max.toFixed(1)}`,
          quantidade: subset.length,
          acerto: Number(s.hitRate.toFixed(1)),
        };
      }),
    [bets],
  );

  const bySport = useMemo(() => {
    const map = new Map<string, typeof bets>();
    for (const bet of bets) {
      const name = sports.find((s) => s.id === bet.sport_id)?.name ?? "Outros";
      map.set(name, [...(map.get(name) ?? []), bet]);
    }
    return Array.from(map.entries()).map(([name, subset]) => {
      const s = computeStats(subset);
      return { name, acerto: Number(s.hitRate.toFixed(1)), volume: subset.length };
    });
  }, [bets, sports]);

  const kpis = [
    { label: "Apostas", value: String(stats.total) },
    { label: "Investimento", value: formatCurrency(stats.staked, currency) },
    { label: "Lucro", value: formatCurrency(stats.profit, currency), tone: stats.profit >= 0 },
    { label: "ROI", value: formatPercent(stats.roi), tone: stats.roi >= 0 },
  ];

  return (
    <div className="kt-page space-y-6 p-4 sm:p-8 min-h-[calc(100vh-4rem)] rounded-xl">
      <header className="mb-2">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Análise Gráfica</h1>
        <p className="mt-1 text-sm text-slate-500">
          Leituras avançadas de desempenho da sua operação.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card
            key={kpi.label}
            className="kt-card bg-white border border-slate-200 shadow-sm rounded-xl"
          >
            <CardContent className="pt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {kpi.label}
              </p>
              <p
                className={`mt-2 text-2xl font-bold ${
                  kpi.tone === undefined
                    ? "text-slate-900"
                    : kpi.tone
                      ? "text-emerald-500"
                      : "text-red-500"
                }`}
              >
                {kpi.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="kt-card bg-white border border-slate-200 shadow-sm rounded-xl">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-base font-bold text-slate-900">
              Evolução do ROI mensal
            </CardTitle>
            <CardDescription className="text-slate-500">
              Retorno sobre investimento mês a mês
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72 pt-4">
            {monthly.length === 0 ? (
              <p className="text-sm text-slate-500 py-10 text-center">Sem dados suficientes.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthly}>
                  <CartesianGrid stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="label" stroke="#64748b" fontSize={12} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={12} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v}%`} />
                  <Line
                    type="monotone"
                    dataKey="roi"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "#3b82f6" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="kt-card bg-white border border-slate-200 shadow-sm rounded-xl">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-base font-bold text-slate-900">
              Distribuição de odds
            </CardTitle>
            <CardDescription className="text-slate-500">
              Quantidade e taxa de acerto por faixa
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={oddDistribution}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="quantidade" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card className="kt-card bg-white border border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-base font-bold text-slate-900">Win rate por esporte</CardTitle>
          <CardDescription className="text-slate-500">
            Taxa de acerto e volume por modalidade
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72 pt-4">
          {bySport.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">Sem dados suficientes.</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySport}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" stroke="#64748b" fontSize={12} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={12} domain={[0, 100]} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v}%`} />
                <Bar dataKey="acerto" radius={[6, 6, 0, 0]}>
                  {bySport.map((row) => (
                    <Cell key={row.name} fill={row.acerto >= 50 ? "#10b981" : "#ef4444"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
