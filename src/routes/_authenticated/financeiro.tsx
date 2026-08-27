import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowUpFromLine,
  Building2,
  Calculator,
  CalendarClock,
  Plus,
  TrendingDown,
  TrendingUp,
  Trash2,
  Wallet,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { computeStats, formatCurrency } from "@/lib/bets";
import {
  type FinancialTransactionKind,
  useBets,
  useDeleteLookup,
  useFinancialTransactions,
  useLookup,
  useProfile,
  useSaveFinancialTransaction,
  useSaveLookup,
} from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/financeiro")({
  head: () => ({
    meta: [
      { title: "Controle de saldo — Vandeir Tracker Pro" },
      { name: "description", content: "Depósitos, saques, ajustes e saldo por casa de aposta." },
    ],
  }),
  component: FinanceiroPage,
});

const KIND_COPY: Record<FinancialTransactionKind, { label: string; verb: string }> = {
  deposito: { label: "Depósito", verb: "Registrar depósito" },
  saque: { label: "Saque", verb: "Registrar saque" },
  ajuste: { label: "Ajuste", verb: "Ajustar saldo" },
};

function dateLabel(date: string) {
  return date.split("-").reverse().join("/");
}

function FinanceiroPage() {
  const { data: bets = [] } = useBets();
  const { data: bookmakers = [] } = useLookup("bookmakers");
  const { data: profile } = useProfile();
  const { data: financialTransactions = [] } = useFinancialTransactions();
  const saveTransaction = useSaveFinancialTransaction();
  const saveHouse = useSaveLookup("bookmakers");
  const removeHouse = useDeleteLookup("bookmakers");
  const currency = profile?.currency ?? "BRL";

  const [transactionKind, setTransactionKind] = useState<FinancialTransactionKind>("deposito");
  const [transactionOpen, setTransactionOpen] = useState(false);
  const [bookmakerId, setBookmakerId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [transactionDate, setTransactionDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [newHouseName, setNewHouseName] = useState("");
  const [houseOpen, setHouseOpen] = useState(false);

  const stats = useMemo(() => computeStats(bets), [bets]);
  const movementsTotal = useMemo(
    () => financialTransactions.reduce((sum, transaction) => sum + transaction.amount, 0),
    [financialTransactions],
  );
  const totalDeposited = useMemo(
    () =>
      Number(profile?.initial_bankroll ?? 0) +
      financialTransactions
        .filter((item) => item.kind === "deposito")
        .reduce((sum, item) => sum + item.amount, 0),
    [financialTransactions, profile?.initial_bankroll],
  );
  const totalWithdrawn = useMemo(
    () =>
      Math.abs(
        financialTransactions
          .filter((item) => item.kind === "saque")
          .reduce((sum, item) => sum + item.amount, 0),
      ),
    [financialTransactions],
  );
  const currentBalance = Number(profile?.initial_bankroll ?? 0) + movementsTotal + stats.profit;

  const pendingBets = useMemo(
    () =>
      bets
        .filter((bet) => bet.status === "pendente")
        .reduce((sum, bet) => sum + bet.stake, 0),
    [bets],
  );


  const balancesByBookmaker = useMemo(() => {
    return bookmakers
      .map((bookmaker) => {
        const manualBalance = financialTransactions
          .filter((transaction) => transaction.bookmaker_id === bookmaker.id)
          .reduce((sum, transaction) => sum + transaction.amount, 0);
        const houseBets = bets.filter((bet) => bet.bookmaker_id === bookmaker.id);
        const houseStats = computeStats(houseBets);
        return {
          ...bookmaker,
          manualBalance,
          profit: houseStats.profit,
          bets: houseStats.total,
          balance: manualBalance + houseStats.profit,
        };
      })
      .sort((a, b) => b.balance - a.balance);
  }, [bets, bookmakers, financialTransactions]);

  const ledger = useMemo(() => {
    const manual = financialTransactions.map((transaction) => ({
      id: transaction.id,
      date: transaction.transaction_date,
      house:
        bookmakers.find((bookmaker) => bookmaker.id === transaction.bookmaker_id)?.name ??
        "Casa removida",
      description: transaction.description || KIND_COPY[transaction.kind].label,
      kind: KIND_COPY[transaction.kind].label,
      value: transaction.amount,
    }));
    const outcomes = bets
      .filter((bet) => bet.profit !== 0)
      .map((bet) => ({
        id: `bet-${bet.id}`,
        date: bet.bet_date,
        house:
          bookmakers.find((bookmaker) => bookmaker.id === bet.bookmaker_id)?.name ??
          "Não informada",
        description: bet.entry,
        kind: "Resultado de aposta",
        value: bet.profit,
      }));
    return [...manual, ...outcomes].sort((a, b) => b.date.localeCompare(a.date));
  }, [bets, bookmakers, financialTransactions]);

  function openTransaction(kind: FinancialTransactionKind) {
    setTransactionKind(kind);
    setBookmakerId(bookmakers[0]?.id ?? "");
    setAmount("");
    setDescription("");
    setTransactionDate(new Date().toISOString().slice(0, 10));
    setTransactionOpen(true);
  }

  async function handleSaveTransaction() {
    const rawAmount = Number(amount.replace(",", "."));
    if (!bookmakerId) {
      toast.error("Selecione a casa de aposta.");
      return;
    }
    if (!Number.isFinite(rawAmount) || rawAmount === 0) {
      toast.error("Informe um valor diferente de zero.");
      return;
    }
    const signedAmount = transactionKind === "saque" ? -Math.abs(rawAmount) : rawAmount;
    try {
      await saveTransaction.mutateAsync({
        bookmaker_id: bookmakerId,
        kind: transactionKind,
        amount: signedAmount,
        description: description.trim() || null,
        transaction_date: transactionDate,
      });
      toast.success(`${KIND_COPY[transactionKind].label} registrado com sucesso.`);
      setTransactionOpen(false);
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  async function handleAddHouse() {
    if (!newHouseName.trim()) return;
    try {
      await saveHouse.mutateAsync({ name: newHouseName.trim() });
      setNewHouseName("");
      setHouseOpen(false);
      toast.success("Casa de aposta adicionada.");
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  const cards = [
    {
      label: "Total depositado",
      value: totalDeposited,
      note: "saldo inicial + depósitos",
      icon: TrendingUp,
      border: "border-l-blue-500",
      tone: "bg-blue-500/10 text-blue-600",
    },
    {
      label: "Total sacado",
      value: totalWithdrawn,
      note: "saques registrados",
      icon: TrendingDown,
      border: "border-l-red-500",
      tone: "bg-red-500/10 text-red-600",
    },
    {
      label: "Resultado de apostas",
      value: stats.profit,
      note: `${stats.resolved} apostas concluídas`,
      icon: WalletCards,
      border: "border-l-purple-500",
      tone: "bg-purple-500/10 text-purple-600",
    },
    {
      label: "Saldo atual",
      value: currentBalance,
      note: "disponível na operação",
      icon: Wallet,
      border: "border-l-emerald-500",
      tone: "bg-emerald-500/10 text-emerald-600",
    },
    {
      label: "Pendente",
      value: pendingBets,
      note: pendingBets > 0 ? "aguardando resultado" : "nenhuma aposta pendente",
      icon: CalendarClock,
      border: "border-l-orange-500",
      tone: "bg-orange-500/10 text-orange-600",
      pending: true,
    },
  ];

  return (
    <div className="kt-page min-h-[calc(100vh-4rem)] space-y-6 rounded-xl p-4 sm:p-8">
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="kt-eyebrow">Controle financeiro</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Controle de saldo
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Acompanhe entradas, saídas e o saldo disponível em cada casa.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="kt-primary font-bold" onClick={() => openTransaction("deposito")}>
            <Plus /> Registrar depósito
          </Button>
          <Button
            variant="outline"
            className="kt-outline bg-white font-semibold dark:bg-transparent"
            onClick={() => openTransaction("saque")}
          >
            <ArrowUpFromLine /> Registrar saque
          </Button>
          <Button
            variant="outline"
            className="kt-outline bg-white font-semibold dark:bg-transparent"
            onClick={() => openTransaction("ajuste")}
          >
            <Calculator /> Ajustar saldo
          </Button>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => {
          const isPending = "pending" in card && card.pending;
          const borderTone = isPending
            ? "border-l-orange-500"
            : card.label === "Total depositado"
              ? "border-l-emerald-500"
              : card.label === "Total sacado"
                ? "border-l-orange-500"
                : card.label === "Resultado de apostas"
                  ? card.value < 0
                    ? "border-l-red-500"
                    : "border-l-emerald-500"
                  : "border-l-lime-500";

          return (
            <Card
              key={card.label}
              className={`kt-card border border-slate-200 border-l-4 ${borderTone} bg-white shadow-sm dark:border-emerald-900 dark:bg-[#03271c]`}
            >
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {card.label}
                  </span>
                  <span className={`grid h-9 w-9 place-items-center rounded-xl ${card.tone}`}>
                    <card.icon className="h-4 w-4" />
                  </span>
                </div>
                <p
                  className={`mt-4 text-2xl font-bold ${
                    isPending
                      ? "text-orange-500"
                      : card.value < 0
                        ? "text-red-500"
                        : "text-slate-900 dark:text-white"
                  }`}
                >
                  {formatCurrency(card.value, currency)}
                </p>
                <p className="mt-1 text-xs text-slate-500">{card.note}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="kt-card border bg-white dark:bg-[#03271c]">
        <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg font-bold text-slate-900">
              Saldo por casa de aposta
            </CardTitle>
            <CardDescription className="text-slate-500">
              Depósitos, saques e resultados calculados em reais.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            className="kt-outline bg-white font-semibold dark:bg-transparent"
            onClick={() => setHouseOpen(true)}
          >
            <Building2 /> Adicionar casa
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto pt-4">
          {balancesByBookmaker.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Cadastre uma casa para começar a controlar seus saldos.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-200 hover:bg-transparent">
                  <TableHead>Casa de aposta</TableHead>
                  <TableHead className="text-right">Apostas</TableHead>
                  <TableHead className="text-right">Movimentações</TableHead>
                  <TableHead className="text-right">Resultado</TableHead>
                  <TableHead className="text-right">Saldo atual</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {balancesByBookmaker.map((row) => (
                  <TableRow key={row.id} className="border-slate-100 hover:bg-emerald-50/30">
                    <TableCell className="font-semibold text-slate-900">{row.name}</TableCell>
                    <TableCell className="text-right text-slate-600">{row.bets}</TableCell>
                    <TableCell
                      className={`text-right font-medium ${row.manualBalance < 0 ? "text-red-500" : "text-slate-700"}`}
                    >
                      {formatCurrency(row.manualBalance, currency)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-medium ${row.profit < 0 ? "text-red-500" : "text-emerald-600"}`}
                    >
                      {formatCurrency(row.profit, currency)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-bold ${row.balance < 0 ? "text-red-500" : "text-emerald-600"}`}
                    >
                      {formatCurrency(row.balance, currency)}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Excluir casa"
                        onClick={() => removeHouse.mutate(row.id)}
                      >
                        <Trash2 />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="kt-card border bg-white dark:bg-[#03271c]">
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="text-lg font-bold text-slate-900">
            Histórico de movimentações
          </CardTitle>
          <CardDescription className="text-slate-500">
            Lançamentos manuais e resultados efetivados das suas apostas.
          </CardDescription>
        </CardHeader>
        <CardContent className="max-h-[430px] overflow-auto pt-4">
          {ledger.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nenhuma movimentação registrada.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-200 hover:bg-transparent">
                  <TableHead>Data</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Casa</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledger.map((row) => (
                  <TableRow key={row.id} className="border-slate-100">
                    <TableCell className="text-slate-600">{dateLabel(row.date)}</TableCell>
                    <TableCell className="font-medium text-slate-700">{row.kind}</TableCell>
                    <TableCell className="text-slate-600">{row.house}</TableCell>
                    <TableCell className="max-w-[340px] truncate text-slate-900">
                      {row.description}
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${row.value < 0 ? "text-red-500" : "text-emerald-600"}`}
                    >
                      {formatCurrency(row.value, currency)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={transactionOpen} onOpenChange={setTransactionOpen}>
        <DialogContent className="kt-card border bg-white text-slate-900 dark:bg-[#03271c] sm:max-w-md">
          <DialogHeader>
            <p className="kt-eyebrow">Movimentação manual</p>
            <DialogTitle className="text-xl">{KIND_COPY[transactionKind].verb}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-2">
              <Label>Casa de aposta</Label>
              <Select value={bookmakerId} onValueChange={setBookmakerId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a casa" />
                </SelectTrigger>
                <SelectContent>
                  {bookmakers.map((house) => (
                    <SelectItem value={house.id} key={house.id}>
                      {house.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="finance-amount">Valor (R$)</Label>
              <Input
                id="finance-amount"
                type="number"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder={transactionKind === "ajuste" ? "Use negativo para reduzir" : "0,00"}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="finance-date">Data</Label>
              <Input
                id="finance-date"
                type="date"
                value={transactionDate}
                onChange={(event) => setTransactionDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="finance-description">
                Observação <span className="text-slate-400">(opcional)</span>
              </Label>
              <Input
                id="finance-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Ex.: recarga via PIX"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransactionOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="kt-primary font-bold"
              disabled={saveTransaction.isPending || bookmakers.length === 0}
              onClick={handleSaveTransaction}
            >
              Salvar lançamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={houseOpen} onOpenChange={setHouseOpen}>
        <DialogContent className="kt-card border bg-white text-slate-900 dark:bg-[#03271c] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Adicionar casa de aposta</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-3">
            <Label htmlFor="house-name">Nome da casa</Label>
            <Input
              id="house-name"
              value={newHouseName}
              onChange={(event) => setNewHouseName(event.target.value)}
              placeholder="Ex.: Betano"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHouseOpen(false)}>
              Cancelar
            </Button>
            <Button className="kt-primary font-bold" onClick={handleAddHouse}>
              Adicionar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
