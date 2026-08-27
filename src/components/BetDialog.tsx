import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { NameCombobox } from "@/components/NameCombobox";
import { BetImageScan, type ScannedBet } from "@/components/BetImageScan";
import { STATUS_LABEL, STATUS_LIST, type Bet, type BetStatus, type NamedRow } from "@/lib/bets";
import { useCreateLookup, useSaveBet } from "@/lib/queries";

function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/**
 * Resolve a odd final do bilhete. Quando o valor vem como texto com odd
 * antiga riscada e seta (ex.: "1.60 » 1.75"), usa o último valor (o atual).
 * Retorna null quando não há odd confiável — nunca cai no padrão do formulário.
 */
function resolveFinalOdd(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 1 ? raw : null;
  const text = String(raw).replace(/,/g, ".");
  const numbers = text.match(/\d+(?:\.\d+)?/g);
  if (!numbers?.length) return null;
  const last = Number(numbers[numbers.length - 1]);
  return Number.isFinite(last) && last > 1 ? last : null;
}

function fmtOdd(value: number | null | undefined): string {
  return value == null ? "—" : value.toFixed(2).replace(".", ",");
}

function fmtBrl(value: number | null | undefined): string {
  return value == null
    ? "—"
    : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const NONE = "__none__";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bet?: Bet | null;
  tipsters: NamedRow[];
  bookmakers: NamedRow[];
  sports: NamedRow[];
  bankrolls: NamedRow[];
};

type FormState = {
  bet_date: string;
  tipster_id: string;
  bookmaker_id: string;
  sport_id: string;
  bankroll_id: string;
  competition: string;
  entry: string;
  market: string;
  odd: string;
  stake: string;
  status: BetStatus;
  profit: string;
  notes: string;
};

function emptyForm(): FormState {
  return {
    bet_date: new Date().toISOString().slice(0, 10),
    tipster_id: NONE,
    bookmaker_id: NONE,
    sport_id: NONE,
    bankroll_id: NONE,
    competition: "",
    entry: "",
    market: "",
    odd: "",
    stake: "",
    status: "pendente",
    profit: "",
    notes: "",
  };
}

