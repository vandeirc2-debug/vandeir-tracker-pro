import { useEffect, useMemo, useState, useRef } from "react";
import { createFileRoute, useRouterState } from "@tanstack/react-router";
import Papa from "papaparse";
import {
  Clock,
  DollarSign,
  Download,
  Upload,
  Pencil,
  Plus,
  Target,
  Trash2,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Zap,
  Calendar as CalendarIcon,
  X,
  CheckSquare,
  Square,
  Loader2
} from "lucide-react";
import { toast } from "sonner";
import { importBetsCsv } from "@/lib/import.functions";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/auth";
import { BetDialog } from "@/components/BetDialog";
import { spDate, periodRange, inRange, PERIOD_OPTIONS, type PeriodKey } from "@/lib/period";
import { findPossibleDuplicate } from "@/lib/analytics";
import { normalizeName } from "@/lib/normalize";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  STATUS_LABEL,
  STATUS_MARK,
  STATUS_LIST,
  computeStats,
  formatCurrency,
  type Bet,
  type BetStatus,
} from "@/lib/bets";
import { useBets, useDeleteBet, useLookup, useProfile, useSaveBet } from "@/lib/queries";


export const Route = createFileRoute("/_authenticated/apostas")({
  head: () => ({
    meta: [
      { title: "Histórico de Apostas — Vandeir Tracker Pro" },
      {
        name: "description",
        content:
          "Sua planilha de apostas: tipster, esporte, casa, entrada, odd, stake e resultado.",
      },
    ],
  }),
  component: BetsPage,
});

const ALL = "todos";

type SortKey = "date_desc" | "date_asc" | "house_az" | "house_za" | "odd_desc" | "stake_desc";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "date_desc", label: "Data mais recente" },
  { value: "date_asc", label: "Data mais antiga" },
  { value: "house_az", label: "Casa de aposta A–Z" },
  { value: "house_za", label: "Casa de aposta Z–A" },
  { value: "odd_desc", label: "Maior odd" },
  { value: "stake_desc", label: "Maior stake" },
];

/** Lucro previsto ao marcar um resultado (mesma regra do trigger do banco). */
function profitForStatus(stake: number, odd: number, status: BetStatus) {
  if (status === "green") return stake * (odd - 1);
  if (status === "meio_green") return (stake * (odd - 1)) / 2;
  if (status === "red") return -stake;
  if (status === "meio_red") return -stake / 2;
  return 0;
}


