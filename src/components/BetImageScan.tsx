import { useRef, useState } from "react";
import { ImageUp, Loader2, ScanLine, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export type ScannedBet = {
  bet_date?: string | null;
  bookmaker?: string | null;
  tipster?: string | null;
  sport?: string | null;
  competition?: string | null;
  entry?: string | null;
  market?: string | null;
  odd?: number | string | null;
  stake?: number | string | null;
  status?: string | null;
  odd_base?: number | null;
  boost_percent?: number | null;
  boost_amount?: number | null;
  potential_return?: number | null;
  boost_label?: string | null;
  boost_confidence?: number | null;
  needs_review?: boolean;
  review_warnings?: string[];
};

const ACCEPTED = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_BYTES = 4 * 1024 * 1024;

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não consegui ler este arquivo."));
    reader.readAsDataURL(file);
  });
}

export function BetImageScan({ onScanned }: { onScanned: (bet: ScannedBet) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function selectFile(next: File | null) {
    if (!next) return;
    const name = next.name.toLowerCase();
    const okType =
      ACCEPTED.includes(next.type) || /\.(jpg|jpeg|png|webp)$/.test(name);
    if (!okType) {
      toast.error("Envie uma imagem JPG, JPEG, PNG ou WebP.");
      return;
    }
    if (next.size > MAX_BYTES) {
      toast.error("A imagem precisa ter no máximo 4 MB.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(next);
    setPreviewUrl(URL.createObjectURL(next));
  }

  function clear() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function scan() {
    if (!file || loading) return;
    setLoading(true);
    try {
      const image = await readAsDataUrl(file);
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        toast.error("Sua sessão expirou. Entre novamente para ler o print.");
        return;
      }
      const response = await fetch("/api/bets/scan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ image }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { bet?: ScannedBet; error?: string }
        | null;
      if (!response.ok || !payload?.bet) {
        toast.error(payload?.error ?? "Não consegui ler esta imagem.");
        return;
      }
      onScanned(payload.bet);
      toast.success("Print lido. Revise os campos antes de salvar.");
    } catch (error) {
      toast.error((error as Error).message || "Não consegui ler esta imagem.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        selectFile(event.dataTransfer.files?.[0] ?? null);
      }}
      className={`rounded-xl border border-dashed p-3 transition-colors sm:col-span-2 ${
        dragging ? "border-emerald-500 bg-emerald-50/60" : "border-emerald-900/25 bg-emerald-50/30"
      } dark:bg-emerald-950/20`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-600/15 text-emerald-700">
          <ImageUp className="h-4 w-4" />
        </span>
        <div className="min-w-[180px] flex-1">
          <p className="text-sm font-bold">Preencher com print</p>
          <p className="text-xs text-slate-500 dark:text-emerald-100/70">
            Envie o print do bilhete para preencher os dados automaticamente.
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
          className="max-w-[210px] text-xs file:mr-2 file:rounded-md file:border-0 file:bg-emerald-600 file:px-2 file:py-1 file:text-xs file:font-semibold file:text-white"
        />
        <Button
          type="button"
          className="kt-primary font-bold"
          onClick={scan}
          disabled={!file || loading}
        >
          {loading ? <Loader2 className="animate-spin" /> : <ScanLine />}
          {loading ? "Lendo print…" : "Ler imagem"}
        </Button>
      </div>

      {previewUrl && (
        <div className="mt-3 flex items-center gap-3">
          <img
            src={previewUrl}
            alt="Pré-visualização do print da aposta"
            className="h-14 w-24 rounded-md border border-emerald-900/20 object-cover"
          />
          <Button type="button" variant="outline" size="sm" className="kt-outline" onClick={clear}>
            <X className="h-3.5 w-3.5" /> Remover
          </Button>
        </div>
      )}
    </div>
  );
}
