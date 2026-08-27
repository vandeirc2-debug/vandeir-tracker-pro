// Fluxo de leitura/revisão/confirmação de apostas vindas da extensão Chrome
// (server-only). Nunca guarda a imagem: apenas o hash SHA-256 dela.
import { createHash } from "crypto";
import { z } from "zod";
import {
  findDuplicateReasons,
  insertBet,
  saoPauloDate,
  type BetRegistrationInput,
} from "@/lib/bet-registration.server";
import {
  isGenericBookmakerName,
  resolveBookmakerAlias,
  type ResolvedBookmaker,
} from "@/lib/bookmaker-aliases.server";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type ExtensionDbClient = { from: (table: string) => any };
/* eslint-enable @typescript-eslint/no-explicit-any */

export const DRAFT_TTL_MINUTES = 30;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const EXTENSION_SOURCE = "extension";

const ALLOWED_MIME = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

/** Erro com status HTTP e mensagem já pronta para o cliente (em português). */
export class ExtensionApiError extends Error {
  status: number;
  code?: string;
  reasons?: string[];
  constructor(status: number, message: string, extra?: { code?: string; reasons?: string[] }) {
    super(message);
    this.status = status;
    if (extra?.code) this.code = extra.code;
    if (extra?.reasons) this.reasons = extra.reasons;
  }
}

/** Formato único do rascunho da extensão (compatível com o módulo de registro). */
export type ExtensionBetDraft = {
  date: string | null;
  bookmaker: string | null;
  tipster: string | null;
  sport: string | null;
  entry: string | null;
  market: string | null;
  odd: number | null;
  stake: number | null;
  bankroll: string | null;
  /** Detalhes da promoção de odds lida no print (só exibição/auditoria). */
  oddBase?: number | null;
  boostPercent?: number | null;
  boostAmount?: number | null;
  potentialReturn?: number | null;
  boostLabel?: string | null;
  boostConfidence?: number | null;
  needsReview?: boolean;
  reviewWarnings?: string[];
};

/** Converte a resposta do parser (que usa `odds`) para o formato interno. */
export function toExtensionDraft(
  parsed: {
    date?: string | null;
    bookmaker?: string | null;
    tipster?: string | null;
    sport?: string | null;
    entry?: string | null;
    market?: string | null;
    odds?: number | null;
    stake?: number | null;
    odd_base?: number | null;
    boost_percent?: number | null;
    boost_amount?: number | null;
    potential_return?: number | null;
    boost_label?: string | null;
    boost_confidence?: number | null;
    needs_review?: boolean;
    review_warnings?: string[];
  },
  fallbackDate: string = saoPauloDate(),
): ExtensionBetDraft {
  return {
    date: parsed.date ?? fallbackDate,
    bookmaker: parsed.bookmaker ?? null,
    tipster: parsed.tipster ?? null,
    sport: parsed.sport ?? null,
    entry: parsed.entry ?? null,
    market: parsed.market ?? null,
    odd: parsed.odds ?? null,
    stake: parsed.stake ?? null,
    bankroll: null,
    oddBase: parsed.odd_base ?? null,
    boostPercent: parsed.boost_percent ?? null,
    boostAmount: parsed.boost_amount ?? null,
    potentialReturn: parsed.potential_return ?? null,
    boostLabel: parsed.boost_label ?? null,
    boostConfidence: parsed.boost_confidence ?? 0,
    needsReview: parsed.needs_review ?? false,
    reviewWarnings: parsed.review_warnings ?? [],
  };
}

export function draftToRegistrationInput(draft: ExtensionBetDraft): BetRegistrationInput {
  return {
    date: draft.date,
    entry: draft.entry,
    market: draft.market,
    odd: draft.odd,
    stake: draft.stake,
    bookmaker: draft.bookmaker,
    tipster: draft.tipster,
    sport: draft.sport,
    bankroll: draft.bankroll,
    oddBase: draft.oddBase ?? null,
    boostPercent: draft.boostPercent ?? null,
    boostAmount: draft.boostAmount ?? null,
    potentialReturn: draft.potentialReturn ?? null,
    boostLabel: draft.boostLabel ?? null,
  };
}

const optionalText = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    const clean = typeof value === "string" ? value.trim() : "";
    return clean ? clean.slice(0, 300) : null;
  });

/** Schema rigoroso: só os campos revisáveis; nada interno é aceito. */
export const confirmBetSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.")
    .optional()
    .nullable(),
  bookmaker: optionalText,
  tipster: optionalText,
  sport: optionalText,
  entry: z.string().trim().min(1, "Informe a entrada da aposta.").max(500),
  market: optionalText,
  odd: z.number().finite().gt(1, "A odd deve ser maior que 1.").max(10000),
  stake: z.number().finite().gt(0, "A stake deve ser maior que zero.").max(10_000_000),
  bankroll: optionalText,
  oddBase: z.number().finite().positive().max(10000).nullable().optional(),
  boostPercent: z.number().finite().min(0).max(1000).nullable().optional(),
  boostAmount: z.number().finite().max(10_000_000).nullable().optional(),
  potentialReturn: z.number().finite().min(0).max(10_000_000).nullable().optional(),
  boostLabel: optionalText,
});

