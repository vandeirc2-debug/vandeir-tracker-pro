import { BadgeCheck, Copy, RefreshCw, ScanLine, Send, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTelegramActions, useTelegramLink, useTelegramWebhookReconnect } from "@/lib/queries";

export const TELEGRAM_BOT = "Nougat32_3_bot";

export function TelegramCard() {
  const { data: link, isLoading } = useTelegramLink();
  const { regenerate, unlink } = useTelegramActions();
  const reconnect = useTelegramWebhookReconnect();
  const linked = !!link?.chat_id;

  return (
    <Card className="overflow-hidden border-slate-200 shadow-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-slate-900">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-100 text-sky-700"><Send className="h-4 w-4" /></span>
          Bot do Telegram
        </CardTitle>
        <CardDescription>
          Envie a print da aposta no Telegram e ela é planilhada automaticamente. Depois marque
          Green, Red, Void ou Anulada pelos botões da própria mensagem.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3 text-xs text-emerald-900 sm:grid-cols-2">
          <p className="flex items-center gap-2 font-medium"><ScanLine className="h-4 w-4 text-emerald-600" /> Leitura em duas etapas</p>
          <p className="flex items-center gap-2 font-medium"><BadgeCheck className="h-4 w-4 text-emerald-600" /> Confere esporte, data e valores</p>
        </div>
        <div className="rounded-md border border-border bg-muted/40 p-4 text-sm">
          <p className="font-semibold">
            Status:{" "}
            <span className={linked ? "text-success" : "text-warning"}>
              {isLoading ? "carregando…" : linked ? "vinculado" : "aguardando vinculação"}
            </span>
          </p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-muted-foreground">
            <li>
              Abra o bot{" "}
              <a
                className="font-medium text-primary underline"
                href={`https://t.me/${TELEGRAM_BOT}`}
                target="_blank"
                rel="noreferrer"
              >
                @{TELEGRAM_BOT}
              </a>
            </li>
            <li>
              Envie{" "}
              <code className="rounded bg-background px-1">/vincular {link?.code ?? "…"}</code>
            </li>
            <li>Mande a print da aposta — pronto!</li>
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">
            {link?.expires_at
              ? new Date(link.expires_at).getTime() > Date.now()
                ? `Código válido até ${new Date(link.expires_at).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}.`
                : "Código expirado — gere um novo abaixo."
              : "Por segurança, cada código vale 30 minutos e só pode ser usado em um chat."}
          </p>
        </div>


        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-md border border-border px-3 py-2 font-mono text-sm tracking-widest">
            {link?.code ?? "········"}
          </code>
          <Button
            variant="outline"
            onClick={async () => {
              if (!link) return;
              await navigator.clipboard.writeText(`/vincular ${link.code}`);
              toast.success("Comando copiado.");
            }}
          >
            <Copy className="mr-2 h-4 w-4" /> Copiar comando
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              await regenerate.mutateAsync();
              toast.success("Novo código gerado.");
            }}
            disabled={regenerate.isPending}
          >
            <RefreshCw className="mr-2 h-4 w-4" /> Novo código
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              try {
                await reconnect.mutateAsync();
                toast.success("Bot reconectado a esta versão do site.");
              } catch (error: any) {
                if (!error?.silent) {
                  toast.error(error instanceof Error ? error.message : "Não consegui reconectar o bot.");
                }
              }
            }}
            disabled={reconnect.isPending}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            {reconnect.isPending ? "Reconectando…" : "Reconectar bot"}
          </Button>
          {linked && (
            <Button
              variant="ghost"
              onClick={async () => {
                await unlink.mutateAsync();
                toast.success("Telegram desvinculado.");
              }}
              disabled={unlink.isPending}
            >
              <Unlink className="mr-2 h-4 w-4" /> Desvincular
            </Button>
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          No chat você também pode digitar <b>green</b>, <b>red</b>, <b>void</b>, <b>anulada</b>,
          <b> meio green</b> ou <b>meio red</b> para atualizar a última aposta, e <b>/ultimas</b>{" "}
          para listar as apostas recentes com botões de resultado.
        </p>
        <p className="text-xs text-muted-foreground">
          Se o Telegram estiver respondendo com uma versão antiga do bot, use <b>Reconectar bot</b> depois de
          publicar o site.
        </p>
      </CardContent>
    </Card>
  );
}