export function BetDialog({
  open,
  onOpenChange,
  bet,
  tipsters,
  bookmakers,
  sports,
  bankrolls,
}: Props) {
  const [form, setForm] = useState<FormState>(emptyForm());
  const [boost, setBoost] = useState<ScannedBet | null>(null);
  const save = useSaveBet();
  const createTipster = useCreateLookup("tipsters");
  const createBookmaker = useCreateLookup("bookmakers");
  const createSport = useCreateLookup("sports");
  const createBankroll = useCreateLookup("bankrolls");

  useEffect(() => {
    if (!open) return;
    setBoost(null);
    setForm(
      bet
        ? {
            bet_date: bet.bet_date,
            tipster_id: bet.tipster_id ?? NONE,
            bookmaker_id: bet.bookmaker_id ?? NONE,
            sport_id: bet.sport_id ?? NONE,
            bankroll_id: bet.bankroll_id ?? NONE,
            competition: bet.competition ?? "",
            entry: bet.entry,
            market: bet.market ?? "",
            odd: String(bet.odd),
            stake: String(bet.stake),
            status: bet.status,
            profit: String(bet.profit),
            notes: bet.notes ?? "",
          }
        : emptyForm(),
    );
  }, [open, bet]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function applyScan(scanned: ScannedBet) {
    const finalOdd = resolveFinalOdd(scanned.odd);
    setBoost(scanned);
    setForm((previous) => {
      const next = { ...previous };
      if (scanned.bet_date && /^\d{4}-\d{2}-\d{2}$/.test(scanned.bet_date)) {
        next.bet_date = scanned.bet_date;
      }
      if (scanned.entry) next.entry = String(scanned.entry);
      if (scanned.competition) next.competition = String(scanned.competition);
      if (scanned.market) next.market = String(scanned.market);
      if (scanned.sport) {
        const match = sports.find((item) => normalizeName(item.name) === normalizeName(String(scanned.sport)));
        if (match) next.sport_id = match.id;
      }
      next.odd = finalOdd === null ? "" : String(finalOdd);
      if (scanned.stake !== null && scanned.stake !== undefined && Number(scanned.stake) >= 0) {
        next.stake = String(scanned.stake);
      }
      if (scanned.status) {
        const status = normalizeName(String(scanned.status)) as BetStatus;
        if ((STATUS_LIST as readonly string[]).includes(status)) next.status = status;
      }
      return next;
    });
    if (finalOdd === null) {
      toast.warning("Não consegui identificar a odd com segurança. Preencha a odd manualmente.");
    }
    if (scanned.needs_review) {
      toast.warning(
        scanned.review_warnings?.[0] ??
          "Revise a odd: a promoção do print não pôde ser confirmada com segurança.",
      );
    }
  }




  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.entry.trim()) {
      toast.error("Informe a descrição da aposta.");
      return;
    }
    if (!(Number(form.odd) >= 1)) {
      toast.error("Informe uma odd válida.");
      return;
    }
    if (Number(form.stake) < 0 || !form.stake) {
      toast.error("Informe o valor apostado.");
      return;
    }
    try {
      await save.mutateAsync({
        id: bet?.id,
        bet_date: form.bet_date,
        tipster_id: form.tipster_id === NONE ? null : form.tipster_id,
        bookmaker_id: form.bookmaker_id === NONE ? null : form.bookmaker_id,
        sport_id: form.sport_id === NONE ? null : form.sport_id,
        bankroll_id: form.bankroll_id === NONE ? null : form.bankroll_id,
        competition: form.competition.trim() || null,
        entry: form.entry.trim(),
        market: form.market.trim() || null,
        odd: Number(form.odd),
        stake: Number(form.stake),
        status: form.status,
        profit: form.status === "cashout" ? Number(form.profit) || 0 : 0,
        notes: form.notes.trim() || null,
      });
      toast.success(bet ? "Aposta atualizada." : "Aposta registrada com sucesso.");
      onOpenChange(false);
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="kt-card max-h-[92vh] overflow-y-auto border bg-white text-slate-900 dark:bg-[#03271c] sm:max-w-4xl">
        <DialogHeader className="rounded-xl border border-emerald-700/40 kt-gradient-panel px-5 py-4 text-left">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/25">
              <ReceiptText className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-extrabold tracking-[0.14em]">
                REGISTRO DE APOSTA MANUAL
              </p>
              <DialogTitle className="mt-1 text-xl font-bold">
                {bet ? "Editar aposta" : "Registre só o necessário."}
              </DialogTitle>
              <p className="mt-1 text-xs font-medium">
                Data, descrição, odd e valor são o essencial. Os demais campos são opcionais.
              </p>
            </div>
          </div>
        </DialogHeader>

        <form className="grid gap-x-4 gap-y-4 pt-1 sm:grid-cols-2" onSubmit={submit}>
          {!bet && <BetImageScan onScanned={applyScan} />}
          {boost && (boost.boost_label || boost.boost_percent || boost.boost_amount) && (
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm sm:col-span-2">
              <p className="kt-eyebrow mb-2">{boost.boost_label ?? "Promoção de odds detectada"}</p>
              <div className="grid gap-1 sm:grid-cols-2">
                <span className="text-muted-foreground">
                  Odd base: <strong className="text-foreground">{fmtOdd(boost.odd_base)}</strong>
                </span>
                <span className="text-muted-foreground">
                  Aumento:{" "}
                  <strong className="text-foreground">
                    {boost.boost_percent != null ? `${boost.boost_percent}%` : "—"}
                    {boost.boost_amount != null ? ` / ${fmtBrl(boost.boost_amount)}` : ""}
                  </strong>
                </span>
                <span className="text-muted-foreground">
                  Retorno potencial:{" "}
                  <strong className="text-foreground">{fmtBrl(boost.potential_return)}</strong>
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-300">
                  Odd efetiva a registrar: {fmtOdd(resolveFinalOdd(boost.odd))}
                </span>
              </div>
              {boost.needs_review && (
                <p className="mt-2 text-xs font-semibold text-amber-600 dark:text-amber-300">
                  {boost.review_warnings?.[0] ??
                    "Revise manualmente: não confirmei a regra desta promoção."}
                </p>
              )}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="bet-date" className="kt-eyebrow">
              Data da aposta
            </Label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
              <Input
                id="bet-date"
                type="date"
                value={form.bet_date}
                onChange={(event) => set("bet_date", event.target.value)}
                className="border-emerald-900/25 pl-9"
              />
            </div>
          </div>
          <NameCombobox
            label="Casa de aposta"
            placeholder="Ex.: Bet365"
            items={bookmakers}
            value={form.bookmaker_id === NONE ? null : form.bookmaker_id}
            onChange={(id) => set("bookmaker_id", id ?? NONE)}
            onCreate={(name) => createBookmaker.mutateAsync(name)}
            emptyLabel="Não informada"
          />

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="bet-entry" className="kt-eyebrow">
              Descrição da aposta
            </Label>
            <Input
              id="bet-entry"
              value={form.entry}
              onChange={(event) => set("entry", event.target.value)}
              placeholder="Ex.: Flamengo x Palmeiras — Flamengo vence"
              className="border-emerald-900/25"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bet-competition" className="kt-eyebrow">
              Competição <span className="normal-case text-slate-400">(opcional)</span>
            </Label>
            <Input
              id="bet-competition"
              value={form.competition}
              onChange={(event) => set("competition", event.target.value)}
              placeholder="Ex.: Brasileirão Série A"
              className="border-emerald-900/25"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bet-market" className="kt-eyebrow">
              Mercado <span className="normal-case text-slate-400">(opcional)</span>
            </Label>
            <Input
              id="bet-market"
              value={form.market}
              onChange={(event) => set("market", event.target.value)}
              placeholder="Ex.: Vencedor da partida"
              className="border-emerald-900/25"
            />
          </div>

          <NameCombobox
            label="Esporte"
            placeholder="Ex.: Futebol"
            items={sports}
            value={form.sport_id === NONE ? null : form.sport_id}
            onChange={(id) => set("sport_id", id ?? NONE)}
            onCreate={(name) => createSport.mutateAsync(name)}
            emptyLabel="Não informado"
          />
          <NameCombobox
            label="Tipster"
            placeholder="Digite para buscar ou criar"
            items={tipsters}
            value={form.tipster_id === NONE ? null : form.tipster_id}
            onChange={(id) => set("tipster_id", id ?? NONE)}
            onCreate={(name) => createTipster.mutateAsync(name)}
            emptyLabel="Aposta própria"
          />
          <NameCombobox
            label="Banca"
            placeholder="Ex.: Banca principal"
            items={bankrolls}
            value={form.bankroll_id === NONE ? null : form.bankroll_id}
            onChange={(id) => set("bankroll_id", id ?? NONE)}
            onCreate={(name) => createBankroll.mutateAsync(name)}
            emptyLabel="Banca padrão"
          />
          <div className="space-y-1.5">
            <Label htmlFor="bet-status" className="kt-eyebrow">
              Status inicial
            </Label>
            <Select
              value={form.status}
              onValueChange={(value) => set("status", value as BetStatus)}
            >
              <SelectTrigger
                id="bet-status"
                className="border-emerald-900/25 bg-white text-slate-950 data-[state=open]:bg-white"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-slate-200 bg-white text-slate-900 shadow-lg">
                {STATUS_LIST.map((status) => (
                  <SelectItem
                    key={status}
                    value={status}
                    className="text-slate-900 focus:bg-slate-100 focus:text-slate-900"
                  >
                    {STATUS_LABEL[status]}
                  </SelectItem>
                ))}
              </SelectContent>

            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bet-odd" className="kt-eyebrow">
              Odd
            </Label>
            <Input
              id="bet-odd"
              type="number"
              min="1"
              step="0.01"
              value={form.odd}
              onChange={(event) => set("odd", event.target.value)}
              placeholder="2,00"
              className="border-emerald-900/25"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bet-stake" className="kt-eyebrow">
              Valor apostado (R$)
            </Label>
            <Input
              id="bet-stake"
              type="number"
              min="0"
              step="0.01"
              value={form.stake}
              onChange={(event) => set("stake", event.target.value)}
              placeholder="0,00"
              className="border-emerald-900/25"
            />
          </div>
          {form.status === "cashout" && (
            <div className="space-y-1.5">
              <Label htmlFor="bet-cashout" className="kt-eyebrow">
                Resultado do cashout (R$)
              </Label>
              <Input
                id="bet-cashout"
                type="number"
                step="0.01"
                value={form.profit}
                onChange={(event) => set("profit", event.target.value)}
                placeholder="0,00"
                className="border-emerald-900/25"
              />
            </div>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="bet-notes" className="kt-eyebrow">
              Observações <span className="normal-case text-slate-400">(opcional)</span>
            </Label>
            <Textarea
              id="bet-notes"
              value={form.notes}
              onChange={(event) => set("notes", event.target.value)}
              rows={2}
              placeholder="Informações adicionais sobre a entrada"
              className="border-emerald-900/25"
            />
          </div>

          <DialogFooter className="mt-2 border-t border-emerald-900/10 pt-4 sm:col-span-2">
            <Button
              type="button"
              variant="outline"
              className="kt-outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" className="kt-primary font-extrabold" disabled={save.isPending}>
              <CheckCircle2 /> {bet ? "Salvar alterações" : "Salvar aposta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
