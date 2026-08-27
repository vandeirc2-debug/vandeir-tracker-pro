import { useEffect, useState } from "react";
import { Chrome, Copy, Download, KeyRound, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";

type ExtensionSession = {
  id: string;
  label: string | null;
  created_at: string;
  expires_at: string;
};

function formatDate(value: string): string {
  return new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export function ExtensionCard() {
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sessions, setSessions] = useState<ExtensionSession[]>([]);

  async function loadSessions() {
    const { data } = await supabase
      .from("extension_sessions")
      .select("id, label, created_at, expires_at")
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });
    setSessions((data as ExtensionSession[] | null) ?? []);
  }

  useEffect(() => {
    void loadSessions();
  }, []);

  async function generate() {
    setLoading(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Sua sessão expirou. Entre novamente.");

      const response = await fetch("/api/extension/pairing-code", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await response.json()) as {
        code?: string;
        expiresAt?: string;
        error?: string;
      };
      if (!response.ok || !payload.code)
        throw new Error(payload.error ?? "Não consegui gerar o código.");

      setCode(payload.code);
      setExpiresAt(payload.expiresAt ?? null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function download() {
    fetch("/vandeir-tracker-extension.zip")
      .then((res) => {
        if (!res.ok) throw new Error(`Falha no download: ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "vandeir-tracker-extension.zip";
        a.click();
        URL.revokeObjectURL(a.href);
      })
      .catch((error: unknown) => toast.error((error as Error).message));
  }

  async function revoke(id: string) {
    const { error } = await supabase
      .from("extension_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      toast.error("Não consegui revogar esta conexão agora.");
      return;
    }
    toast.success("Conexão revogada.");
    void loadSessions();
  }

  return (
    <Card className="kt-card bg-white border-slate-200 shadow-sm rounded-xl">
      <CardHeader className="border-b border-slate-100 pb-4">
        <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Chrome className="h-5 w-5 text-slate-500" />
          Extensão Chrome
        </CardTitle>
        <CardDescription className="text-slate-500 text-xs">
          Gere um código de conexão e cole na extensão uma única vez.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-5 space-y-4">
        <Button onClick={generate} disabled={loading} className="kt-primary w-full font-bold h-11">
          <KeyRound className="h-4 w-4 mr-2" />
          {loading ? "Gerando..." : "Gerar código de conexão"}
        </Button>

        <Button variant="outline" className="w-full font-semibold h-11" onClick={download}>
          <Download className="h-4 w-4 mr-2" />
          Baixar versão atualizada (.zip)
        </Button>
        <p className="text-[11px] text-slate-500">
          Depois de baixar: descompacte, abra <code>chrome://extensions</code>, ative o Modo de
          desenvolvedor e clique em “Carregar sem compactação” (ou em “Atualizar” se já estava
          instalada) para receber as melhorias.
        </p>


        {code && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xl font-bold tracking-widest text-emerald-800">
                {code}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(code);
                  toast.success("Código copiado.");
                }}
              >
                <Copy className="h-4 w-4 mr-1" />
                Copiar
              </Button>
            </div>
            <p className="text-xs text-emerald-800">
              Expira em 10 minutos{expiresAt ? ` (até ${formatDate(expiresAt)})` : ""} e pode ser
              usado apenas uma vez. Ele não aparece novamente depois que você sair desta tela.
            </p>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Conexões ativas
          </p>
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500 italic">Nenhuma extensão conectada.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
              {sessions.map((session) => (
                <li key={session.id} className="flex items-center justify-between px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">
                      {session.label ?? "Extensão Chrome"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Conectada em {formatDate(session.created_at)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() => revoke(session.id)}
                  >
                    <ShieldOff className="h-4 w-4 mr-1" />
                    Revogar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
