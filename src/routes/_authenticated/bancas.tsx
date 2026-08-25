import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { WalletCards } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { computeStats, formatCurrency, formatPercent } from "@/lib/bets";
import { useBets, useLookup, useProfile } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/bancas")({
  head: () => ({
    meta: [
      { title: "Bancas — Vandeir Tracker Pro" },
      {
        name: "description",
        content: "Compare o desempenho de cada banca: volume apostado, lucro e ROI.",
      },
    ],
  }),
  component: BancasPage,
});

function BancasPage() {
  const { data: bets = [] } = useBets();
  const { data: bankrolls = [] } = useLookup("bankrolls");
  const { data: profile } = useProfile();
  const currency = profile?.currency ?? "BRL";

  const rows = useMemo(() => {
    const groups: { id: string | null; name: string }[] = [
      ...bankrolls.map((b) => ({ id: b.id as string | null, name: b.name })),
      { id: null, name: "Banca padrão" },
    ];
    return groups.map((group) => {
      const subset = bets.filter((b) => b.bankroll_id === group.id);
      return { ...group, stats: computeStats(subset) };
    });
  }, [bets, bankrolls]);

  return (
    <div className="space-y-6 p-4 sm:p-8 bg-slate-50 min-h-[calc(100vh-4rem)] rounded-xl">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Bancas</h1>
          <p className="mt-1 text-sm text-slate-500">
            Desempenho separado por banca ou conta de operação.
          </p>
        </div>
        <WalletCards className="h-6 w-6 shrink-0 text-slate-400" />
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((row) => (
          <Card key={row.id ?? "default"} className="bg-white border border-slate-200 shadow-sm rounded-xl">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-base font-bold text-slate-900 truncate">{row.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-4 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Apostas</span>
                <span className="font-bold text-slate-900">{row.stats.total}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Investido</span>
                <span className="font-bold text-slate-900">
                  {formatCurrency(row.stats.staked, currency)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Lucro</span>
                <span
                  className={`font-bold ${row.stats.profit >= 0 ? "text-emerald-500" : "text-red-500"}`}
                >
                  {formatCurrency(row.stats.profit, currency)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">ROI</span>
                <span
                  className={`font-bold ${row.stats.roi >= 0 ? "text-emerald-500" : "text-red-500"}`}
                >
                  {formatPercent(row.stats.roi)}
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
