// Pareamento seguro da extensão Chrome (server-only).
// Nunca grava código de conexão nem token de sessão em texto puro:
// o banco recebe apenas o hash SHA-256. O texto puro só existe na resposta HTTP.
import { createHash, randomBytes, timingSafeEqual } from "crypto";

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Cliente mínimo necessário — permite injetar um duplo nos testes. */
export type ExtensionAdminClient = {
  from: (table: string) => any;
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: any }>;
};
/* eslint-enable @typescript-eslint/no-explicit-any */

export const PAIRING_CODE_TTL_MINUTES = 10;
export const SESSION_TTL_DAYS = 90;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem I, O, 0, 1
const CODE_LENGTH = 8;

export const INVALID_CODE_MESSAGE =
  "Código inválido, expirado ou já utilizado. Gere um novo código no site.";
export const INVALID_SESSION_MESSAGE =
  "Sessão da extensão inválida ou expirada. Pareie a extensão novamente.";

/** Hash seguro e determinístico usado para armazenar/comparar segredos. */
export function hashSecret(value: string): string {
  return createHash("sha256").update(value.trim(), "utf8").digest("hex");
}

/** Comparação de hashes em tempo constante. */
export function safeHashEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Código de pareamento legível: 8 caracteres em 2 blocos (ex.: ABCD-2345). */
export function generatePairingCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  let raw = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    raw += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/** Normaliza o código digitado pela pessoa (maiúsculas, com hífen canônico). */
export function normalizePairingCode(input: string): string {
  const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (clean.length !== CODE_LENGTH) return "";
  return `${clean.slice(0, 4)}-${clean.slice(4)}`;
}

/** Token opaco da sessão da extensão (256 bits em base64url). */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export type PairingCodeResult = { code: string; expiresAt: string };

/** Cria um código de pareamento para o usuário autenticado do site. */
export async function createPairingCode(
  admin: ExtensionAdminClient,
  userId: string,
  now: Date = new Date(),
): Promise<PairingCodeResult> {
  const code = generatePairingCode();
  const expiresAt = new Date(now.getTime() + PAIRING_CODE_TTL_MINUTES * 60_000).toISOString();

  // Invalida códigos anteriores em aberto: só o último gerado vale.
  await admin
    .from("extension_pairing_codes")
    .update({ used_at: new Date(now.getTime()).toISOString() })
    .eq("user_id", userId)
    .is("used_at", null);

  const { error } = await admin.from("extension_pairing_codes").insert({
    user_id: userId,
    code_hash: hashSecret(code),
    expires_at: expiresAt,
  });
  if (error) throw new Error("Não consegui gerar o código agora. Tente novamente.");

  return { code, expiresAt };
}

export type PairResult = { token: string; expiresAt: string };

/**
 * Consome o código (de forma atômica, via função no banco) e cria a sessão
 * da extensão. Devolve o token em texto puro apenas nesta resposta.
 */
export async function pairExtension(
  admin: ExtensionAdminClient,
  rawCode: string,
  label: string | null = null,
  now: Date = new Date(),
): Promise<PairResult> {
  const code = normalizePairingCode(rawCode ?? "");
  if (!code) throw new Error(INVALID_CODE_MESSAGE);

  const { data: userId, error } = await admin.rpc("claim_extension_pairing_code", {
    _code_hash: hashSecret(code),
  });
  if (error || !userId || typeof userId !== "string") throw new Error(INVALID_CODE_MESSAGE);

  const token = generateSessionToken();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 86_400_000).toISOString();

  const { error: insertError } = await admin.from("extension_sessions").insert({
    user_id: userId,
    token_hash: hashSecret(token),
    label: label?.trim() ? label.trim().slice(0, 60) : null,
    expires_at: expiresAt,
  });
  if (insertError) throw new Error("Não consegui concluir o pareamento. Gere um novo código.");

  return { token, expiresAt };
}

export type ExtensionSessionContext = { sessionId: string; userId: string };

/** Extrai o token do header Authorization: Bearer <token>. */
export function extensionTokenFromRequest(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim() || null;
}

/**
 * Valida o token da extensão e devolve o user_id correspondente.
 * O user_id nunca vem do corpo da requisição — sempre desta função.
 */
export async function authenticateExtensionToken(
  admin: ExtensionAdminClient,
  token: string | null | undefined,
  now: Date = new Date(),
): Promise<ExtensionSessionContext> {
  if (!token) throw new Error(INVALID_SESSION_MESSAGE);

  const tokenHash = hashSecret(token);
  const { data, error } = await admin
    .from("extension_sessions")
    .select("id, user_id, token_hash, expires_at, revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  const row = data as {
    id: string;
    user_id: string;
    token_hash: string;
    expires_at: string;
    revoked_at: string | null;
  } | null;
  if (error || !row) throw new Error(INVALID_SESSION_MESSAGE);
  if (!safeHashEquals(row.token_hash, tokenHash)) throw new Error(INVALID_SESSION_MESSAGE);
  if (row.revoked_at) throw new Error(INVALID_SESSION_MESSAGE);
  if (new Date(row.expires_at).getTime() <= now.getTime()) throw new Error(INVALID_SESSION_MESSAGE);

  return { sessionId: row.id, userId: row.user_id };
}

/** Revoga apenas a sessão informada. */
export async function revokeExtensionSession(
  admin: ExtensionAdminClient,
  sessionId: string,
  now: Date = new Date(),
): Promise<void> {
  const { error } = await admin
    .from("extension_sessions")
    .update({ revoked_at: now.toISOString() })
    .eq("id", sessionId)
    .is("revoked_at", null);
  if (error) throw new Error("Não consegui revogar a sessão agora. Tente novamente.");
}