function statusTone(status: Bet["status"]) {
  if (status === "green" || status === "meio_green")
    return "bg-emerald-100 text-emerald-700 border-emerald-200";
  if (status === "red" || status === "meio_red") return "bg-red-100 text-red-700 border-red-200";
  if (status === "cashout") return "bg-blue-100 text-blue-700 border-blue-200";
  if (status === "pendente") return "bg-amber-100 text-amber-700 border-amber-200";
  if (status === "anulada") return "bg-slate-100 text-slate-700 border-slate-300";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

// Datas sempre no fuso do app (America/Sao_Paulo), igual ao Dashboard e Relatórios.
const getLocalDateString = (offsetDays = 0) => spDate(offsetDays);

function BetsPage() {
  const { data: bets = [], isLoading, refetch } = useBets();
  const { data: tipsters = [] } = useLookup("tipsters");
  const { data: bookmakers = [] } = useLookup("bookmakers");
  const { data: sports = [] } = useLookup("sports");
  const { data: bankrolls = [] } = useLookup("bankrolls");
  const { data: profile } = useProfile();
  const { user } = useAuth();
  const remove = useDeleteBet();
  const saveBet = useSaveBet();
  const currency = profile?.currency ?? "BRL";
  const importCsvFn = useServerFn(importBetsCsv);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);


  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [tipster, setTipster] = useState(ALL);
  const [sport, setSport] = useState(ALL);
  const [bookmaker, setBookmaker] = useState(ALL);
  const [period, setPeriod] = useState<PeriodKey>("all");

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const hasActiveFilters =
    search.trim() !== "" ||
    period !== "all" ||
    status !== ALL ||
    tipster !== ALL ||
    sport !== ALL ||
    bookmaker !== ALL ||
    startDate !== "" ||
    endDate !== "";

  const clearFilters = () => {
    setSearch("");
    setStatus(ALL);
    setTipster(ALL);
    setSport(ALL);
    setBookmaker(ALL);
    setPeriod("all");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };


  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Bet | null>(null);

  // "Nova Aposta" atalho global (barra lateral / mobile) abre o formulário direto.
  const searchStr = useRouterState({ select: (state) => state.location.searchStr });
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(searchStr || window.location.search);
    if (params.get("new") === "1") {
      setEditing(null);
      setOpen(true);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [searchStr]);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [massEditOpen, setMassEditOpen] = useState(false);
  const [massStatus, setMassStatus] = useState<BetStatus>("green");
  const [massTipster, setMassTipster] = useState<string>(ALL);
  const [massSport, setMassSport] = useState<string>(ALL);
  const [massBookmaker, setMassBookmaker] = useState<string>(ALL);
  const [massDate, setMassDate] = useState<string>("");

  const [statusModalBet, setStatusModalBet] = useState<Bet | null>(null);
  const [quickStatus, setQuickStatus] = useState<BetStatus>("pendente");
  const [quickProfit, setQuickProfit] = useState("");

  const [pageSize, setPageSize] = useState("10");
  const [page, setPage] = useState(1);

  const [sortBy, setSortBy] = useState<SortKey>("date_desc");
  const [groupByHouse, setGroupByHouse] = useState(false);
  const [groupToggleTouched, setGroupToggleTouched] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const [groupResult, setGroupResult] = useState<{ name: string; bets: Bet[] } | null>(null);
  const [groupResultStatus, setGroupResultStatus] = useState<BetStatus>("green");
  const [groupStatuses, setGroupStatuses] = useState<Record<string, BetStatus>>({});
  const [applyAllConfirm, setApplyAllConfirm] = useState(false);
  const [groupSaving, setGroupSaving] = useState(false);


  const nameOf = (list: { id: string; name: string }[], id: string | null) =>
    list.find((item) => item.id === id)?.name ?? "—";

  const sortedTipsters = useMemo(
    () => [...tipsters].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [tipsters],
  );
  const sortedSports = useMemo(
    () => [...sports].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [sports],
  );
  const sortedBookmakers = useMemo(
    () => [...bookmakers].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [bookmakers],
  );
  const sortedStatuses = useMemo(
    () => [...STATUS_LIST].sort((a, b) => STATUS_LABEL[a].localeCompare(STATUS_LABEL[b], "pt-BR")),
    [],
  );

  const filtered = useMemo(() => {
    return bets.filter((bet) => {
      if (status !== ALL && bet.status !== status) return false;
      if (tipster !== ALL && bet.tipster_id !== tipster) return false;
      if (sport !== ALL && bet.sport_id !== sport) return false;
      if (bookmaker !== ALL && bet.bookmaker_id !== bookmaker) return false;

      if (period !== "all" && !inRange(bet.bet_date, periodRange(period))) return false;

      if (startDate && bet.bet_date < startDate) return false;
      if (endDate && bet.bet_date > endDate) return false;

      if (search) {
        // Busca avançada: entrada, mercado, competição, observações e cadastros.
        const haystack = [
          bet.entry,
          bet.market ?? "",
          bet.competition ?? "",
          bet.notes ?? "",
          nameOf(tipsters, bet.tipster_id),
          nameOf(sports, bet.sport_id),
          nameOf(bookmakers, bet.bookmaker_id),
        ]
          .join(" ")
          .toLowerCase();
        const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
        if (!terms.every((term) => haystack.includes(term))) return false;
      }
      return true;
    });
  }, [bets, status, tipster, sport, bookmaker, search, period, startDate, endDate, tipsters, sports, bookmakers]);

  // Possíveis duplicidades: mesma data, entrada, odd e stake.
  const duplicateIds = useMemo(() => {
    const ids = new Set<string>();
    for (const bet of bets) {
      const twin = findPossibleDuplicate(bets, bet);
      if (twin) {
        ids.add(bet.id);
        ids.add(twin.id);
      }
    }
    return ids;
  }, [bets]);

  const stats = useMemo(() => computeStats(filtered), [filtered]);
  const pendingBets = useMemo(() => filtered.filter((b) => b.status === "pendente"), [filtered]);
  const pendingStake = pendingBets.reduce((sum, b) => sum + b.stake, 0);

  // Unidades: 1 unidade = valor configurado no Perfil (fallback: stake média).
  // Ganhos em unidades: apenas apostas resolvidas de hoje e passado (não amanhã/futuro).
  // Pendente em unidades: apenas apostas pendentes de hoje e futuro (não ontem/passado).
  const configuredUnit = Number(profile?.unit_value ?? 0);
  const unitBase = configuredUnit > 0 ? configuredUnit : stats.avgStake > 0 ? stats.avgStake : 1;
  const todayStr = getLocalDateString();

  const resolvedProfitTodayOrPast = filtered
    .filter((b) => b.status !== "pendente" && b.bet_date <= todayStr)
    .reduce((sum, b) => sum + b.profit, 0);
  const profitUnits = resolvedProfitTodayOrPast / unitBase;

  const pendingUnitsStake = pendingBets
    .filter((b) => b.bet_date >= todayStr)
    .reduce((sum, b) => sum + b.stake, 0);
  const pendingUnits = pendingUnitsStake / unitBase;

  // Casa canônica (Qualidade dos Dados): variações de maiúsculas, acentos e
  // espaços compartilham a mesma chave normalizada e caem no mesmo grupo.
  const houseOf = useMemo(() => {
    const byKey = new Map<string, Map<string, number>>();
    for (const bet of bets) {
      const name = nameOf(bookmakers, bet.bookmaker_id);
      const key = normalizeName(name) || "sem-casa";
      const inner = byKey.get(key) ?? new Map<string, number>();
      inner.set(name, (inner.get(name) ?? 0) + 1);
      byKey.set(key, inner);
    }
    const canonical = new Map<string, string>();
    for (const [key, inner] of byKey) {
      const best = [...inner.entries()].sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"),
      )[0];
      canonical.set(key, best?.[0] ?? "Sem casa");
    }
    return (bet: Bet) => {
      const key = normalizeName(nameOf(bookmakers, bet.bookmaker_id)) || "sem-casa";
      return { key, name: canonical.get(key) ?? "Sem casa" };
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets, bookmakers]);

  const isPending = (bet: Bet) => bet.status === "pendente";

  const byDateDesc = (a: Bet, b: Bet) =>
    b.bet_date.localeCompare(a.bet_date) ||
    (b.created_at ?? b.id).localeCompare(a.created_at ?? a.id);

  const byDateAsc = (a: Bet, b: Bet) =>
    a.bet_date.localeCompare(b.bet_date) ||
    (a.created_at ?? a.id).localeCompare(b.created_at ?? b.id);

  const sorted = useMemo(() => {
    const rows = [...filtered];
    rows.sort((a, b) => {
      // 1. Pendentes sempre antes das resolvidas.
      const pendingDiff = Number(isPending(b)) - Number(isPending(a));
      if (pendingDiff !== 0) return pendingDiff;

      // Dentro de cada bloco, aplicar o critério selecionado.
      if (sortBy === "date_desc") return byDateDesc(a, b);
      if (sortBy === "date_asc") return byDateAsc(a, b);
      if (sortBy === "house_az")
        return houseOf(a).name.localeCompare(houseOf(b).name, "pt-BR") || byDateDesc(a, b);
      if (sortBy === "house_za")
        return houseOf(b).name.localeCompare(houseOf(a).name, "pt-BR") || byDateDesc(a, b);
      if (sortBy === "odd_desc") return Number(b.odd) - Number(a.odd) || byDateDesc(a, b);
      if (sortBy === "stake_desc") return Number(b.stake) - Number(a.stake) || byDateDesc(a, b);
      return 0;
    });
    return rows;
  }, [filtered, sortBy, houseOf]);

  // Agrupamento por casa: grupos A–Z, apostas mantendo a ordenação principal dentro do grupo.
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; name: string; bets: Bet[] }>();
    for (const bet of sorted) {
      const { key, name } = houseOf(bet);
      const group: { key: string; name: string; bets: Bet[] } = map.get(key) ?? { key, name, bets: [] };
      group.bets.push(bet);
      map.set(key, group);
    }
    const list = [...map.values()];
    list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    for (const group of list) {
      group.bets.sort((a, b) => {
        const pendingDiff = Number(isPending(b)) - Number(isPending(a));
        if (pendingDiff !== 0) return pendingDiff;
        return byDateDesc(a, b);
      });
    }
    return list.map((group) => ({
      ...group,
      stake: group.bets.reduce((sum, bet) => sum + Number(bet.stake), 0),
      pending: group.bets.filter((bet) => bet.status === "pendente").length,
    }));
  }, [sorted, houseOf]);

  // Sugestão: Pendente + Hoje/Amanhã já vem agrupado (o usuário pode desligar).
  const suggestsGrouping =
    status === "pendente" && (period === "today" || period === "tomorrow");
  // Ao mudar os filtros, a preferência manual do usuário é reavaliada.
  const filterSignature = `${status}|${period}`;
  const lastSignature = useRef(filterSignature);
  useEffect(() => {
    if (lastSignature.current !== filterSignature) {
      lastSignature.current = filterSignature;
      setGroupToggleTouched(false);
      if (suggestsGrouping) setGroupByHouse(true);
      return;
    }
    if (suggestsGrouping && !groupToggleTouched) setGroupByHouse(true);
  }, [filterSignature, suggestsGrouping, groupToggleTouched]);

  const limit = pageSize === "all" ? Number.MAX_SAFE_INTEGER : Number(pageSize);
  const totalPages = groupByHouse
    ? Math.ceil(groups.length / limit) || 1
    : Math.ceil(sorted.length / limit) || 1;
  const paginatedGroups = groupByHouse ? groups.slice((page - 1) * limit, page * limit) : [];
  const paginatedBets = groupByHouse
    ? paginatedGroups.flatMap((group) => group.bets)
    : sorted.slice((page - 1) * limit, page * limit);

  const toggleGroup = (key: string) =>
    setCollapsedGroups((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );

  function openGroupResult(name: string, groupBets: Bet[]) {
    const pendingBets = groupBets.filter((bet) => bet.status === "pendente");
    if (pendingBets.length === 0) return;
    setGroupResultStatus("green");
    setApplyAllConfirm(false);
    setGroupStatuses(
      Object.fromEntries(pendingBets.map((bet) => [bet.id, "pendente" as BetStatus])),
    );
    setGroupResult({ name, bets: pendingBets });
  }

  async function handleGroupResult() {
    if (!groupResult) return;
    // Segurança: só apostas pendentes do grupo podem ser alteradas.
    const targets = groupResult.bets
      .filter((bet) => bet.status === "pendente")
      .map((bet) => ({ bet, status: groupStatuses[bet.id] ?? "pendente" }))
      .filter((item) => item.status !== "pendente");
    if (targets.length === 0) {
      toast.error("Defina um resultado para pelo menos uma aposta pendente.");
      return;
    }
    setGroupSaving(true);
    try {
      for (const { bet, status: newStatus } of targets) {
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
          status: newStatus,
          profit: profitForStatus(Number(bet.stake) || 0, Number(bet.odd) || 1, newStatus),
          notes: bet.notes,
        });
      }
      toast.success(
        `${targets.length} aposta${targets.length === 1 ? "" : "s"} de ${groupResult.name} atualizada${targets.length === 1 ? "" : "s"}.`,
      );
      setGroupResult(null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setGroupSaving(false);
    }
  }

  const colCount = selectionMode ? 12 : 11;

  const renderRow = (bet: Bet) => {
    const isSelected = selectedIds.includes(bet.id);
    return (
      <TableRow
        key={bet.id}
        className={`border-slate-100 hover:bg-slate-50/50 ${isSelected ? "bg-blue-50/50" : ""}`}
      >
        {selectionMode && (
          <TableCell className="w-10">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => toggleSelectOne(bet.id)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
            />
          </TableCell>
        )}
        <TableCell className="whitespace-nowrap text-slate-700">
          {bet.bet_date.split("-").reverse().join("/")}
        </TableCell>
        <TableCell className="text-slate-700">{nameOf(tipsters, bet.tipster_id)}</TableCell>
        <TableCell className="text-slate-700">{nameOf(sports, bet.sport_id)}</TableCell>
        <TableCell className="text-slate-700">{nameOf(bookmakers, bet.bookmaker_id)}</TableCell>
        <TableCell className="max-w-[220px] truncate text-slate-900 font-medium" title={bet.entry}>
          {bet.entry}
          {duplicateIds.has(bet.id) && (
            <span
              className="ml-2 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
              title="Possível duplicidade: mesma data, entrada, odd e stake"
            >
              ⚠ possível duplicada
            </span>
          )}
        </TableCell>
        <TableCell className="text-slate-700">{bet.market ?? "—"}</TableCell>
        <TableCell className="text-right text-slate-900 font-medium">
          {Number(bet.odd).toFixed(2)}
        </TableCell>
        <TableCell className="text-right text-slate-900">
          {formatCurrency(bet.stake, currency)}
        </TableCell>
        <TableCell>
          <Badge
            variant="outline"
            className={`${statusTone(bet.status)} shadow-none font-medium cursor-pointer hover:opacity-80 transition-opacity`}
            onClick={() => {
              setStatusModalBet(bet);
              setQuickStatus(bet.status);
              setQuickProfit(String(bet.profit || ""));
            }}
          >
            <span aria-hidden="true" className="mr-1">
              {STATUS_MARK[bet.status]}
            </span>
            {STATUS_LABEL[bet.status]}
          </Badge>
        </TableCell>
        <TableCell
          className={`text-right font-semibold ${
            bet.profit > 0
              ? "text-emerald-500"
              : bet.profit < 0
                ? "text-red-500"
                : "text-slate-400"
          }`}
        >
          {formatCurrency(bet.profit, currency)}
        </TableCell>
        <TableCell className="whitespace-nowrap text-right">
          <Button
            variant="ghost"
            size="icon"
            className="text-slate-400 hover:text-blue-600 hover:bg-blue-50"
            onClick={() => {
              setEditing(bet);
              setOpen(true);
            }}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-slate-400 hover:text-red-600 hover:bg-red-50"
            onClick={async () => {
              await remove.mutateAsync(bet.id);
              toast.success("Aposta removida.");
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </TableCell>
      </TableRow>
    );
  };

  const renderMobileCard = (bet: Bet) => (
    <div key={bet.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">{bet.entry}</p>
          <p className="text-xs text-slate-500">
            {bet.bet_date.split("-").reverse().join("/")} · {bet.market ?? "—"}
          </p>
        </div>
        <Badge
          variant="outline"
          className={`${statusTone(bet.status)} shrink-0 shadow-none font-medium`}
          onClick={() => {
            setStatusModalBet(bet);
            setQuickStatus(bet.status);
            setQuickProfit(String(bet.profit || ""));
          }}
        >
          <span aria-hidden="true" className="mr-1">
            {STATUS_MARK[bet.status]}
          </span>
          {STATUS_LABEL[bet.status]}
        </Badge>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
        <span>
          Odd {Number(bet.odd).toFixed(2)} · Stake {formatCurrency(bet.stake, currency)}
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-slate-400 hover:text-blue-600"
            onClick={() => {
              setEditing(bet);
              setOpen(true);
            }}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-slate-400 hover:text-red-600"
            onClick={async () => {
              await remove.mutateAsync(bet.id);
              toast.success("Aposta removida.");
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  const tableHeader = (
    <TableHeader>
      <TableRow className="border-slate-200 hover:bg-transparent [&>th]:sticky [&>th]:top-0 [&>th]:z-20 [&>th]:bg-white [&>th]:shadow-[inset_0_-1px_0_rgb(226_232_240)] dark:[&>th]:bg-zinc-900">
        {selectionMode && (
          <TableHead className="w-10">
            <input
              type="checkbox"
              checked={paginatedBets.length > 0 && selectedIds.length === paginatedBets.length}
              onChange={toggleSelectAll}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
            />
          </TableHead>
        )}
        <TableHead className="text-slate-500 font-medium">Data</TableHead>
        <TableHead className="text-slate-500 font-medium">Tipster</TableHead>
        <TableHead className="text-slate-500 font-medium">Esporte</TableHead>
        <TableHead className="text-slate-500 font-medium">Casa</TableHead>
        <TableHead className="text-slate-500 font-medium">Entrada</TableHead>
        <TableHead className="text-slate-500 font-medium">Mercado</TableHead>
        <TableHead className="text-right text-slate-500 font-medium">Odd</TableHead>
        <TableHead className="text-right text-slate-500 font-medium">Stake</TableHead>
        <TableHead className="text-slate-500 font-medium">Status</TableHead>
        <TableHead className="text-right text-slate-500 font-medium">Lucro</TableHead>
        <TableHead />
      </TableRow>
    </TableHeader>
  );



  function toggleSelectAll() {
    if (selectedIds.length === paginatedBets.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginatedBets.map((b) => b.id));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleMassUpdate() {
    if (selectedIds.length === 0) return;
    try {
      for (const id of selectedIds) {
        const currentBet = bets.find((b) => b.id === id);
        if (!currentBet) continue;

        const stake = Number(currentBet.stake) || 0;
        const odd = Number(currentBet.odd) || 1;
        let profit = currentBet.profit;

        if (massStatus === "green") profit = stake * (odd - 1);
        else if (massStatus === "red") profit = -stake;
        else if (massStatus === "anulada") profit = 0;
        else if (massStatus === "meio_green") profit = (stake * (odd - 1)) / 2;
        else if (massStatus === "meio_red") profit = -stake / 2;

        await saveBet.mutateAsync({
          id: currentBet.id,
          bet_date: massDate || currentBet.bet_date,
          tipster_id: massTipster !== ALL ? massTipster : currentBet.tipster_id,
          bookmaker_id: massBookmaker !== ALL ? massBookmaker : currentBet.bookmaker_id,
          sport_id: massSport !== ALL ? massSport : currentBet.sport_id,
          bankroll_id: currentBet.bankroll_id,
          competition: currentBet.competition,
          entry: currentBet.entry,
          market: currentBet.market,
          odd: currentBet.odd,
          stake: currentBet.stake,
          status: massStatus,
          profit,
          notes: currentBet.notes,
        });
      }
      toast.success(`${selectedIds.length} apostas atualizadas com sucesso!`);
      setMassEditOpen(false);
      setMassDate("");
      setSelectedIds([]);
      setSelectionMode(false);
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  async function handleMassDelete() {
    if (selectedIds.length === 0) return;
    if (!confirm(`Tem certeza que deseja excluir ${selectedIds.length} apostas selecionadas?`))
      return;
    try {
      for (const id of selectedIds) {
        await remove.mutateAsync(id);
      }
      toast.success(`${selectedIds.length} apostas excluídas.`);
      setSelectedIds([]);
      setSelectionMode(false);
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  const calculatedQuickProfit = useMemo(() => {
    if (!statusModalBet) return 0;
    const stake = Number(statusModalBet.stake) || 0;
    const odd = Number(statusModalBet.odd) || 1;
    if (quickStatus === "green") return stake * (odd - 1);
    if (quickStatus === "red") return -stake;
    if (quickStatus === "anulada") return 0;
    if (quickStatus === "meio_green") return (stake * (odd - 1)) / 2;
    if (quickStatus === "meio_red") return -stake / 2;
    if (quickStatus === "cashout") return Number(quickProfit) || 0;
    return 0;
  }, [statusModalBet, quickStatus, quickProfit]);

  async function handleQuickSaveStatus() {
    if (!statusModalBet) return;
    try {
      await saveBet.mutateAsync({
        id: statusModalBet.id,
        bet_date: statusModalBet.bet_date,
        tipster_id: statusModalBet.tipster_id,
        bookmaker_id: statusModalBet.bookmaker_id,
        sport_id: statusModalBet.sport_id,
        bankroll_id: statusModalBet.bankroll_id,
        competition: statusModalBet.competition,
        entry: statusModalBet.entry,
        market: statusModalBet.market,
        odd: statusModalBet.odd,
        stake: statusModalBet.stake,
        status: quickStatus,
        profit: quickStatus === "cashout" ? Number(quickProfit) || 0 : 0,
        notes: statusModalBet.notes,
      });
      toast.success("Status atualizado com sucesso!");
      setStatusModalBet(null);
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  function exportCsv() {
    const header = [
      "Data",
      "Tipster",
      "Esporte",
      "Casa",
      "Competição",
      "Entrada",
      "Mercado",
      "Odd",
      "Stake",
      "Status",
      "Lucro",
    ];
    const rows = filtered.map((bet) => [
      bet.bet_date,
      nameOf(tipsters, bet.tipster_id),
      nameOf(sports, bet.sport_id),
      nameOf(bookmakers, bet.bookmaker_id),
      bet.competition ?? "",
      bet.entry,
      bet.market ?? "",
      bet.odd,
      bet.stake,
      STATUS_LABEL[bet.status],
      bet.profit,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";"))
      .join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "apostas.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleImportClick() {
    fileInputRef.current?.click();
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    setIsImporting(true);
    const toastId = toast.loading("Processando arquivo CSV...");

    Papa.parse(file, {
      header: true,
      skipEmptyLines: "greedy",
      delimiter: ";",
      transformHeader: (header) => header.trim().replace(/^"|"$/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
      transform: (value) => value.trim().replace(/^"|"$/g, ""),


      complete: async (results) => {
        try {
          if (!results.data || results.data.length === 0) {
            toast.error("O arquivo CSV está vazio ou não pôde ser lido.", { id: toastId });
            setIsImporting(false);
            return;
          }

          const res = await importCsvFn({
            data: {
              rows: results.data as any[],
              userId: user.id,
            }
          });

          if (res.errors.length > 0) {
            console.error("Erros detalhados na importação:", res.errors);
            toast.error(`Importação concluída com ${res.imported} sucessos e ${res.errors.length} erros. Verifique o console ou tente novamente com a correção.`, { 
              id: toastId,
              duration: 10000 
            });
          } else {
            toast.success(`${res.imported} apostas importadas com sucesso!`, { id: toastId });
          }
          refetch();
        } catch (error) {
          toast.error("Erro ao importar apostas: " + (error as Error).message, { id: toastId });
        } finally {
          setIsImporting(false);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }
      },
      error: (error) => {
        toast.error("Erro ao ler arquivo: " + error.message, { id: toastId });
        setIsImporting(false);
      },
    });
  }



  return (
    <div className="kt-page space-y-6 p-4 sm:p-8 min-h-[calc(100vh-4rem)] rounded-xl">
      <div>
        <p className="kt-eyebrow">Histórico completo</p>
        <div className="flex flex-wrap items-center gap-4 mb-1">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Histórico de Apostas</h1>
        </div>
        <p className="mt-1 text-sm text-slate-500">Gerencie suas apostas e acompanhe resultados</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Total Apostas</span>
              <TrendingUp className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">{filtered.length}</p>
            <p className="mt-1 text-xs text-slate-500">apostas filtradas</p>
          </CardContent>
        </Card>

        <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Valor Investido</span>
              <DollarSign className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">
              {formatCurrency(stats.staked, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500">total investido</p>
          </CardContent>
        </Card>

        <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Ganhos</span>
              <Target className="h-4 w-4 text-slate-400" />
            </div>
            <p
              className={`mt-4 text-3xl font-bold ${stats.profit >= 0 ? "text-emerald-500" : "text-red-500"}`}
            >
              {formatCurrency(stats.profit, currency)}
            </p>
            <p
              className={`mt-1 text-sm font-bold ${stats.profit >= 0 ? "text-emerald-500" : "text-red-500"}`}
            >
              {profitUnits >= 0 ? "+" : ""}
              {profitUnits.toFixed(2)}u
            </p>
            <p className="mt-1 text-xs text-slate-500">lucro obtido em unidades (hoje/passado)</p>
          </CardContent>
        </Card>

        <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Pendente</span>
              <Clock className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-4 text-3xl font-bold text-amber-500">
              {formatCurrency(pendingStake, currency)}
            </p>
            <p className="mt-1 text-sm font-bold text-amber-500">
              {pendingUnits.toFixed(2)}u
            </p>
            <p className="mt-1 text-xs text-slate-500">
              aguardando resultado (hoje/futuro)
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl">
        <CardContent className="grid gap-3 pt-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-9">
          <Input
            placeholder="Buscar entrada, mercado, competição, tipster, casa, observações"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="sm:col-span-2 lg:col-span-2 bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus-visible:ring-slate-400"
          />
          <Select
            value={period}
            onValueChange={(v) => {
              setPeriod(v as PeriodKey);
              if (v !== "all") {
                setStartDate("");
                setEndDate("");
              }
              setPage(1);
            }}
          >
            <SelectTrigger className="bg-white border-slate-300 text-slate-900">
              <SelectValue placeholder="Período" />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 text-slate-900">
              {PERIOD_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={bookmaker}
            onValueChange={(v) => {
              setBookmaker(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="bg-white border-slate-300 text-slate-900">
              <SelectValue placeholder="Casa de Aposta" />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 text-slate-900">
              <SelectItem value={ALL}>Todas as casas</SelectItem>
              {sortedBookmakers.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={sport}
            onValueChange={(v) => {
              setSport(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="bg-white border-slate-300 text-slate-900">
              <SelectValue placeholder="Esporte" />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 text-slate-900">
              <SelectItem value={ALL}>Todos os esportes</SelectItem>
              {sortedSports.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="bg-white border-slate-300 text-slate-900">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 text-slate-900">
              <SelectItem value={ALL}>Todos os status</SelectItem>
              {sortedStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={tipster}
            onValueChange={(v) => {
              setTipster(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="bg-white border-slate-300 text-slate-900">
              <SelectValue placeholder="Tipster" />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 text-slate-900">
              <SelectItem value={ALL}>Todos os tipsters</SelectItem>
              {sortedTipsters.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="col-span-1 sm:col-span-2 lg:col-span-2 flex items-center gap-1.5 flex-nowrap min-w-0">
            <span className="text-slate-400" title="Período">
              <CalendarIcon className="h-4 w-4 shrink-0" />
            </span>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPeriod("all");
                setPage(1);
              }}
              className="h-8 w-24 shrink-0 bg-white border-slate-300 text-slate-900 text-xs px-1 focus-visible:ring-slate-400"
            />
            <span className="text-xs text-slate-400 shrink-0">→</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPeriod("all");
                setPage(1);
              }}
              className="h-8 w-24 shrink-0 bg-white border-slate-300 text-slate-900 text-xs px-1 focus-visible:ring-slate-400"
            />
            {(startDate || endDate) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStartDate("");
                  setEndDate("");
                  setPage(1);
                }}
                className="h-7 w-7 p-0 shrink-0 text-slate-400 hover:text-red-500 hover:bg-red-50"
                title="Limpar datas"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <CardTitle className="text-lg font-bold text-slate-900">Apostas</CardTitle>
            <Button
              className="kt-primary shadow-sm font-bold rounded-md px-4"
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              <Plus className="mr-2 h-4 w-4" /> Nova Aposta
            </Button>

            <Button
              variant={selectionMode ? "default" : "outline"}
              className={
                selectionMode
                  ? "kt-primary font-bold"
                  : "kt-outline border-slate-200 text-slate-700"
              }
              onClick={() => {
                setSelectionMode(!selectionMode);
                if (selectionMode) {
                  setSelectedIds([]);
                  setMassDate("");
                }
              }}
            >
              <CheckSquare className="mr-2 h-4 w-4" />
              {selectionMode ? "Sair da Seleção" : "Modo Seleção"}
            </Button>
            {hasActiveFilters && (
              <Button
                variant="outline"
                className="kt-outline border-slate-200 text-slate-700 font-bold"
                onClick={clearFilters}
              >
                <X className="mr-2 h-4 w-4" /> Cancelar
              </Button>
            )}
            {selectionMode && (

              <Button
                variant="outline"
                className="kt-outline border-slate-200 text-slate-700 font-bold"
                onClick={() => {
                  setSelectionMode(false);
                  setSelectedIds([]);
                  setMassDate("");
                }}
              >
                <X className="mr-2 h-4 w-4" /> Cancelar
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {selectionMode && selectedIds.length > 0 && (
              <>
                <Button
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                  onClick={() => setMassEditOpen(true)}
                >
                  <Pencil className="mr-2 h-4 w-4" /> Editar em Massa ({selectedIds.length})
                </Button>
                <Button variant="destructive" onClick={handleMassDelete}>
                  <Trash2 className="mr-2 h-4 w-4" /> Excluir ({selectedIds.length})
                </Button>
              </>
            )}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".csv"
              className="hidden"
            />
            <Button
              variant="outline"
              className="border-slate-200 text-slate-700 hover:bg-slate-50 hidden sm:flex"
              onClick={handleImportClick}
              disabled={isImporting}
            >
              {isImporting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              Importar CSV
            </Button>
            <Button
              variant="outline"
              className="border-slate-200 text-slate-700 hover:bg-slate-50"
              onClick={exportCsv}
            >
              <Download className="mr-2 h-4 w-4" /> Exportar CSV
            </Button>

          </div>
        </CardHeader>

        <CardContent className="max-h-[70vh] overflow-auto pt-4 pb-2">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Ordenar por
              </span>
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
                <SelectTrigger className="h-9 w-[210px] bg-white border-slate-300 text-slate-900 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900">
                  {SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-zinc-200">
              <Switch
                checked={groupByHouse}
                onCheckedChange={(checked) => {
                  setGroupToggleTouched(true);
                  setGroupByHouse(checked);
                  setPage(1);
                }}
                className="border border-slate-400/70 shadow-sm transition-colors data-[state=checked]:border-emerald-700/60 data-[state=checked]:bg-gradient-to-r data-[state=checked]:from-emerald-500 data-[state=checked]:via-teal-500 data-[state=checked]:to-cyan-500 data-[state=checked]:shadow-[0_0_0_2px_rgba(16,185,129,0.18)] data-[state=unchecked]:bg-slate-400 dark:border-white/10 dark:data-[state=unchecked]:bg-zinc-500 [&>span]:shadow-md [&>span]:bg-white"
              />
              Agrupar por casa
            </label>
          </div>

          {groupByHouse ? (
            <div className="space-y-4">
              {isLoading && <p className="py-8 text-center text-sm text-slate-500">Carregando apostas…</p>}
              {!isLoading && paginatedGroups.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-500">Nenhuma aposta encontrada.</p>
              )}
              {paginatedGroups.map((group) => {
                const collapsed = collapsedGroups.includes(group.key);
                return (
                  <div
                    key={group.key}
                    className="overflow-hidden rounded-xl border border-slate-200"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.key)}
                        className="flex min-w-0 items-center gap-2 text-left"
                        aria-expanded={!collapsed}
                      >
                        {collapsed ? (
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                        )}
                        <span className="truncate font-bold text-slate-900">{group.name}</span>
                        <span className="text-xs text-slate-600">
                          · {group.bets.length} aposta{group.bets.length === 1 ? "" : "s"} ·{" "}
                          {formatCurrency(group.stake, currency)} expostos · {group.pending} pendente
                          {group.pending === 1 ? "" : "s"}
                        </span>
                      </button>
                      {group.pending > 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-slate-200 text-slate-700 hover:bg-white"
                          onClick={() => openGroupResult(group.name, group.bets)}
                        >
                          <CheckCircle2 className="mr-2 h-4 w-4" /> Atualizar resultados de{" "}
                          {group.pending} pendente{group.pending === 1 ? "" : "s"}
                        </Button>
                      )}
                    </div>
                    {!collapsed && (
                      <>
                        <div className="hidden sm:block">
                          <Table>
                            {tableHeader}
                            <TableBody>{group.bets.map(renderRow)}</TableBody>
                          </Table>
                        </div>
                        <div className="space-y-2 p-3 sm:hidden">
                          {group.bets.map(renderMobileCard)}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <Table>
              {tableHeader}
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={colCount} className="text-center text-sm text-slate-500 py-8">
                      Carregando apostas…
                    </TableCell>
                  </TableRow>
                )}
                {!isLoading && paginatedBets.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={colCount} className="text-center text-sm text-slate-500 py-8">
                      Nenhuma aposta encontrada.
                    </TableCell>
                  </TableRow>
                )}
                {paginatedBets.map(renderRow)}
              </TableBody>
            </Table>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100 mt-4 text-xs text-slate-500 px-2">
            <div className="flex items-center gap-2">
              <span>Tamanho da Página:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(e.target.value);
                  setPage(1);
                }}
                className="h-8 px-2 rounded-md bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
              >
                <option value="10">10</option>
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="all">Todas</option>
              </select>
            </div>

            <div className="flex items-center gap-4">
              <span>
                Página {page} de {totalPages} · {filtered.length} aposta
                {filtered.length === 1 ? "" : "s"}
                {groupByHouse
                  ? ` · ${groups.length} casa${groups.length === 1 ? "" : "s"} (grupos inteiros por página)`
                  : ""}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                  disabled={page === totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={massEditOpen} onOpenChange={setMassEditOpen}>
        <DialogContent className="sm:max-w-md bg-white border border-slate-200 text-slate-900 shadow-2xl rounded-2xl p-6">
          <DialogHeader className="mb-2">
            <DialogTitle className="text-xl font-bold text-slate-900">
              Editar Apostas em Massa
            </DialogTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Aplicando alterações em <b>{selectedIds.length}</b> apostas selecionadas.
            </p>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5 block">
                Alterar Data (Opcional)
              </label>
              <Input
                type="date"
                value={massDate}
                onChange={(e) => setMassDate(e.target.value)}
                className="bg-white border-slate-300 text-slate-900 focus-visible:ring-slate-400"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5 block">
                Novo Status / Resultado
              </label>
              <Select value={massStatus} onValueChange={(v) => setMassStatus(v as BetStatus)}>
                <SelectTrigger className="bg-white border-slate-300 text-slate-900">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900">
                  {STATUS_LIST.map((s) => (
                    <SelectItem key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5 block">
                Alterar Casa de Aposta (Opcional)
              </label>
              <Select value={massBookmaker} onValueChange={setMassBookmaker}>
                <SelectTrigger className="bg-white border-slate-300 text-slate-900">
                  <SelectValue placeholder="Manter atual" />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900">
                  <SelectItem value={ALL}>Não alterar</SelectItem>
                  {sortedBookmakers.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5 block">
                Alterar Tipster (Opcional)
              </label>
              <Select value={massTipster} onValueChange={setMassTipster}>
                <SelectTrigger className="bg-white border-slate-300 text-slate-900">
                  <SelectValue placeholder="Manter atual" />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900">
                  <SelectItem value={ALL}>Não alterar</SelectItem>
                  {sortedTipsters.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5 block">
                Alterar Esporte (Opcional)
              </label>
              <Select value={massSport} onValueChange={setMassSport}>
                <SelectTrigger className="bg-white border-slate-300 text-slate-900">
                  <SelectValue placeholder="Manter atual" />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900">
                  <SelectItem value={ALL}>Não alterar</SelectItem>
                  {sortedSports.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
              <Button
                variant="outline"
                className="border-slate-200 text-slate-700 hover:bg-slate-50"
                onClick={() => setMassEditOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium"
                onClick={handleMassUpdate}
              >
                Confirmar Alterações
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!statusModalBet} onOpenChange={(isOpen) => !isOpen && setStatusModalBet(null)}>
        <DialogContent className="sm:max-w-md bg-white border border-slate-200 text-slate-900 shadow-2xl rounded-2xl p-6">
          <DialogHeader className="mb-2">
            <DialogTitle className="text-xl font-bold text-slate-900">Atualizar Status</DialogTitle>
            <p className="text-xs text-slate-500 truncate mt-0.5">{statusModalBet?.entry}</p>
          </DialogHeader>

          <div className="space-y-5">
            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2 block">
                Status da Aposta
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "pendente", label: "Pendente", icon: Clock, color: "text-amber-500" },
                  { id: "green", label: "Ganha", icon: CheckCircle2, color: "text-emerald-500" },
                  { id: "red", label: "Perdida", icon: XCircle, color: "text-red-500" },
                  { id: "anulada", label: "Reembolsada", icon: RefreshCw, color: "text-blue-500" },
                  {
                    id: "meio_green",
                    label: "Meio ganho",
                    icon: CheckCircle2,
                    color: "text-emerald-500",
                  },
                  { id: "meio_red", label: "Meio perdido", icon: XCircle, color: "text-red-500" },
                  { id: "cashout", label: "Cashout", icon: Zap, color: "text-purple-500" },
                ].map((item) => {
                  const isSelected = quickStatus === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setQuickStatus(item.id as BetStatus)}
                      className={`flex items-center gap-2.5 p-3 rounded-xl border text-left text-xs font-medium transition-all ${
                        isSelected
                          ? "border-[#0A1128] bg-[#0A1128]/5 ring-2 ring-[#0A1128]/20 font-bold text-[#0A1128]"
                          : "border-slate-200 hover:border-slate-300 text-slate-700 bg-white"
                      }`}
                    >
                      <item.icon className={`h-4 w-4 shrink-0 ${item.color}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {quickStatus === "cashout" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block">
                  Valor do Cashout (R$) *
                </label>
                <Input
                  type="number"
                  step="0.01"
                  value={quickProfit}
                  onChange={(e) => setQuickProfit(e.target.value)}
                  placeholder="0.00"
                  className="bg-white border-slate-300 text-slate-900 text-sm focus-visible:ring-slate-400"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2 block">
                Valor Resultado
              </label>
              <div
                className={`p-4 rounded-xl text-center border ${
                  calculatedQuickProfit > 0
                    ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                    : calculatedQuickProfit < 0
                      ? "bg-red-50 border-red-200 text-red-600"
                      : "bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                <p className="text-2xl font-bold tracking-tight">
                  {formatCurrency(calculatedQuickProfit, currency)}
                </p>
                <p className="text-[11px] mt-1 font-medium opacity-80">
                  {calculatedQuickProfit > 0
                    ? "🎉 Lucro obtido com esta aposta"
                    : calculatedQuickProfit < 0
                      ? "😔 Prejuízo obtido com esta aposta"
                      : "🔄 Sem alteração no saldo"}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button
                variant="outline"
                className="border-slate-200 text-slate-700 hover:bg-slate-50"
                onClick={() => statusModalBet && setStatusModalBet(null)}
              >
                Fechar
              </Button>
              <Button
                className="bg-[#0A1128] hover:bg-[#0A1128]/90 text-white font-medium"
                onClick={handleQuickSaveStatus}
              >
                Atualizar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!groupResult} onOpenChange={(isOpen) => !isOpen && setGroupResult(null)}>
        <DialogContent className="sm:max-w-md bg-white border border-slate-200 text-slate-900 shadow-2xl rounded-2xl p-6">
          <DialogHeader className="mb-2">
            <DialogTitle className="text-xl font-bold text-slate-900">
              Atualizar resultados de {groupResult?.bets.length} pendente
              {groupResult?.bets.length === 1 ? "" : "s"}
            </DialogTitle>
            <p className="mt-1 text-xs text-slate-500">
              Apenas as apostas pendentes de {groupResult?.name} são exibidas. Apostas já
              resolvidas (Green, Red, Anulada ou Cashout) não são alteradas.
            </p>
          </DialogHeader>
          <div className="space-y-4">
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {groupResult?.bets.map((bet) => (
                <div
                  key={bet.id}
                  className="rounded-lg border border-slate-200 p-2.5"
                >
                  <p className="truncate text-sm font-medium text-slate-900">{bet.entry}</p>
                  <p className="mb-2 text-[11px] text-slate-500">
                    {bet.bet_date} · odd {bet.odd} · {formatCurrency(Number(bet.stake), currency)}
                  </p>
                  <Select
                    value={groupStatuses[bet.id] ?? "pendente"}
                    onValueChange={(v) =>
                      setGroupStatuses((prev) => ({ ...prev, [bet.id]: v as BetStatus }))
                    }
                  >
                    <SelectTrigger className="h-9 bg-white border-slate-300 text-slate-900 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border-slate-200 text-slate-900">
                      <SelectItem value="pendente">⏳ Manter pendente</SelectItem>
                      {sortedStatuses
                        .filter((s) => s !== "pendente")
                        .map((s) => (
                          <SelectItem key={s} value={s}>
                            {STATUS_MARK[s]} {STATUS_LABEL[s]}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Aplicar o mesmo resultado a todas
              </label>
              <div className="flex items-center gap-2">
                <Select
                  value={groupResultStatus}
                  onValueChange={(v) => {
                    setGroupResultStatus(v as BetStatus);
                    setApplyAllConfirm(false);
                  }}
                >
                  <SelectTrigger className="h-9 bg-white border-slate-300 text-slate-900 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-slate-200 text-slate-900">
                    {sortedStatuses
                      .filter((s) => s !== "pendente")
                      .map((s) => (
                        <SelectItem key={s} value={s}>
                          {STATUS_MARK[s]} {STATUS_LABEL[s]}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <Button
                  variant={applyAllConfirm ? "default" : "outline"}
                  size="sm"
                  className={
                    applyAllConfirm
                      ? "bg-amber-600 hover:bg-amber-700 text-white whitespace-nowrap"
                      : "border-slate-300 text-slate-700 whitespace-nowrap"
                  }
                  onClick={() => {
                    if (!applyAllConfirm) {
                      setApplyAllConfirm(true);
                      return;
                    }
                    setGroupStatuses((prev) =>
                      Object.fromEntries(
                        Object.keys(prev).map((id) => [id, groupResultStatus]),
                      ),
                    );
                    setApplyAllConfirm(false);
                  }}
                >
                  {applyAllConfirm ? "Confirmar para todas" : "Aplicar a todas"}
                </Button>
              </div>
              {applyAllConfirm && (
                <p className="mt-1.5 text-[11px] text-amber-700">
                  Clique novamente para confirmar {STATUS_LABEL[groupResultStatus]} em todas as{" "}
                  {groupResult?.bets.length} pendentes.
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <Button
                variant="outline"
                className="border-slate-200 text-slate-700 hover:bg-slate-50"
                onClick={() => setGroupResult(null)}
              >
                Cancelar
              </Button>
              <Button
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                onClick={handleGroupResult}
                disabled={groupSaving}
              >
                {groupSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirmar alteração
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <BetDialog
        open={open}
        onOpenChange={setOpen}
        bet={editing}
        tipsters={tipsters}
        bookmakers={bookmakers}
        sports={sports}
        bankrolls={bankrolls}
      />
    </div>
  );
}
