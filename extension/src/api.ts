import { API_BASE_URL } from "./config";
import { clearSession, getToken } from "./session";
import { ApiError } from "./types";
import type {
  BetDraft,
  ConfirmResponse,
  LookupsResponse,
  PairResponse,
  ScanResponse,
} from "./types";

const FALLBACK_MESSAGES: Record<number, string> = {
  400: "Dados inválidos. Revise e tente novamente.",
  401: "Sessão da extensão inválida ou expirada. Conecte novamente.",
  404: "Rascunho não encontrado. Envie o print novamente.",
  409: "Possível aposta duplicada.",
  410: "Este rascunho expirou. Envie o print novamente.",
  413: "A imagem passou de 4 MB. Envie um print menor.",
  422: "Não consegui ler este print. Tente um print mais nítido.",
  429: "Muitas leituras agora. Aguarde alguns segundos e tente novamente.",
  500: "Falha inesperada no servidor. Tente novamente.",
  503: "O leitor de imagens está indisponível agora. Tente mais tarde.",
};

async function parseFailure(response: Response): Promise<ApiError> {
  let body: Record<string, unknown> = {};
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const message =
    typeof body["error"] === "string" && body["error"].trim()
      ? (body["error"] as string)
      : (FALLBACK_MESSAGES[response.status] ?? "Não foi possível concluir a operação.");
  const code = typeof body["code"] === "string" ? (body["code"] as string) : undefined;
  const reasons = Array.isArray(body["reasons"])
    ? (body["reasons"] as unknown[]).filter((r): r is string => typeof r === "string")
    : undefined;
  return new ApiError({
    status: response.status,
    message,
    ...(code ? { code } : {}),
    ...(reasons ? { reasons } : {}),
  });
}

async function post(path: string, body: unknown, token?: string): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError({
      status: 0,
      message: "Sem conexão com o Vandeir Tracker. Verifique sua internet.",
    });
  }
}

async function authedPost(path: string, body: unknown): Promise<Response> {
  const token = await getToken();
  if (!token) {
    throw new ApiError({ status: 401, message: FALLBACK_MESSAGES[401]! });
  }
  const response = await post(path, body, token);
  if (response.status === 401) {
    await clearSession();
    throw await parseFailure(response);
  }
  return response;
}

export async function pair(code: string): Promise<PairResponse> {
  const response = await post("/api/extension/pair", {
    code: code.trim().toUpperCase(),
    label: "Extensão Chrome",
  });
  if (!response.ok) throw await parseFailure(response);
  return (await response.json()) as PairResponse;
}

export async function revoke(): Promise<void> {
  const token = await getToken();
  if (token) {
    try {
      await post("/api/extension/revoke", {}, token);
    } catch {
      // Desconectar localmente mesmo se a rede falhar.
    }
  }
  await clearSession();
}

export async function scan(
  imageDataUrl: string,
  context?: { hostname?: string | null; title?: string | null },
): Promise<ScanResponse> {
  const response = await authedPost("/api/extension/bets/scan", {
    image: imageDataUrl,
    hostname: context?.hostname ?? null,
    title: context?.title ?? null,
  });
  if (!response.ok) throw await parseFailure(response);
  return (await response.json()) as ScanResponse;
}

/** Casas cadastradas + apelidos do usuário autenticado. */
export async function getLookups(): Promise<LookupsResponse> {
  const token = await getToken();
  if (!token) throw new ApiError({ status: 401, message: FALLBACK_MESSAGES[401]! });
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/extension/lookups`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError({
      status: 0,
      message: "Sem conexão com o Vandeir Tracker. Verifique sua internet.",
    });
  }
  if (response.status === 401) {
    await clearSession();
    throw await parseFailure(response);
  }
  if (!response.ok) throw await parseFailure(response);
  return (await response.json()) as LookupsResponse;
}

export async function confirm(
  draftId: string,
  bet: BetDraft,
  force = false,
): Promise<ConfirmResponse> {
  const payload = {
    draftId,
    bet: {
      date: bet.date,
      bookmaker: bet.bookmaker,
      tipster: bet.tipster,
      sport: bet.sport,
      entry: bet.entry,
      market: bet.market,
      odd: bet.odd,
      stake: bet.stake,
      bankroll: bet.bankroll,
      oddBase: bet.oddBase ?? null,
      boostPercent: bet.boostPercent ?? null,
      boostAmount: bet.boostAmount ?? null,
      potentialReturn: bet.potentialReturn ?? null,
      boostLabel: bet.boostLabel ?? null,
    },
    force,
  };
  const response = await authedPost("/api/extension/bets/confirm", payload);
  if (!response.ok) throw await parseFailure(response);
  return (await response.json()) as ConfirmResponse;
}
