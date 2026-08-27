import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ALLOWED_MIME, APP_URL, MAX_IMAGE_BYTES } from "./config";
import * as api from "./api";
import {
  clearDraftState,
  getDraftState,
  getLookupsCache,
  getToken,
  setDraftState,
  setLookupsCache,
  setToken,
  getThemePreference,
  setThemePreference,
} from "./session";
import { ApiError } from "./types";
import type { ThemePreference } from "./types";
import { applyTheme, resolveTheme, systemPrefersDark, THEME_OPTIONS } from "./theme";
import { detectBookmaker } from "./bookmaker-detection";
import type { Detection, LookupBookmaker, PageSignals } from "./bookmaker-detection";

import type { BetDraft, DraftState } from "./types";
import "./styles.css";

type PageContext = PageSignals;

/** Sinais curtos de marca lidos na aba ativa (nunca o conteúdo inteiro da página). */
function collectBrandSignals() {
  const meta = (selector: string): string | null =>
    document.querySelector<HTMLMetaElement>(selector)?.content?.slice(0, 120) ?? null;
  return {
    title: document.title?.slice(0, 200) ?? null,
    siteName: meta('meta[property="og:site_name"]'),
    appName: meta('meta[name="application-name"]'),
    text: (document.body?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 800) || null,
  };
}

/** Lê host, título e sinais curtos de marca da aba ativa (activeTab + scripting). */
async function readActiveTab(): Promise<PageContext> {
  const empty: PageContext = { hostname: null, title: null };
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) return empty;
    let hostname: string | null = null;
    try {
      const url = new URL(tab.url);
      if (url.protocol === "http:" || url.protocol === "https:") hostname = url.hostname;
    } catch {
      hostname = null;
    }
    const context: PageContext = { hostname, title: tab.title ?? null };
    if (hostname && typeof tab.id === "number") {
      try {
        const [result] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: collectBrandSignals,
        });
        const signals = result?.result as Partial<PageSignals> | undefined;
        if (signals) {
          context.title = signals.title ?? context.title ?? null;
          context.siteName = signals.siteName ?? null;
          context.appName = signals.appName ?? null;
          context.text = signals.text ?? null;
        }
      } catch {
        // Página bloqueada (chrome://, store): segue apenas com host e título.
      }
    }
    return context;
  } catch {
    return empty;
  }
}

type Stage = "loading" | "connect" | "ready" | "scanning" | "review" | "saving" | "success";

function fmtOdd(value: number | null | undefined): string {
  return value == null ? "—" : value.toFixed(2).replace(".", ",");
}

function fmtBrl(value: number | null | undefined): string {
  return value == null
    ? "—"
    : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const EMPTY_BET: BetDraft = {
  date: null,
  bookmaker: null,
  tipster: null,
  sport: null,
  entry: null,
  market: null,
  odd: null,
  stake: null,
  bankroll: null,
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não consegui ler o arquivo."));
    reader.readAsDataURL(file);
  });
}

function validateFile(file: File): string | null {
  const mime = file.type.toLowerCase();
  if (!(ALLOWED_MIME as readonly string[]).includes(mime)) {
    return "Formato não aceito. Use JPG, JPEG, PNG ou WebP.";
  }
  if (file.size > MAX_IMAGE_BYTES) return "A imagem passou de 4 MB. Envie um print menor.";
  if (file.size === 0) return "Imagem vazia. Escolha outro print.";
  return null;
}

function numberOrNull(value: string): number | null {
  const clean = value.replace(",", ".").trim();
  if (!clean) return null;
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : null;
}

function textOrNull(value: string): string | null {
  const clean = value.trim();
  return clean ? clean : null;
}

