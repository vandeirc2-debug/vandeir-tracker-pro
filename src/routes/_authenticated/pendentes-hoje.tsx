import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { BetDialog } from "@/components/BetDialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatCurrency, STATUS_LABEL, type Bet, type BetStatus } from "@/lib/bets";
import { multipleInfo } from "@/lib/multiples";
import { spToday } from "@/lib/period";

import { useBets, useLookup, useProfile, useSaveBet } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/pendentes-hoje")({
  head: () => ({
    meta: [
      { title: "Pendentes de hoje — Vandeir Tracker Pro" },
      {
        name: "description",
        content:
          "Atualize rapidamente o resultado das apostas pendentes de hoje no Vandeir Tracker Pro.",
      },
      { property: "og:title", content: "Pendentes de hoje — Vandeir Tracker Pro" },
      {
        property: "og:description",
        content: "Central de resultados das apostas pendentes do dia.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PendentesHojePage,
});

/** Mesma regra do trigger do banco e da página de apostas. */
function profitForStatus(stake: number, odd: number, status: BetStatus) {
  if (status === "green") return stake * (odd - 1);
  if (status === "meio_green") return (stake * (odd - 1)) / 2;
  if (status === "red") return -stake;
  if (status === "meio_red") return -stake / 2;
  return 0;
}

const RESULT_ACTIONS: { status: BetStatus; label: string; tone: string }[] = [
  { status: "green", label: "Green", tone: "text-emerald-700 border-emerald-200 bg-emerald-50" },
  {
    status: "meio_green",
    label: "Meio Green",
    tone: "text-emerald-700 border-emerald-200 bg-emerald-50",
  },
  { status: "red", label: "Red", tone: "text-red-700 border-red-200 bg-red-50" },
  { status: "meio_red", label: "Meio Red", tone: "text-red-700 border-red-200 bg-red-50" },
  { status: "anulada", label: "Void/Anulada", tone: "text-slate-700 border-slate-200 bg-slate-50" },
  { status: "cashout", label: "Cashout", tone: "text-blue-700 border-blue-200 bg-blue-50" },
];

// A ISO já vem no fuso de São Paulo (spToday). Formatamos em UTC para não
// deslocar o dia de novo — usar timeZone de SP aqui voltaria um dia.
const NAME_FMT = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});


