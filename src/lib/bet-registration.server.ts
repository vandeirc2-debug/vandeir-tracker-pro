// Regras compartilhadas de registro de aposta (server-only).
// Usado hoje pelo fluxo do Telegram e, futuramente, pela extensão Chrome.
// Concentra: data atual de São Paulo, resolução/criação de cadastros
// normalizados, validação mínima, checagem de duplicidade e gravação em bets.
import { normalizeName } from "@/lib/normalize";
import { normalizeSportForStorage } from "@/lib/bet-image-parser.server";
import { resolveBookmakerAlias } from "@/lib/bookmaker-aliases.server";

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

export type LookupTableName = "tipsters" | "bookmakers" | "sports" | "bankrolls";

export const APP_TIMEZONE = "America/Sao_Paulo";

const spFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Data atual (YYYY-MM-DD) em America/Sao_Paulo, calculada em tempo de execução. */
export function saoPauloDate(now: Date = new Date()): string {
  return spFormatter.format(now);
}

/** Ano atual em America/Sao_Paulo — usado para completar datas sem ano. */
export function saoPauloYear(now: Date = new Date()): string {
  return saoPauloDate(now).slice(0, 4);
}

/** DD/MM/AAAA para mensagens. */
export function brDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return d && m && y ? `${d}/${m}/${y}` : isoDate;
}

/**
 * Encontra um cadastro equivalente pela chave normalizada (sem acento/plural/
 * pontuação) ou cria um novo. Retorna o id, ou null quando não há nome.
 */
export async function resolveLookupId(
  admin: Admin,
  table: LookupTableName,
  userId: string,
  name: string | null | undefined,
): Promise<string | null> {
  const clean = name?.trim();
  if (!clean) return null;
  const key = normalizeName(clean);
  const { data: candidates } = await admin.from(table).select("id, name").eq("user_id", userId);
  const existing = (candidates ?? []).find((row) => normalizeName(row.name) === key);
  if (existing?.id) return existing.id;
  const { data: created, error } = await admin
    .from(table)
    .insert({ name: clean, user_id: userId })
    .select("id")
    .single();
  if (error) {
    console.error(`resolveLookupId(${table}) failed: ${error.message}`);
    return null;
  }
  return created?.id ?? null;
}

export type BetRegistrationInput = {
  date: string | null;
  entry: string | null;
  market: string | null;
  odd: number | null;
  stake: number | null;
  bookmaker: string | null;
  tipster: string | null;
  sport: string | null;
  bankroll: string | null;
  /** Detalhes auditáveis de promoções (odds turbinadas), opcionais. */
  oddBase?: number | null;
  boostPercent?: number | null;
  boostAmount?: number | null;
  potentialReturn?: number | null;
  boostLabel?: string | null;
};

/** Valida o mínimo necessário para gravar: entrada, odd e stake. */
export function validateBetInput(input: BetRegistrationInput): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!input.entry?.trim()) missing.push("entrada");
  if (input.odd == null || !(Number(input.odd) > 1)) missing.push("odd");
  if (input.stake == null || !(Number(input.stake) > 0)) missing.push("stake");
  return { ok: missing.length === 0, missing };
}

/** Identificação da imagem de origem, por canal. */
export type DuplicateImageRef =
  string | null | { fileUniqueId?: string | null; imageSha256?: string | null };

/**
 * Motivos de possível duplicidade: mesma imagem (file_unique_id do Telegram
 * ou hash SHA-256 da extensão) ou mesma data/jogo/odd/stake/casa.
 * Vazio = sem duplicidade aparente.
 */
export async function findDuplicateReasons(
  admin: Admin,
  userId: string,
  input: BetRegistrationInput,
  imageRef: DuplicateImageRef = null,
): Promise<string[]> {
  const reasons: string[] = [];
  const fileUniqueId = typeof imageRef === "string" ? imageRef : (imageRef?.fileUniqueId ?? null);
  const imageSha256 = typeof imageRef === "string" ? null : (imageRef?.imageSha256 ?? null);

  if (fileUniqueId) {
    const { data: sameImage } = await admin
      .from("bets")
      .select("id")
      .eq("user_id", userId)
      .eq("telegram_file_unique_id", fileUniqueId)
      .limit(1);
    if (sameImage?.length) reasons.push("Esta mesma imagem já foi registrada antes.");
  }

  if (imageSha256) {
    const { data: sameHash } = await admin
      .from("bet_ingestions")
      .select("id")
      .eq("user_id", userId)
      .eq("image_sha256", imageSha256)
      .limit(1);
    if (sameHash?.length) reasons.push("Esta mesma imagem já foi registrada antes.");
  }

  const date = input.date ?? saoPauloDate();
  const { data: sameDay } = await admin
    .from("bets")
    .select("id, entry, odd, stake, bookmaker_id")
    .eq("user_id", userId)
    .eq("bet_date", date)
    .limit(500);

  const entryKey = normalizeName(input.entry ?? "");
  const houseKey = normalizeName(input.bookmaker ?? "");
  let houseId: string | null = null;
  if (houseKey) {
    const { data: houses } = await admin
      .from("bookmakers")
      .select("id, name")
      .eq("user_id", userId);
    houseId = (houses ?? []).find((row) => normalizeName(row.name) === houseKey)?.id ?? null;
  }

  const similar = (sameDay ?? []).find((bet) => {
    const sameEntry = entryKey && normalizeName(bet.entry ?? "") === entryKey;
    const sameOdd = input.odd != null && Math.abs(Number(bet.odd) - input.odd) < 0.02;
    const sameStake = input.stake != null && Math.abs(Number(bet.stake) - input.stake) < 0.01;
    const sameHouse = !houseId || bet.bookmaker_id === houseId;
    return sameEntry && sameOdd && sameStake && sameHouse;
  });
  if (similar) reasons.push(`Já existe aposta igual em ${brDate(date)} (mesmo jogo, odd e stake).`);
  return reasons;
}

