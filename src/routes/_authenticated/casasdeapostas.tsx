import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Tags, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { supabase } from "@/integrations/supabase/client";
import { computeStats, formatCurrency, formatPercent } from "@/lib/bets";
import { useBets, useDeleteLookup, useLookup, useProfile, useSaveLookup } from "@/lib/queries";

type AliasRow = { id: string; bookmaker_id: string; alias: string; kind: "label" | "domain" };

function useAliases(bookmakerId: string | null) {
  return useQuery({
    queryKey: ["bookmaker_aliases", bookmakerId],
    enabled: Boolean(bookmakerId),
    queryFn: async (): Promise<AliasRow[]> => {
      const { data, error } = await supabase
        .from("bookmaker_aliases")
        .select("id, bookmaker_id, alias, kind")
        .eq("bookmaker_id", bookmakerId!)
        .order("alias");
      if (error) throw new Error(error.message);
      return (data ?? []) as AliasRow[];
    },
  });
}

/** Gerenciador de apelidos: nada é removido ou mesclado sem ação explícita. */
function AliasDialog({
  bookmaker,
  onClose,
}: {
  bookmaker: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: aliases = [] } = useAliases(bookmaker?.id ?? null);
  const [alias, setAlias] = useState("");
  const [kind, setKind] = useState<"label" | "domain">("label");

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["bookmaker_aliases", bookmaker?.id] });

  const add = useMutation({
    mutationFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId || !bookmaker) throw new Error("Sessão expirada.");
      const { error } = await supabase
        .from("bookmaker_aliases")
        .insert({ user_id: userId, bookmaker_id: bookmaker.id, alias: alias.trim(), kind });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setAlias("");
      await invalidate();
      toast.success("Apelido adicionado.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("bookmaker_aliases").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await invalidate();
      toast.success("Apelido removido.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog open={Boolean(bookmaker)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Apelidos de {bookmaker?.name}</DialogTitle>
          <DialogDescription>
            Nomes e domínios que aparecem nos sites e devem apontar para esta casa.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-40 flex-1 space-y-1">
              <Label htmlFor="alias">Apelido ou domínio</Label>
              <Input
                id="alias"
                placeholder="Ex.: ESPORTIVAVIP ou esportivabet.com"
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
              />
            </div>
            <div className="w-32 space-y-1">
              <Label>Tipo</Label>
              <Select value={kind} onValueChange={(value) => setKind(value as "label" | "domain")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-popover">
                  <SelectItem value="label">Nome</SelectItem>
                  <SelectItem value="domain">Domínio</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              className="kt-primary font-semibold"
              disabled={!alias.trim() || add.isPending}
              onClick={() => add.mutate()}
            >
              <Plus className="mr-1 h-4 w-4" /> Adicionar
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            {aliases.length === 0 && (
              <p className="text-sm text-muted-foreground">Nenhum apelido cadastrado.</p>
            )}
            {aliases.map((row) => (
              <span
                key={row.id}
                className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs"
              >
                {row.alias}
                <span className="text-muted-foreground">
                  {row.kind === "domain" ? "domínio" : "nome"}
                </span>
                <button
                  type="button"
                  aria-label={`Remover apelido ${row.alias}`}
                  className="text-destructive"
                  onClick={() => remove.mutate(row.id)}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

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
  const [aliasTarget, setAliasTarget] = useState<{ id: string; name: string } | null>(null);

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
                      aria-label={`Apelidos de ${row.name}`}
                      onClick={() => setAliasTarget({ id: row.id, name: row.name })}
                    >
                      <Tags className="h-4 w-4" />
                    </Button>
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

      <AliasDialog bookmaker={aliasTarget} onClose={() => setAliasTarget(null)} />
    </div>
  );
}