function todayLabel(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const text = NAME_FMT.format(new Date(Date.UTC(y!, m! - 1, d!)));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function timeLabel(created: string) {
  return new Date(created).toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function PendentesHojePage() {
  const today = spToday();
  const { data: bets = [], isLoading, isError, error, refetch, isFetching } = useBets();
  const { data: profile } = useProfile();
  const { data: bookmakers = [] } = useLookup("bookmakers");
  const { data: sports = [] } = useLookup("sports");
  const { data: tipsters = [] } = useLookup("tipsters");
  const { data: bankrolls = [] } = useLookup("bankrolls");
  const saveBet = useSaveBet();
  const isMobile = useIsMobile();
  const currency = profile?.currency ?? "BRL";

  const [search, setSearch] = useState("");
  const [house, setHouse] = useState("all");
  const [sport, setSport] = useState("all");
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<Bet | null>(null);
  const [expandedSel, setExpandedSel] = useState<Record<string, boolean>>({});

  const [savingId, setSavingId] = useState<string | null>(null);
  const [pending, setPending] = useState<{ bet: Bet; status: BetStatus } | null>(null);
  const [cashoutInput, setCashoutInput] = useState("");

  const nameOf = (rows: { id: string; name: string }[], id: string | null) =>
    (id && rows.find((r) => r.id === id)?.name) || null;

  const todayPending = useMemo(
    () => bets.filter((b) => b.bet_date === today && b.status === "pendente"),
    [bets, today],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return todayPending.filter((bet) => {
      if (house !== "all" && bet.bookmaker_id !== house) return false;
      if (sport !== "all" && bet.sport_id !== sport) return false;
      if (!term) return true;
      const haystack = [
        bet.entry,
        bet.market ?? "",
        bet.competition ?? "",
        nameOf(bookmakers, bet.bookmaker_id) ?? "",
        nameOf(tipsters, bet.tipster_id) ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [todayPending, search, house, sport, bookmakers, tipsters]);

  const stats = useMemo(() => {
    const exposure = todayPending.reduce((sum, b) => sum + Number(b.stake), 0);
    const avgOdd = todayPending.length
      ? todayPending.reduce((sum, b) => sum + Number(b.odd), 0) / todayPending.length
      : 0;
    return { count: todayPending.length, exposure, avgOdd };
  }, [todayPending]);

  const groups = useMemo(() => {
    const map = new Map<string, Bet[]>();
    for (const bet of filtered) {
      const key = bet.bookmaker_id ?? "__none__";
      map.set(key, [...(map.get(key) ?? []), bet]);
    }
    return Array.from(map.entries())
      .map(([key, rows]) => ({
        key,
        name: nameOf(bookmakers, key === "__none__" ? null : key) ?? "Sem casa definida",
        rows: [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at)),
        exposure: rows.reduce((sum, b) => sum + Number(b.stake), 0),
        multiples: rows.filter((b) => multipleInfo(b).isMultiple).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [filtered, bookmakers]);

  const usedHouses = useMemo(
    () => bookmakers.filter((b) => todayPending.some((bet) => bet.bookmaker_id === b.id)),
    [bookmakers, todayPending],
  );
  const usedSports = useMemo(
    () => sports.filter((s) => todayPending.some((bet) => bet.sport_id === s.id)),
    [sports, todayPending],
  );

  // Ao filtrar uma casa específica, abre apenas o grupo filtrado.
  useEffect(() => {
    if (house === "all") return;
    setClosed((prev) => ({ ...prev, [house]: false }));
  }, [house]);

  const isOpenGroup = (key: string, size: number) =>
    closed[key] === undefined ? size <= 8 : !closed[key];

  const setAllGroups = (collapse: boolean) =>
    setClosed(Object.fromEntries(groups.map((g) => [g.key, collapse])));

  async function applyResult(bet: Bet, status: BetStatus, profitOverride?: number) {
    setSavingId(bet.id);
    try {
      await saveBet.mutateAsync({
        id: bet.id,
        bet_date: bet.bet_date,
        tipster_id: bet.tipster_id,
        bookmaker_id: bet.bookmaker_id,
        sport_id: bet.sport_id,
        bankroll_id: bet.bankroll_id,
        competition: bet.competition,
        entry: bet.entry,
        market: bet.market,
        odd: bet.odd,
        stake: bet.stake,
        notes: bet.notes,
        status,
        profit:
          profitOverride ?? profitForStatus(Number(bet.stake) || 0, Number(bet.odd) || 1, status),
      });
      toast.success(`${STATUS_LABEL[status]} registrado`, { description: bet.entry });
    } catch (err) {
      toast.error("Não consegui salvar o resultado", {
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    } finally {
      setSavingId(null);
    }
  }

  const isCashout = pending?.status === "cashout";
  const cashoutValue = Number(cashoutInput.replace(",", "."));
  const cashoutValid = cashoutInput.trim() !== "" && Number.isFinite(cashoutValue);
  const previewProfit = !pending
    ? 0
    : isCashout
      ? cashoutValid
        ? cashoutValue
        : 0
      : profitForStatus(Number(pending.bet.stake) || 0, Number(pending.bet.odd) || 1, pending.status);

  return (
    <div className="kt-page min-h-[calc(100vh-4rem)] w-full space-y-6 rounded-xl p-4 sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#00884a] dark:text-[#7dd3c7]">
            Central de resultados
          </p>
          <h1 className="font-display text-3xl font-bold text-slate-950 dark:text-white">
            Pendentes de hoje
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            {todayLabel(today)} · Atualize o resultado e a aposta sai da sua lista automaticamente.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => void refetch()}
          disabled={isFetching}
          aria-label="Atualizar lista de pendentes"
          className="gap-2 border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
        {[
          {
            label: "Pendentes",
            value: String(stats.count),
            hint: `em ${groups.length} casa(s)`,
            wide: false,
          },
          {
            label: "Odd média",
            value: stats.avgOdd ? stats.avgOdd.toFixed(2) : "—",
            hint: "potencial por aposta",
            wide: false,
          },
          {
            label: "Exposição",
            value: formatCurrency(stats.exposure, currency),
            hint: "stake ainda em aberto",
            wide: true,
          },
        ].map((card) => (
          <div
            key={card.label}
            className={`rounded-xl border border-slate-200 bg-white p-3 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900 ${
              card.wide ? "col-span-2 sm:col-span-1" : ""
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-zinc-300">
              {card.label}
            </p>
            <p className="mt-1 break-words text-base font-bold leading-tight text-slate-950 sm:text-2xl dark:text-white">
              {card.value}
            </p>
            <p className="mt-1 text-[10px] text-slate-500 sm:text-[11px] dark:text-zinc-400">
              {card.hint}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar jogo, entrada ou mercado"
            aria-label="Buscar aposta pendente"
            className="pl-9"
          />
        </div>
        <Select value={house} onValueChange={setHouse}>
          <SelectTrigger className="w-[170px]" aria-label="Filtrar por casa de aposta">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-white dark:bg-zinc-900">
            <SelectItem value="all">Todas as casas</SelectItem>
            {usedHouses.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sport} onValueChange={setSport}>
          <SelectTrigger className="w-[170px]" aria-label="Filtrar por esporte">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-white dark:bg-zinc-900">
            <SelectItem value="all">Todos os esportes</SelectItem>
            {usedSports.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
          {filtered.length} de {todayPending.length} apostas
        </span>
      </div>

      {!isLoading && !isError && groups.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-11 sm:h-9"
            onClick={() => setAllGroups(false)}
          >
            Expandir todas
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-11 sm:h-9"
            onClick={() => setAllGroups(true)}
          >
            Recolher todas
          </Button>
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            {groups.length} casa(s) com pendentes
          </span>
        </div>
      )}

      {isLoading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-zinc-800 dark:bg-zinc-900">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
          Carregando apostas…
        </div>
      )}

      {isError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          Não consegui carregar suas apostas
          {error instanceof Error ? `: ${error.message}` : "."}
          <div className="mt-3">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        </div>
      )}

      {!isLoading && !isError && todayPending.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <CalendarCheck className="mx-auto h-10 w-10 text-emerald-500" />
          <h2 className="mt-3 font-display text-xl font-bold text-slate-950 dark:text-white">
            Tudo resolvido por hoje!
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Não há apostas pendentes em {todayLabel(today)}.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button asChild>
              <Link to="/apostas">Ir para apostas</Link>
            </Button>
            <Button variant="outline" onClick={() => void refetch()}>
              Atualizar
            </Button>
          </div>
        </div>
      )}

      {!isLoading &&
        !isError &&
        groups.map((group) => {
          const open = isOpenGroup(group.key, group.rows.length);
          return (
            <section
              key={group.key}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
            >
              <button
                type="button"
                onClick={() => setClosed((prev) => ({ ...prev, [group.key]: open }))}
                aria-expanded={open}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-zinc-800/60"
              >
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="uppercase">
                    {group.name}
                  </Badge>
                  <span className="text-sm text-slate-500 dark:text-zinc-400">
                    {group.rows.length} aposta(s)
                  </span>
                  {group.multiples > 0 && (
                    <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                      {group.multiples} múltiplas
                    </span>
                  )}
                </span>

                <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                  Exposição{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {formatCurrency(group.exposure, currency)}
                  </strong>
                  {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>

              {open && (
                <div className="grid gap-3 border-t border-slate-100 p-3 lg:grid-cols-2 dark:border-zinc-800">
                  {group.rows.map((bet) => {
                    const saving = savingId === bet.id;
                    const info = multipleInfo(bet);
                    const expanded = !!expandedSel[bet.id];

                    const actions = (
                      <div className="grid gap-2">
                        {RESULT_ACTIONS.map((action) => (
                          <Button
                            key={action.status}
                            variant="outline"
                            className={`h-11 justify-start font-semibold ${action.tone}`}
                            disabled={saving}
                            onClick={() => setPending({ bet, status: action.status })}
                          >
                            {action.label}
                          </Button>
                        ))}
                        <Button
                          variant="ghost"
                          className="h-11 justify-start font-semibold"
                          disabled={saving}
                          onClick={() => setEditing(bet)}
                        >
                          Editar
                        </Button>
                      </div>
                    );

                    return (
                      <article
                        key={bet.id}
                        className="animate-in fade-in rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            {nameOf(sports, bet.sport_id) && (
                              <Badge variant="outline">{nameOf(sports, bet.sport_id)}</Badge>
                            )}
                            {bet.competition && <Badge variant="outline">{bet.competition}</Badge>}
                            {info.isMultiple && (
                              <Badge className="border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
                                Múltipla · {info.count} jogos
                              </Badge>
                            )}
                          </div>
                          <span className="shrink-0 text-xs text-slate-400 dark:text-zinc-500">
                            {timeLabel(bet.created_at)}
                          </span>
                        </div>

                        {info.isMultiple ? (
                          <div className="mt-2">
                            <ul className="space-y-0.5">
                              {(expanded ? info.games : info.games.slice(0, 2)).map((game, i) => (
                                <li
                                  key={`${bet.id}-g${i}`}
                                  className="font-semibold text-slate-950 dark:text-white"
                                >
                                  {game}
                                </li>
                              ))}
                            </ul>
                            {info.marketLines.length > 0 && (
                              <ul className="mt-1 space-y-0.5 text-sm text-slate-500 dark:text-zinc-400">
                                {(expanded ? info.marketLines : info.marketLines.slice(0, 2)).map(
                                  (line, i) => (
                                    <li key={`${bet.id}-m${i}`}>{line}</li>
                                  ),
                                )}
                              </ul>
                            )}
                            {(info.games.length > 2 || info.marketLines.length > 2) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSel((prev) => ({ ...prev, [bet.id]: !expanded }))
                                }
                                aria-expanded={expanded}
                                className="mt-1 text-xs font-semibold text-blue-700 underline underline-offset-2 dark:text-blue-300"
                              >
                                {expanded ? "Ocultar seleções" : "Ver seleções"}
                              </button>
                            )}
                          </div>
                        ) : (
                          <>
                            <h3 className="mt-2 font-semibold text-slate-950 dark:text-white">
                              {bet.entry}
                            </h3>
                            {bet.market && (
                              <p className="text-sm text-slate-500 dark:text-zinc-400">
                                {bet.market}
                              </p>
                            )}
                          </>
                        )}

                        {nameOf(tipsters, bet.tipster_id) && (
                          <p className="mt-1 flex items-center gap-1 text-xs text-slate-400 dark:text-zinc-500">
                            <MessageSquare className="h-3 w-3" />
                            {nameOf(tipsters, bet.tipster_id)}
                          </p>
                        )}

                        <div className="mt-3 flex items-end gap-6 border-y border-slate-100 py-3 dark:border-zinc-800">
                          <span>
                            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              Odd
                            </span>
                            <strong className="text-xl text-slate-950 dark:text-white">
                              {Number(bet.odd).toFixed(2)}
                            </strong>
                          </span>
                          <span>
                            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              Stake
                            </span>
                            <strong className="text-xl text-slate-950 dark:text-white">
                              {formatCurrency(Number(bet.stake), currency)}
                            </strong>
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="hidden gap-1 border-emerald-200 bg-emerald-50 font-semibold text-emerald-700 hover:bg-emerald-100 sm:inline-flex dark:bg-emerald-950/40"
                            disabled={saving}
                            onClick={() => setPending({ bet, status: "green" })}
                          >
                            <Check className="h-4 w-4" /> Green
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="hidden gap-1 border-red-200 bg-red-50 font-semibold text-red-700 hover:bg-red-100 sm:inline-flex dark:bg-red-950/40"
                            disabled={saving}
                            onClick={() => setPending({ bet, status: "red" })}
                          >
                            <X className="h-4 w-4" /> Red
                          </Button>

                          <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
                            {saving && (
                              <span className="text-xs font-semibold text-slate-500">
                                Salvando…
                              </span>
                            )}
                            {isMobile ? (
                              <Sheet>
                                <SheetTrigger asChild>
                                  <Button
                                    className="h-12 flex-1 text-base font-semibold"
                                    disabled={saving}
                                  >
                                    Resultado
                                  </Button>
                                </SheetTrigger>
                                <SheetContent side="bottom">
                                  <SheetHeader>
                                    <SheetTitle className="text-left">{bet.entry}</SheetTitle>
                                  </SheetHeader>
                                  <div className="mt-4">{actions}</div>
                                </SheetContent>
                              </Sheet>
                            ) : (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button size="sm" disabled={saving}>
                                    Resultado
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent align="end" className="w-56 bg-white dark:bg-zinc-900">
                                  {actions}
                                </PopoverContent>
                              </Popover>
                            )}
                            <Button
                              variant="outline"
                              className="h-12 flex-1 font-semibold sm:h-9 sm:flex-none"
                              disabled={saving}
                              onClick={() => setEditing(bet)}
                            >
                              Editar
                            </Button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}

      <AlertDialog
        open={!!pending}
        onOpenChange={(open) => {
          if (!open) {
            setPending(null);
            setCashoutInput("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <span>Confirmar</span>
              {pending?.status === "green" && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <Check className="h-5 w-5" /> Green
                </span>
              )}
              {pending?.status === "red" && (
                <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                  <X className="h-5 w-5" /> Red
                </span>
              )}
              {pending && pending.status !== "green" && pending.status !== "red" && (
                <span>{STATUS_LABEL[pending.status]}</span>
              )}
              <span>?</span>
            </AlertDialogTitle>

            <AlertDialogDescription>
              {pending?.bet.entry}
              <br />
              {isCashout
                ? "Informe o lucro (positivo) ou prejuízo (negativo) do cashout: "
                : pending?.status === "red" || pending?.status === "meio_red"
                  ? "Prejuízo previsto: "
                  : "Lucro previsto: "}
              {!isCashout && (
                <span
                  className={
                    pending?.status === "green" || pending?.status === "meio_green"
                      ? "font-bold text-emerald-600 dark:text-emerald-400"
                      : pending?.status === "red" || pending?.status === "meio_red"
                        ? "font-bold text-red-600 dark:text-red-400"
                        : "font-bold"
                  }
                >
                  {previewProfit >= 0 ? "+" : "-"}
                  {formatCurrency(Math.abs(previewProfit), currency)}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {isCashout && (
            <div className="space-y-2">
              <Input
                id="cashout-result"
                type="number"
                step="0.01"
                inputMode="decimal"
                autoFocus
                placeholder="Ex.: 25,00 ou -30,00"
                value={cashoutInput}
                onChange={(event) => setCashoutInput(event.target.value)}
                aria-label="Resultado do cashout"
                className="border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              />
              {cashoutValid ? (
                <p className="text-sm">
                  Resultado:{" "}
                  <span
                    className={
                      cashoutValue >= 0
                        ? "font-bold text-emerald-600 dark:text-emerald-400"
                        : "font-bold text-red-600 dark:text-red-400"
                    }
                  >
                    {cashoutValue >= 0 ? "+" : "-"}
                    {formatCurrency(Math.abs(cashoutValue), currency)}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Preencha o valor para liberar a confirmação.
                </p>
              )}
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={isCashout && !cashoutValid}
              onClick={(event) => {
                if (isCashout && !cashoutValid) {
                  event.preventDefault();
                  return;
                }
                if (pending) {
                  void applyResult(
                    pending.bet,
                    pending.status,
                    isCashout ? cashoutValue : undefined,
                  );
                }
                setPending(null);
                setCashoutInput("");
              }}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BetDialog
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        bet={editing}
        tipsters={tipsters}
        bookmakers={bookmakers}
        sports={sports}
        bankrolls={bankrolls}
      />
    </div>
  );
}
