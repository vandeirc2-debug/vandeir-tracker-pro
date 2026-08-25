import { useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  Inbox,
  Loader2,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useTelegramJobRetry,
  useTelegramJobs,
  useTelegramLink,
  type TelegramJob,
} from "@/lib/queries";

const STALE_MINUTES = 120;

const STATUS_META: Record<string, { label: string; mark: string; tone: string }> = {
  pending: { label: "Na fila", mark: "⏳", tone: "border-amber-200 bg-amber-50 text-amber-700" },
  processing: { label: "Lendo", mark: "🔎", tone: "border-sky-200 bg-sky-50 text-sky-700" },
  done: { label: "Processada", mark: "✓", tone: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  error: { label: "Falhou", mark: "✕", tone: "border-red-200 bg-red-50 text-red-700" },
  retried: { label: "Reenviada", mark: "↺", tone: "border-slate-200 bg-slate-50 text-slate-600" },
};

function meta(status: string) {
  return (
    STATUS_META[status] ?? {
      label: status,
      mark: "•",
      tone: "border-slate-200 bg-slate-50 text-slate-600",
    }
  );
}

function fullTime(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function relative(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "agora mesmo";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  return `há ${Math.round(hours / 24)} d`;
}

function Metric({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/40">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-zinc-100" title={value}>
        {value}
      </p>
      {hint ? (
        <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400" title={hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TelegramMonitor() {
  const { data: link } = useTelegramLink();
  const { data: jobs = [], isLoading, refetch, isFetching } = useTelegramJobs(30);
  const retry = useTelegramJobRetry();
  const linked = !!link?.chat_id;

  const summary = useMemo(() => {
    const queue = jobs.filter((j) => j.status === "pending" || j.status === "processing");
    const lastReceived = jobs[0] ?? null;
    const lastProcessed = jobs.find((j) => j.status === "done") ?? null;
    const errors = jobs.filter((j) => j.status === "error");
    const lastActivity = lastReceived?.created_at ?? null;
    const staleMinutes = lastActivity
      ? Math.round((Date.now() - new Date(lastActivity).getTime()) / 60000)
      : null;
    return { queue, lastReceived, lastProcessed, errors, staleMinutes };
  }, [jobs]);

  const stale =
    linked && summary.staleMinutes !== null && summary.staleMinutes > STALE_MINUTES;

  const onRetry = async (job: TelegramJob) => {
    try {
      await retry.mutateAsync(job.id);
      toast.success("Reprocessamento enviado. Acompanhe no histórico.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não consegui reprocessar.");
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-zinc-100">
          <History className="h-4 w-4" /> Central de acompanhamento
        </h3>
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className={
              linked
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-700"
            }
          >
            {linked ? "✓ Conectado" : "⏳ Aguardando vínculo"}
          </Badge>
          <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>
      </div>

      {stale && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            O bot não processa mensagens {relative(summary.lastReceived!.created_at)}. Se você enviou
            prints nesse período, use “Reconectar bot” acima e envie novamente.
          </span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          icon={Inbox}
          label="Última mensagem"
          value={summary.lastReceived ? relative(summary.lastReceived.created_at) : "—"}
          hint={summary.lastReceived ? fullTime(summary.lastReceived.created_at) : "nenhuma print ainda"}
        />
        <Metric
          icon={CheckCircle2}
          label="Última aposta processada"
          value={summary.lastProcessed ? relative(summary.lastProcessed.updated_at) : "—"}
          hint={
            summary.lastProcessed?.caption?.split(/\r?\n/).join(" / ") ??
            (summary.lastProcessed ? "registrada com sucesso" : "nenhuma ainda")
          }
        />
        <Metric
          icon={Clock}
          label="Na fila"
          value={String(summary.queue.length)}
          hint={summary.queue.length ? "aguardando leitura" : "fila vazia"}
        />
        <Metric
          icon={AlertTriangle}
          label="Erros recentes"
          value={String(summary.errors.length)}
          hint={summary.errors[0]?.error ?? "sem falhas de leitura"}
        />
      </div>

      {summary.errors.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
            Falhas de leitura
          </p>
          {summary.errors.slice(0, 4).map((job) => (
            <div
              key={job.id}
              className="flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-900 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-semibold">✕ {fullTime(job.created_at)}</p>
                <p className="truncate" title={job.error ?? ""}>
                  {job.error ?? "erro desconhecido"}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 border-red-300 bg-white text-red-700 hover:bg-red-100"
                onClick={() => onRetry(job)}
                disabled={retry.isPending}
              >
                {retry.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                Tentar novamente
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
          Histórico do bot
        </p>
        {isLoading && <p className="text-xs text-slate-500">Carregando histórico…</p>}
        {!isLoading && jobs.length === 0 && (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Nenhuma ação registrada ainda. Envie a primeira print no Telegram.
          </p>
        )}
        {jobs.length > 0 && (
          <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {jobs.slice(0, 12).map((job) => {
              const m = meta(job.status);
              return (
                <li
                  key={job.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/40"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Badge variant="outline" className={`${m.tone} shrink-0 font-semibold`}>
                      {m.mark} {m.label}
                    </Badge>
                    <span
                      className="truncate text-slate-600 dark:text-zinc-300"
                      title={job.caption ?? job.error ?? ""}
                    >
                      {job.caption?.split(/\r?\n/).join(" / ") ?? job.error ?? "print recebida"}
                    </span>
                  </span>
                  <span className="shrink-0 text-slate-400">{fullTime(job.created_at)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