export type ResolvedLookups = {
  bookmakerId: string | null;
  tipsterId: string | null;
  bankrollId: string | null;
  sportId: string | null;
};

/** Contexto opcional da aba/página, usado só para resolver apelidos de casas. */
export type BookmakerContext = { hostname?: string | null; title?: string | null };

/** Resolve (ou cria) todos os cadastros da aposta, com fallbacks opcionais. */
export async function resolveBetLookups(
  admin: Admin,
  userId: string,
  input: BetRegistrationInput,
  fallbacks?: {
    bookmakerId?: string | null;
    tipsterId?: string | null;
    bankrollId?: string | null;
  },
  bookmakerContext?: BookmakerContext,
): Promise<ResolvedLookups> {
  // Apelido/domínio conhecido aponta para a casa canônica existente,
  // sem criar uma nova linha em bookmakers.
  const aliasHit = await resolveBookmakerAlias(admin as never, userId, {
    rawBookmaker: input.bookmaker ?? null,
    hostname: bookmakerContext?.hostname ?? null,
    title: bookmakerContext?.title ?? null,
  });

  const bookmakerId =
    aliasHit?.bookmakerId ??
    (await resolveLookupId(admin, "bookmakers", userId, input.bookmaker)) ??
    fallbacks?.bookmakerId ??
    null;
  const tipsterId =
    (await resolveLookupId(admin, "tipsters", userId, input.tipster)) ??
    fallbacks?.tipsterId ??
    null;
  const bankrollId =
    (await resolveLookupId(admin, "bankrolls", userId, input.bankroll)) ??
    fallbacks?.bankrollId ??
    null;
  const sportId = await resolveLookupId(
    admin,
    "sports",
    userId,
    normalizeSportForStorage(input.sport),
  );
  return { bookmakerId, tipsterId, bankrollId, sportId };
}

export const BET_SELECT_COLUMNS =
  "id, bet_date, entry, market, odd, stake, status, profit, tipster_id, bookmaker_id, sport_id, bankroll_id";

export type InsertBetResult =
  | { ok: true; bet: Record<string, unknown>; lookups: ResolvedLookups }
  | { ok: false; error: string; missing?: string[] };

/**
 * Grava a aposta em bets como pendente, resolvendo cadastros antes.
 * `source` identifica a origem ("telegram", "extension", "app").
 */
export async function insertBet(
  admin: Admin,
  userId: string,
  input: BetRegistrationInput,
  options: {
    source: string;
    telegramFileUniqueId?: string | null;
    fallbacks?: {
      bookmakerId?: string | null;
      tipsterId?: string | null;
      bankrollId?: string | null;
    };
    bookmakerContext?: BookmakerContext;
  },
): Promise<InsertBetResult> {
  const validation = validateBetInput(input);
  if (!validation.ok) {
    return {
      ok: false,
      error: `Faltam dados obrigatórios: ${validation.missing.join(", ")}.`,
      missing: validation.missing,
    };
  }

  const lookups = await resolveBetLookups(
    admin,
    userId,
    input,
    options.fallbacks,
    options.bookmakerContext,
  );

  const { data: bet, error } = await admin
    .from("bets")
    .insert({
      user_id: userId,
      bet_date: input.date ?? saoPauloDate(),
      tipster_id: lookups.tipsterId,
      bookmaker_id: lookups.bookmakerId,
      sport_id: lookups.sportId,
      bankroll_id: lookups.bankrollId,
      entry: input.entry as string,
      market: input.market,
      odd: input.odd as number,
      stake: input.stake as number,
      status: "pendente" as never,
      source: options.source,
      telegram_file_unique_id: options.telegramFileUniqueId ?? null,
    })
    .select(BET_SELECT_COLUMNS)
    .single();

  if (error || !bet) {
    console.error("[BET_REGISTRATION] falha ao salvar aposta:", error);
    return { ok: false, error: error?.message ?? "falha ao salvar" };
  }
  return { ok: true, bet: bet as Record<string, unknown>, lookups };
}
