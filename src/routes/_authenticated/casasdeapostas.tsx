import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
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

export const Route = createFileRoute("/_authenticated/casasdeapostas")({
  head: () => ({
    meta: [
      { title: "Casas de Apostas — Vandeir Tracker Pro" },
      {
        name: "description",
        content: "Acompanhe e gerencie as casas de apostas onde você opera.",
      },
    ],
  }),
  component: CasasDeApostasPage,
});

function CasasDeApostasPage() {
  const { data: bookmakers = [] } = useLookup("bookmakers");
  const { data: bets = [] } = useBets();
  const { data: profile } = useProfile();
  const save = useSaveLookup("bookmakers");
  const remove = useDeleteLookup("bookmakers");
  const currency = profile?.currency ?? "BRL";
  const [name, setName] = useState("");

  const rows = useMemo(() => {
    const list = bookmakers.map((bookmaker) => ({
      id: bookmaker.id,
      name: bookmaker.name,
      stats: computeStats(bets.filter((bet) => bet.bookmaker_id === bookmaker.id)),
    }));
    return list.sort((a, b) => b.stats.profit - a.stats.profit);
  }, [bookmakers, bets]);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      await save.mutateAsync({ name: name.trim() });
      setName("");
      toast.success("Casa de apostas adicionada.");
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Casas de Apostas</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie e acompanhe o desempenho em cada casa de apostas.
        </p>
      </div>

      <Card className="shadow-panel">
        <CardHeader>
          <CardTitle className="text-base">Adicionar casa de apostas</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="flex flex-wrap items-end gap-3" onSubmit={add}>
            <div className="min-w-56 flex-1 space-y-2">
              <Label htmlFor="bookmaker">Nome</Label>
              <Input
                id="bookmaker"
                placeholder="Ex.: Bet365, Betano, Stake"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <Button type="submit" className="bg-gradient-primary font-semibold">
              <Plus className="mr-2 h-4 w-4" /> Adicionar
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="shadow-panel">
        <CardContent className="overflow-x-auto pt-5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Casa de Apostas</TableHead>
                <TableHead className="text-right">Apostas</TableHead>
                <TableHead className="text-right">Green/Red</TableHead>
                <TableHead className="text-right">Acerto</TableHead>
                <TableHead className="text-right">Volume</TableHead>
                <TableHead className="text-right">Lucro</TableHead>
                <TableHead className="text-right">ROI</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-sm text-muted-foreground">
                    Nenhuma casa de apostas cadastrada ainda.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="text-right">{row.stats.total}</TableCell>
                  <TableCell className="text-right">
                    {row.stats.greens}/{row.stats.reds}
                  </TableCell>
                  <TableCell className="text-right">{formatPercent(row.stats.hitRate)}</TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(row.stats.staked, currency)}
                  </TableCell>
                  <TableCell
                    className={`text-right font-semibold ${
                      row.stats.profit >= 0 ? "text-success" : "text-destructive"
                    }`}
                  >
                    {formatCurrency(row.stats.profit, currency)}
                  </TableCell>
                  <TableCell
                    className={`text-right ${
                      row.stats.roi >= 0 ? "text-success" : "text-destructive"
                    }`}
                  >
                    {formatPercent(row.stats.roi)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={async () => {
                        await remove.mutateAsync(row.id);
                        toast.success("Casa de apostas removida.");
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
