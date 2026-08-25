import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2, TrendingUp, TrendingDown, Target, Activity, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { computeStats, formatCurrency, formatPercent } from "@/lib/bets";
import { useBets, useDeleteLookup, useLookup, useProfile, useSaveLookup } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/tipsters")({
  head: () => ({
    meta: [
      { title: "Tipsters — Vandeir Tracker Pro" },
      {
        name: "description",
        content: "Compare o desempenho dos seus tipsters: lucro, ROI, acerto e volume apostado.",
      },
    ],
  }),
  component: TipstersPage,
});

function TipstersPage() {
  const { data: tipsters = [] } = useLookup("tipsters");
  const { data: bets = [] } = useBets();
  const { data: profile } = useProfile();
  const save = useSaveLookup("tipsters");
  const remove = useDeleteLookup("tipsters");
  const currency = profile?.currency ?? "BRL";
  const [name, setName] = useState("");

  const rows = useMemo(() => {
    const list = tipsters.map((tipster) => ({
      id: tipster.id,
      name: tipster.name,
      stats: computeStats(bets.filter((bet) => bet.tipster_id === tipster.id)),
    }));
    const own = bets.filter((bet) => !bet.tipster_id);
    if (own.length) {
      list.push({ id: "own", name: "Apostas próprias", stats: computeStats(own) });
    }
    return list.sort((a, b) => (b.stats?.profit ?? 0) - (a.stats?.profit ?? 0));
  }, [tipsters, bets]);

  const bestTipster = useMemo(() => {
    if (rows.length === 0) return null;
    const first = rows[0];
    return first && first.stats && first.stats.profit > 0 ? first : null;
  }, [rows]);

  const worstTipster = useMemo(() => {
    if (rows.length === 0) return null;
    const last = rows[rows.length - 1];
    return last && last.stats && last.stats.profit < 0 ? last : null;
  }, [rows]);

  const mostActive = useMemo(() => {
    if (rows.length === 0) return null;
    const sorted = [...rows].sort((a, b) => (b.stats?.total ?? 0) - (a.stats?.total ?? 0));
    const first = sorted[0];
    return first && first.stats && first.stats.total > 0 ? first : null;
  }, [rows]);

  const mostAccurate = useMemo(() => {
    if (rows.length === 0) return null;
    const valid = rows.filter((r) => r.stats && r.stats.total > 0);
    if (valid.length === 0) return null;
    const sorted = valid.sort((a, b) => (b.stats?.hitRate ?? 0) - (a.stats?.hitRate ?? 0));
    return sorted[0] || null;
  }, [rows]);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      await save.mutateAsync({ name: name.trim() });
      setName("");
      toast.success("Tipster adicionado com sucesso!");
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  const cards = [
    {
      label: "Maior Lucro",
      value: bestTipster ? formatCurrency(bestTipster.stats.profit, currency) : "--",
      hint: bestTipster ? bestTipster.name : "Sem lucros registrados",
      icon: TrendingUp,
      accent: "border-l-emerald-500",
      iconTone: "bg-emerald-50 text-emerald-500",
      valueColor: "text-emerald-600",
    },
    {
      label: "Maior Prejuízo",
      value: worstTipster ? formatCurrency(worstTipster.stats.profit, currency) : "--",
      hint: worstTipster ? worstTipster.name : "Sem prejuízos registrados",
      icon: TrendingDown,
      accent: "border-l-red-500",
      iconTone: "bg-red-50 text-red-500",
      valueColor: "text-red-600",
    },
    {
      label: "Melhor Acerto",
      value: mostAccurate ? formatPercent(mostAccurate.stats.hitRate) : "--",
      hint: mostAccurate
        ? `${mostAccurate.name} (${mostAccurate.stats.greens} Greens)`
        : "Aguardando resoluções",
      icon: Target,
      accent: "border-l-blue-500",
      iconTone: "bg-blue-50 text-blue-500",
      valueColor: "text-slate-900",
    },
    {
      label: "Mais Ativo",
      value: mostActive ? `${mostActive.stats.total} apostas` : "--",
      hint: mostActive ? mostActive.name : "Nenhuma aposta feita",
      icon: Activity,
      accent: "border-l-purple-500",
      iconTone: "bg-purple-50 text-purple-500",
      valueColor: "text-slate-900",
    },
  ];

  return (
    <div className="kt-page space-y-6 p-4 sm:p-8 min-h-[calc(100vh-4rem)] rounded-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Ranking de Tipsters</h1>
          <p className="mt-1 text-sm text-slate-500">
            Descubra quem traz mais lucros e quem está sugando sua banca.
          </p>
        </div>
        <Users className="h-6 w-6 shrink-0 text-slate-400" />
      </div>

      {/* Cards de Destaque / Pódio */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card
            key={card.label}
            className={`bg-white border border-slate-200 shadow-sm rounded-xl border-l-[4px] ${card.accent}`}
          >
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">{card.label}</span>
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${card.iconTone}`}
                >
                  <card.icon className="h-4 w-4" />
                </span>
              </div>
              <p className={`mt-4 text-2xl lg:text-3xl font-bold ${card.valueColor}`}>
                {card.value}
              </p>
              <div className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                {card.hint}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="bg-white border border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="text-base font-bold text-slate-900">
            Gerenciamento e Desempenho Geral
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          <form className="flex flex-wrap items-end gap-3 mb-6" onSubmit={add}>
            <div className="min-w-56 flex-1 space-y-1.5">
              <Label htmlFor="tipster" className="text-xs font-medium text-slate-700">
                Adicionar novo Tipster
              </Label>
              <Input
                id="tipster"
                placeholder="Ex.: Tips do João"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus-visible:ring-slate-400"
              />
            </div>
            <Button
              type="submit"
              className="bg-slate-900 hover:bg-slate-800 text-white font-medium shadow-sm"
            >
              <Plus className="mr-2 h-4 w-4" /> Adicionar
            </Button>
          </form>

          <div className="overflow-x-auto pb-2">
            <Table>
              <TableHeader>
                <TableRow className="border-slate-200 hover:bg-transparent">
                  <TableHead className="text-slate-500 font-medium">Tipster</TableHead>
                  <TableHead className="text-right text-slate-500 font-medium">Apostas</TableHead>
                  <TableHead className="text-right text-slate-500 font-medium">Green/Red</TableHead>
                  <TableHead className="text-right text-slate-500 font-medium">Acerto</TableHead>
                  <TableHead className="text-right text-slate-500 font-medium">Volume</TableHead>
                  <TableHead className="text-right text-slate-500 font-medium">Lucro</TableHead>
                  <TableHead className="text-right text-slate-500 font-medium">ROI</TableHead>
                  <TableHead className="text-center text-slate-500 font-medium">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-sm text-slate-500 py-6">
                      Nenhum tipster cadastrado ainda.
                    </TableCell>
                  </TableRow>
                )}
                {rows.map((row) => (
                  <TableRow key={row.id} className="border-slate-100 hover:bg-slate-50/50">
                    <TableCell className="font-medium text-slate-900">{row.name}</TableCell>
                    <TableCell className="text-right text-slate-700">{row.stats.total}</TableCell>
                    <TableCell className="text-right text-slate-700">
                      {row.stats.greens}/{row.stats.reds}
                    </TableCell>
                    <TableCell className="text-right text-slate-700">
                      {formatPercent(row.stats.hitRate)}
                    </TableCell>
                    <TableCell className="text-right text-slate-700">
                      {formatCurrency(row.stats.staked, currency)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${
                        row.stats.profit >= 0 ? "text-emerald-500" : "text-red-500"
                      }`}
                    >
                      {formatCurrency(row.stats.profit, currency)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${
                        row.stats.roi >= 0 ? "text-emerald-500" : "text-red-500"
                      }`}
                    >
                      {formatPercent(row.stats.roi)}
                    </TableCell>
                    <TableCell className="text-center">
                      {row.id !== "own" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-slate-400 hover:text-red-500 hover:bg-red-50"
                          onClick={async () => {
                            await remove.mutateAsync(row.id);
                            toast.success("Tipster removido.");
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}