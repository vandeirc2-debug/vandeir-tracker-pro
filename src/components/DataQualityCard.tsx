import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, History, Merge } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { duplicateGroups } from "@/lib/normalize";
import type { LookupTable } from "@/lib/queries";
import { useBets, useLookup, useMergeAudit, useMergeLookup } from "@/lib/queries";

const ENTITIES: { table: LookupTable; label: string; field: "sport_id" | "bookmaker_id" | "tipster_id" }[] = [
  { table: "sports", label: "Esportes", field: "sport_id" },
  { table: "bookmakers", label: "Casas", field: "bookmaker_id" },
  { table: "tipsters", label: "Tipsters", field: "tipster_id" },
];

function EntityDuplicates({
  table,
  label,
  field,
}: {
  table: LookupTable;
  label: string;
  field: "sport_id" | "bookmaker_id" | "tipster_id";
}) {
  const { data: rows = [] } = useLookup(table);
  const { data: bets = [] } = useBets();
  const merge = useMergeLookup();
  const [busy, setBusy] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const bet of bets) {
      const id = bet[field];
      if (id) map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [bets, field]);

  const groups = useMemo(
    () => duplicateGroups(rows, (row) => counts.get(row.id) ?? 0),
    [rows, counts],
  );

  const handleMerge = async (sourceId: string, targetId: string) => {
    setBusy(sourceId);
    try {
      const moved = await merge.mutateAsync({ entity: table, sourceId, targetId });
      toast.success(`Cadastros mesclados. ${moved} aposta(s) atualizada(s).`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível mesclar.");
    } finally {
      setBusy(null);
    }
  };

  if (groups.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
        <CheckCircle2 className="h-4 w-4" aria-hidden />
        Nenhuma duplicidade detectada em {label.toLowerCase()}.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <div key={group.key} className="rounded-lg border border-amber-200 bg-amber-50/60 p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-600" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">
                Sugestão: manter “{group.target.name}”
                <Badge variant="secondary" className="ml-2">
                  {counts.get(group.target.id) ?? 0} apostas
                </Badge>
              </p>
              <ul className="mt-2 space-y-2">
                {group.sources.map((source) => (
                  <li
                    key={source.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white/80 px-3 py-2"
                  >
                    <span className="text-sm text-slate-700">
                      “{source.name}” · {counts.get(source.id) ?? 0} apostas
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy === source.id}
                      onClick={() => handleMerge(source.id, group.target.id)}
                    >
                      <Merge className="mr-1 h-3.5 w-3.5" aria-hidden />
                      {busy === source.id ? "Mesclando…" : `Mesclar em ${group.target.name}`}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function MergeHistory() {
  const { data: audit = [] } = useMergeAudit();
  if (audit.length === 0) {
    return <p className="text-sm text-slate-500">Nenhuma mesclagem registrada ainda.</p>;
  }
  return (
    <ul className="space-y-2">
      {audit.map((row) => (
        <li key={row.id} className="rounded-md border border-slate-200 px-3 py-2 text-sm">
          <span className="font-medium text-slate-900">{row.source_name}</span>
          <span className="text-slate-500"> → </span>
          <span className="font-medium text-slate-900">{row.target_name}</span>
          <span className="text-slate-500">
            {" "}
            · {row.entity} · {row.bets_moved} aposta(s) ·{" "}
            {new Date(row.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function DataQualityCard() {
  return (
    <Card className="kt-card rounded-xl border border-slate-200 bg-white shadow-sm">
      <CardHeader className="border-b border-slate-100 pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
          <History className="h-4 w-4 text-blue-600" aria-hidden />
          Qualidade dos dados
        </CardTitle>
        <CardDescription className="text-slate-500">
          Detecta cadastros equivalentes (acentos, plural, maiúsculas) e permite unificar sem perder
          apostas.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4">
        <Tabs defaultValue="sports">
          <TabsList className="mb-4">
            {ENTITIES.map((entity) => (
              <TabsTrigger key={entity.table} value={entity.table}>
                {entity.label}
              </TabsTrigger>
            ))}
            <TabsTrigger value="history">Histórico</TabsTrigger>
          </TabsList>
          {ENTITIES.map((entity) => (
            <TabsContent key={entity.table} value={entity.table}>
              <EntityDuplicates {...entity} />
            </TabsContent>
          ))}
          <TabsContent value="history">
            <MergeHistory />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