export const confirmPayloadSchema = z.object({
  draftId: z.string().uuid("Rascunho inválido."),
  bet: confirmBetSchema,
  force: z.boolean().optional(),
});

export function sha256Hex(bytes: Buffer | Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export type DecodedImage = { mime: string; bytes: Buffer; sha256: string; dataUrl: string };

/** Valida e decodifica a data URL enviada pela extensão. */
export function decodeImageDataUrl(image: unknown): DecodedImage {
  if (typeof image !== "string" || !image.startsWith("data:")) {
    throw new ExtensionApiError(400, "Envie a imagem em formato data URL (JPG, PNG ou WebP).");
  }
  const match = image.match(/^data:([a-z/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match)
    throw new ExtensionApiError(400, "Imagem inválida. Envie um print em JPG, PNG ou WebP.");
  const mime = match[1]!.toLowerCase();
  if (!ALLOWED_MIME.includes(mime)) {
    throw new ExtensionApiError(400, "Formato não aceito. Use JPG, JPEG, PNG ou WebP.");
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(match[2]!.replace(/\s/g, ""), "base64");
  } catch {
    throw new ExtensionApiError(400, "Não consegui ler esta imagem. Envie o print novamente.");
  }
  if (!bytes.length) throw new ExtensionApiError(400, "Imagem vazia. Envie o print novamente.");
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw new ExtensionApiError(413, "A imagem passou de 4 MB. Envie um print menor.");
  }
  return { mime, bytes, sha256: sha256Hex(bytes), dataUrl: image };
}

export type BookmakerMatch = {
  name: string;
  source: "domain" | "alias" | "canonical-name";
  matchedValue: string | null;
};

export type ScanResult = {
  draftId: string;
  bet: ExtensionBetDraft;
  duplicate: boolean;
  duplicateReasons: string[];
  bookmakerMatch: BookmakerMatch | null;
};

export type PageContext = { hostname?: string | null; title?: string | null };

export type ScanDeps = {
  parseImage: (
    dataUrl: string,
    referenceDate: string,
  ) => Promise<{
    date?: string | null;
    bookmaker?: string | null;
    tipster?: string | null;
    sport?: string | null;
    entry?: string | null;
    market?: string | null;
    odds?: number | null;
    stake?: number | null;
  }>;
  now?: () => Date;
  context?: PageContext;
  resolveBookmaker?: (context: {
    rawBookmaker?: string | null;
    hostname?: string | null;
    title?: string | null;
  }) => Promise<ResolvedBookmaker | null>;
};

/** Lê o print, cria rascunho temporário e devolve as duplicidades possíveis. */
export async function scanExtensionBet(
  admin: ExtensionDbClient,
  userId: string,
  image: unknown,
  deps: ScanDeps,
): Promise<ScanResult> {
  const decoded = decodeImageDataUrl(image);
  const now = deps.now?.() ?? new Date();
  const today = saoPauloDate(now);

  let parsed;
  try {
    parsed = await deps.parseImage(decoded.dataUrl, today);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Não consegui ler os dados deste print.";
    const status = /limite tempor|rate limit/i.test(message) ? 429 : 422;
    throw new ExtensionApiError(status, message);
  }

  // A extensão começa em "Banca padrão" (bankroll_id null), igual ao formulário web.
  // Não usa telegram_prefs.last_bankroll_id: esse fallback é exclusivo do Telegram.
  const bet = toExtensionDraft(parsed, today);

  // Apelido/domínio conhecido vira o nome canônico já cadastrado.
  const resolve =
    deps.resolveBookmaker ??
    ((context: { rawBookmaker?: string | null; hostname?: string | null; title?: string | null }) =>
      resolveBookmakerAlias(admin, userId, context));
  let bookmakerMatch: BookmakerMatch | null = null;
  const rawBookmaker = bet.bookmaker;
  const hit = await resolve({
    rawBookmaker,
    hostname: deps.context?.hostname ?? null,
    title: deps.context?.title ?? null,
  });
  if (hit) {
    bet.bookmaker = hit.name;
    bookmakerMatch = {
      name: hit.name,
      source: hit.source,
      matchedValue:
        hit.source === "domain"
          ? (deps.context?.hostname ?? null)
          : hit.source === "alias"
            ? (rawBookmaker ?? deps.context?.title ?? null)
            : null,
    };
  } else if (rawBookmaker && isGenericBookmakerName(rawBookmaker)) {
    // Termos genéricos nunca são sugeridos automaticamente.
    bet.bookmaker = null;
  } else {
    // Sem correspondência confiável: o usuário escolhe manualmente no popup.
    bet.bookmaker = null;
  }

  const reasons = await findDuplicateReasons(
    admin as never,
    userId,
    draftToRegistrationInput(bet),
    { imageSha256: decoded.sha256 },
  );

  const { data: draft, error } = await admin
    .from("extension_bet_drafts")
    .insert({
      user_id: userId,
      payload: bet,
      image_sha256: decoded.sha256,
      status: "review",
      expires_at: new Date(now.getTime() + DRAFT_TTL_MINUTES * 60_000).toISOString(),
    })
    .select("id")
    .single();

  if (error || !draft?.id) {
    console.error("[EXTENSION_SCAN] falha ao criar rascunho:", error);
    throw new ExtensionApiError(500, "Não consegui guardar a leitura agora. Tente novamente.");
  }

  return {
    draftId: draft.id as string,
    bet,
    duplicate: reasons.length > 0,
    duplicateReasons: reasons,
    bookmakerMatch,
  };
}

export type ConfirmResult = {
  bet: Record<string, unknown>;
};

/** Valida, checa duplicidade e grava a aposta com source "extension". */
export async function confirmExtensionBet(
  admin: ExtensionDbClient,
  userId: string,
  body: unknown,
  options?: { now?: () => Date },
): Promise<ConfirmResult> {
  const parsedBody = confirmPayloadSchema.safeParse(body);
  if (!parsedBody.success) {
    const first = parsedBody.error.issues[0];
    throw new ExtensionApiError(400, first?.message ?? "Dados da aposta inválidos.");
  }
  const { draftId, bet, force } = parsedBody.data;
  const now = options?.now?.() ?? new Date();

  const { data: draftRow, error: draftError } = await admin
    .from("extension_bet_drafts")
    .select("id, user_id, image_sha256, expires_at, status, bet_id")
    .eq("id", draftId)
    .maybeSingle();

  const draft = draftRow as {
    id: string;
    user_id: string;
    image_sha256: string;
    expires_at: string;
    status: string;
    bet_id: string | null;
  } | null;

  if (draftError || !draft || draft.user_id !== userId) {
    throw new ExtensionApiError(404, "Rascunho não encontrado. Envie o print novamente.");
  }
  if (draft.status === "confirmed" || draft.bet_id) {
    throw new ExtensionApiError(409, "Este rascunho já foi registrado.", {
      code: "ALREADY_CONFIRMED",
    });
  }
  if (new Date(draft.expires_at).getTime() <= now.getTime()) {
    throw new ExtensionApiError(410, "Este rascunho expirou. Envie o print novamente.");
  }

  const input: BetRegistrationInput = {
    date: bet.date ?? saoPauloDate(now),
    entry: bet.entry,
    market: bet.market,
    odd: bet.odd,
    stake: bet.stake,
    bookmaker: bet.bookmaker,
    tipster: bet.tipster,
    sport: bet.sport,
    bankroll: bet.bankroll,
    oddBase: bet.oddBase ?? null,
    boostPercent: bet.boostPercent ?? null,
    boostAmount: bet.boostAmount ?? null,
    potentialReturn: bet.potentialReturn ?? null,
    boostLabel: bet.boostLabel ?? null,
  };

  const reasons = await findDuplicateReasons(admin as never, userId, input, {
    imageSha256: draft.image_sha256,
  });
  if (reasons.length > 0 && force !== true) {
    throw new ExtensionApiError(409, "Possível aposta duplicada.", {
      code: "POSSIBLE_DUPLICATE",
      reasons,
    });
  }

  const result = await insertBet(admin as never, userId, input, { source: EXTENSION_SOURCE });
  if (!result.ok) throw new ExtensionApiError(400, result.error);

  const betId = (result.bet as { id?: string }).id ?? null;

  const { error: ingestionError } = await admin.from("bet_ingestions").insert({
    user_id: userId,
    bet_id: betId,
    source: EXTENSION_SOURCE,
    image_sha256: draft.image_sha256,
  });

  if (ingestionError) {
    // Não deixa aposta órfã: desfaz o registro e pede nova tentativa.
    console.error("[EXTENSION_CONFIRM] falha ao registrar origem:", ingestionError);
    if (betId) await admin.from("bets").delete().eq("id", betId).eq("user_id", userId);
    throw new ExtensionApiError(500, "Não consegui concluir o registro. Tente novamente.");
  }

  await admin
    .from("extension_bet_drafts")
    .update({ status: "confirmed", bet_id: betId })
    .eq("id", draft.id)
    .eq("user_id", userId);

  return { bet: result.bet };
}