function App() {
  const [stage, setStage] = useState<Stage>("loading");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [duplicateReasons, setDuplicateReasons] = useState<string[] | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [bet, setBet] = useState<BetDraft>(EMPTY_BET);
  // "default" = igual ao site: bankroll_id null, sem criar banca "Banca padrão".
  const [bankrollMode, setBankrollMode] = useState<"default" | "other">("default");
  const [savedBet, setSavedBet] = useState<Record<string, unknown> | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [lookups, setLookups] = useState<LookupBookmaker[]>([]);
  const [page, setPage] = useState<PageContext>({ hostname: null, title: null });
  const [detection, setDetection] = useState<Detection | null>(null);
  const [themePreference, setThemePreference_] = useState<ThemePreference>("system");
  const bookmakerTouched = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Tema: lê a preferência salva e acompanha o sistema no modo "Sistema".
  useEffect(() => {
    void (async () => {
      const saved = await getThemePreference();
      setThemePreference_(saved);
      applyTheme(resolveTheme(saved, systemPrefersDark()));
    })();
  }, []);

  useEffect(() => {
    applyTheme(resolveTheme(themePreference, systemPrefersDark()));
    if (themePreference !== "system" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) =>
      applyTheme(resolveTheme("system", event.matches));
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [themePreference]);

  const onThemeChange = useCallback(async (next: ThemePreference) => {
    setThemePreference_(next);
    applyTheme(resolveTheme(next, systemPrefersDark()));
    await setThemePreference(next);
  }, []);

  const persist = useCallback(
    async (next: Partial<DraftState> & { imageDataUrl: string; stage: "ready" | "review" }) => {
      await setDraftState({
        imageDataUrl: next.imageDataUrl,
        draftId: next.draftId ?? null,
        bet: next.bet ?? null,
        stage: next.stage,
      });
    },
    [],
  );

  useEffect(() => {
    void (async () => {
      const token = await getToken();
      if (!token) {
        setStage("connect");
        return;
      }
      const saved = await getDraftState();
      if (saved) {
        setImageDataUrl(saved.imageDataUrl);
        setDraftId(saved.draftId);
        if (saved.bet) {
          setBet(saved.bet);
          setBankrollMode(saved.bet.bankroll ? "other" : "default");
          if (saved.bet.bookmaker) bookmakerTouched.current = true;
        }
        setStage(saved.stage === "review" && saved.bet ? "review" : "ready");
        return;
      }
      setStage("ready");
    })();
  }, []);

  // Casas do usuário: cache local para resposta imediata + revalidação sempre
  // em segundo plano (casa nova é reconhecida sem esperar as 12h do cache).
  useEffect(() => {
    void (async () => {
      const token = await getToken();
      if (!token) return;
      const context = await readActiveTab();
      setPage(context);

      const cache = await getLookupsCache();
      if (cache) {
        setLookups(cache.bookmakers);
        setDetection(detectBookmaker(cache.bookmakers, context));
      }

      try {
        const fresh = await api.getLookups();
        setLookups(fresh.bookmakers);
        setDetection(detectBookmaker(fresh.bookmakers, context));
        await setLookupsCache({
          bookmakers: fresh.bookmakers,
          updatedAt: fresh.updatedAt,
          fetchedAt: Date.now(),
        });
      } catch {
        // Rede indisponível: mantém o cache local como fallback.
      }
    })();
  }, []);

  const acceptFile = useCallback(
    async (file: File) => {
      const problem = validateFile(file);
      if (problem) {
        setError(problem);
        return;
      }
      setError(null);
      setDuplicateReasons(null);
      const dataUrl = await fileToDataUrl(file);
      setImageDataUrl(dataUrl);
      setDraftId(null);
      setBet(EMPTY_BET);
      setBankrollMode("default");
      setStage("ready");
      await persist({ imageDataUrl: dataUrl, stage: "ready" });
    },
    [persist],
  );

  // Ctrl+V enquanto o popup está aberto
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (stage !== "ready" && stage !== "connect") return;
      const item = Array.from(event.clipboardData?.items ?? []).find((i) =>
        i.type.startsWith("image/"),
      );
      const file = item?.getAsFile();
      if (file) {
        event.preventDefault();
        void acceptFile(file);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [stage, acceptFile]);

  const handleApiError = (err: unknown, fallbackStage: Stage) => {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        setImageDataUrl(null);
        setDraftId(null);
        setBet(EMPTY_BET);
        setBankrollMode("default");
        setStage("connect");
        setError(err.message);
        return;
      }
      if (err.code === "POSSIBLE_DUPLICATE" && err.reasons?.length) {
        setDuplicateReasons(err.reasons);
        setStage("review");
        return;
      }
      setError(err.message);
      setStage(fallbackStage);
      return;
    }
    setError("Falha inesperada. Tente novamente.");
    setStage(fallbackStage);
  };

  const onConnect = async () => {
    if (!code.trim()) {
      setError("Informe o código gerado no Vandeir Tracker.");
      return;
    }
    setError(null);
    setStage("loading");
    try {
      const result = await api.pair(code);
      await setToken(result.token);
      setCode("");
      setStage("ready");
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError("Falha inesperada ao conectar.");
      setStage("connect");
    }
  };

  const onDisconnect = async () => {
    await api.revoke();
    setImageDataUrl(null);
    setDraftId(null);
    setBet(EMPTY_BET);
    setBankrollMode("default");
    setDuplicateReasons(null);
    setError(null);
    setStage("connect");
  };

  const onScan = async () => {
    if (!imageDataUrl) return;
    setError(null);
    setDuplicateReasons(null);
    setStage("scanning");
    try {
      const result = await api.scan(imageDataUrl, page);
      setDraftId(result.draftId);
      // Casa: canônica do backend; senão a detectada na aba. Nunca sobrescreve edição manual.
      const canonical =
        result.bet.bookmaker ??
        (bookmakerTouched.current ? bet.bookmaker : detection?.name) ??
        null;
      const next: BetDraft = { ...EMPTY_BET, ...result.bet, bookmaker: canonical };
      setBet(next);
      setBankrollMode(result.bet.bankroll ? "other" : "default");
      if (result.duplicate && result.duplicateReasons.length) {
        setDuplicateReasons(result.duplicateReasons);
      }
      setStage("review");
      await persist({
        imageDataUrl,
        draftId: result.draftId,
        bet: next,
        stage: "review",
      });
    } catch (err) {
      handleApiError(err, "ready");
    }
  };

  const canConfirm =
    Boolean(bet.entry && bet.entry.trim()) &&
    typeof bet.odd === "number" &&
    bet.odd > 1 &&
    typeof bet.stake === "number" &&
    bet.stake > 0;

  const onConfirm = async (force = false) => {
    if (!draftId || !canConfirm) return;
    setError(null);
    setStage("saving");
    try {
      const result = await api.confirm(draftId, bet, force);
      setSavedBet(result.bet);
      setDuplicateReasons(null);
      await clearDraftState();
      setStage("success");
    } catch (err) {
      handleApiError(err, "review");
    }
  };

  const onRemove = async () => {
    setImageDataUrl(null);
    setDraftId(null);
    setBet(EMPTY_BET);
    setBankrollMode("default");
    setDuplicateReasons(null);
    setError(null);
    bookmakerTouched.current = false;
    await clearDraftState();
    setStage("ready");
  };

  const onRegisterAnother = async () => {
    setSavedBet(null);
    await onRemove();
  };

  const bookmakerOptions = useMemo(
    () => lookups.map((row) => row.name).sort((a, b) => a.localeCompare(b, "pt-BR")),
    [lookups],
  );

  const selectedAliases = useMemo(() => {
    const current = (bet.bookmaker ?? "").trim().toLowerCase();
    if (!current) return [];
    const hit = lookups.find((row) => row.name.trim().toLowerCase() === current);
    return (hit?.aliases ?? []).map((alias) => alias.value);
  }, [lookups, bet.bookmaker]);

  const updateBet = (patch: Partial<BetDraft>) => {
    const next = { ...bet, ...patch };
    setBet(next);
    if (imageDataUrl) {
      void persist({ imageDataUrl, draftId, bet: next, stage: "review" });
    }
  };

  const header = (
    <div className="header">
      <div className="brand">
        <span className="dot" />
        Vandeir Tracker
      </div>
      <div className="theme-picker">
        <select
          id="vt-theme"
          aria-label="Tema da extensão: sistema, claro ou escuro"
          title="Tema da extensão"
          value={themePreference}
          onChange={(event) => void onThemeChange(event.target.value as ThemePreference)}
        >
          {THEME_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {stage !== "connect" && stage !== "loading" ? (
          <button
            className="ghost"
            style={{ width: "auto", padding: "5px 9px", fontSize: 11 }}
            onClick={() => void onDisconnect()}
          >
            Desconectar
          </button>
        ) : null}
      </div>
    </div>
  );

  const errorBox = error ? <div className="alert error">{error}</div> : null;

  if (stage === "loading") {
    return (
      <>
        {header}
        <div className="center">
          <div className="spinner" />
          Carregando…
        </div>
      </>
    );
  }

  if (stage === "connect") {
    return (
      <>
        {header}
        <h1>Conectar ao Vandeir Tracker</h1>
        <p className="hint">Gere um código temporário em Cadastros no Vandeir Tracker.</p>
        <div className="field">
          <label htmlFor="code">Código</label>
          <input
            id="code"
            value={code}
            autoFocus
            placeholder="ABCD1234"
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === "Enter") void onConnect();
            }}
          />
        </div>
        <div className="row">
          <button className="primary" onClick={() => void onConnect()}>
            Conectar
          </button>
        </div>
        {errorBox}
      </>
    );
  }

  if (stage === "scanning" || stage === "saving") {
    return (
      <>
        {header}
        <div className="center">
          <div className="spinner" />
          {stage === "scanning" ? "Lendo print…" : "Registrando aposta…"}
        </div>
        {imageDataUrl ? (
          <div className="preview">
            <img src={imageDataUrl} alt="Prévia do print" />
          </div>
        ) : null}
      </>
    );
  }

  if (stage === "success") {
    const value = (key: string) => {
      const raw = savedBet?.[key];
      return raw === null || raw === undefined || raw === "" ? "—" : String(raw);
    };
    return (
      <>
        {header}
        <h1>Aposta registrada com sucesso</h1>
        <div className="summary">
          <div>
            <span>Data</span>
            <span>{value("bet_date")}</span>
          </div>
          <div>
            <span>Entrada</span>
            <span>{value("entry")}</span>
          </div>
          <div>
            <span>Odd</span>
            <span>{value("odd")}</span>
          </div>
          <div>
            <span>Stake</span>
            <span>{value("stake")}</span>
          </div>
        </div>
        <div className="row">
          <button className="primary" onClick={() => void onRegisterAnother()}>
            Registrar outra
          </button>
        </div>
        <div className="row">
          <button className="ghost" onClick={() => chrome.tabs.create({ url: APP_URL })}>
            Abrir Vandeir Tracker
          </button>
        </div>
      </>
    );
  }

  if (stage === "review") {
    return (
      <>
        {header}
        <h1>Revisar aposta</h1>
        <p className="hint">Confira os dados lidos do print antes de registrar.</p>
        {imageDataUrl ? (
          <div className="preview">
            <img src={imageDataUrl} alt="Prévia do print" />
          </div>
        ) : null}

        {duplicateReasons ? (
          <div className="alert warn">
            ⚠️ Possível aposta duplicada
            <ul>
              {duplicateReasons.map((reason, index) => (
                <li key={index}>{reason}</li>
              ))}
            </ul>
            <div className="row">
              <button className="ghost" onClick={() => setDuplicateReasons(null)}>
                Cancelar
              </button>
              <button className="primary" onClick={() => void onConfirm(true)}>
                Registrar mesmo assim
              </button>
            </div>
          </div>
        ) : null}

        {bet.boostLabel || bet.boostPercent || bet.boostAmount ? (
          <div className={bet.needsReview ? "alert warn" : "alert ok"} style={{ marginTop: 10 }}>
            <strong>{bet.boostLabel ?? "Promoção de odds detectada"}</strong>
            <ul>
              <li>Odd base: {fmtOdd(bet.oddBase)}</li>
              <li>
                Aumento: {bet.boostPercent != null ? `${bet.boostPercent}%` : "—"}
                {bet.boostAmount != null ? ` / ${fmtBrl(bet.boostAmount)}` : ""}
              </li>
              <li>Retorno potencial: {fmtBrl(bet.potentialReturn)}</li>
              <li>
                <strong>Odd efetiva a registrar: {fmtOdd(bet.odd)}</strong>
              </li>
              {bet.needsReview ? (
                <li>
                  {bet.reviewWarnings?.[0] ??
                    "Revise a odd manualmente: a regra da promoção não ficou clara."}
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}

        <div style={{ marginTop: 10 }}>
          <div className="field">
            <label htmlFor="entry">Jogo/Entrada</label>
            <input
              id="entry"
              className={bet.entry ? "" : "missing"}
              value={bet.entry ?? ""}
              onChange={(e) => updateBet({ entry: textOrNull(e.target.value) })}
            />
          </div>
          <div className="grid2">
            <div className="field">
              <label htmlFor="odd">Odd</label>
              <input
                id="odd"
                className={bet.odd ? "" : "missing"}
                value={bet.odd ?? ""}
                onChange={(e) => updateBet({ odd: numberOrNull(e.target.value) })}
              />
            </div>
            <div className="field">
              <label htmlFor="stake">Stake</label>
              <input
                id="stake"
                className={bet.stake ? "" : "missing"}
                value={bet.stake ?? ""}
                onChange={(e) => updateBet({ stake: numberOrNull(e.target.value) })}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="bookmaker">Casa</label>
            {detection && detection.name === bet.bookmaker ? (
              <div className="alert ok" style={{ marginTop: 0, marginBottom: 6 }}>
                Casa reconhecida: <strong>{detection.name}</strong>
                {detection.matchedValue ? ` · ${detection.matchedValue}` : ""}
              </div>
            ) : null}
            <input
              id="bookmaker"
              list="bookmaker-options"
              autoComplete="off"
              placeholder="Buscar casa cadastrada"
              className={bet.bookmaker ? "" : "missing"}
              value={bet.bookmaker ?? ""}
              onChange={(e) => {
                bookmakerTouched.current = true;
                updateBet({ bookmaker: textOrNull(e.target.value) });
              }}
            />
            <datalist id="bookmaker-options">
              {bookmakerOptions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            {selectedAliases.length > 0 ? (
              <p className="hint" style={{ margin: "6px 0 0" }}>
                Também reconhece: {selectedAliases.join(" · ")}
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="market">Mercado</label>
            <input
              id="market"
              className={bet.market ? "" : "missing"}
              value={bet.market ?? ""}
              onChange={(e) => updateBet({ market: textOrNull(e.target.value) })}
            />
          </div>
          <div className="grid2">
            <div className="field">
              <label htmlFor="sport">Esporte</label>
              <input
                id="sport"
                className={bet.sport ? "" : "missing"}
                value={bet.sport ?? ""}
                onChange={(e) => updateBet({ sport: textOrNull(e.target.value) })}
              />
            </div>
            <div className="field">
              <label htmlFor="tipster">Tipster</label>
              <input
                id="tipster"
                className={bet.tipster ? "" : "missing"}
                value={bet.tipster ?? ""}
                onChange={(e) => updateBet({ tipster: textOrNull(e.target.value) })}
              />
            </div>
          </div>
          <div className="grid2">
            <div className="field">
              <label htmlFor="bankroll-mode">Banca</label>
              <select
                id="bankroll-mode"
                value={bankrollMode}
                onChange={(e) => {
                  const mode = e.target.value === "other" ? "other" : "default";
                  setBankrollMode(mode);
                  if (mode === "default") updateBet({ bankroll: null });
                }}
              >
                <option value="default">Banca padrão</option>
                <option value="other">Outra banca</option>
              </select>
              {bankrollMode === "other" ? (
                <input
                  id="bankroll"
                  style={{ marginTop: 6 }}
                  placeholder="Nome da banca"
                  value={bet.bankroll ?? ""}
                  onChange={(e) => updateBet({ bankroll: textOrNull(e.target.value) })}
                />
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="date">Data</label>
              <input
                id="date"
                type="date"
                className={bet.date ? "" : "missing"}
                value={bet.date ?? ""}
                onChange={(e) => updateBet({ date: textOrNull(e.target.value) })}
              />
            </div>
          </div>
        </div>

        {errorBox}
        {!canConfirm ? (
          <div className="alert warn">Informe entrada, odd maior que 1 e stake maior que zero.</div>
        ) : null}

        <div className="row">
          <button className="ghost" onClick={() => void onRemove()}>
            Voltar
          </button>
          <button
            className="primary"
            disabled={!canConfirm || Boolean(duplicateReasons)}
            onClick={() => void onConfirm(false)}
          >
            Registrar aposta
          </button>
        </div>
      </>
    );
  }

  // Estado B — Pronto
  return (
    <>
      {header}
      <h1>Registrar aposta</h1>
      <p className="hint">Arraste o print, escolha um arquivo ou cole com Ctrl+V.</p>

      {imageDataUrl ? (
        <>
          <div className="preview">
            <img src={imageDataUrl} alt="Prévia do print" />
          </div>
          <div className="row">
            <button className="ghost" onClick={() => void onRemove()}>
              Remover
            </button>
            <button className="primary" onClick={() => void onScan()}>
              Ler print
            </button>
          </div>
        </>
      ) : (
        <>
          <div
            className={dragOver ? "dropzone over" : "dropzone"}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void acceptFile(file);
            }}
          >
            Arraste e solte o print aqui
            <br />
            JPG, PNG ou WebP até 4 MB
          </div>
          <div className="row">
            <button className="ghost" onClick={() => fileRef.current?.click()}>
              Escolher imagem
            </button>
            <button
              className="ghost"
              onClick={async () => {
                try {
                  const items = await navigator.clipboard.read();
                  for (const item of items) {
                    const type = item.types.find((t) => t.startsWith("image/"));
                    if (type) {
                      const blob = await item.getType(type);
                      await acceptFile(new File([blob], "print.png", { type: blob.type }));
                      return;
                    }
                  }
                  setError("Nenhuma imagem encontrada na área de transferência.");
                } catch {
                  setError("Não consegui acessar a área de transferência. Use Ctrl+V.");
                }
              }}
            >
              Colar print
            </button>
          </div>
          <input
            ref={fileRef}
            className="hidden-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void acceptFile(file);
              e.target.value = "";
            }}
          />
        </>
      )}
      {errorBox}
    </>
  );
}

const container = document.getElementById("root");
if (container) createRoot(container).render(<App />);
