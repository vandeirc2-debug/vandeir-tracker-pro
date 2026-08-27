import type { LookupBookmaker } from "./bookmaker-detection";

export type BetDraft = {
  date: string | null;
  bookmaker: string | null;
  tipster: string | null;
  sport: string | null;
  entry: string | null;
  market: string | null;
  odd: number | null;
  stake: number | null;
  bankroll: string | null;
  /** Detalhes da promoção de odds lida no print (odd já é a efetiva). */
  oddBase?: number | null;
  boostPercent?: number | null;
  boostAmount?: number | null;
  potentialReturn?: number | null;
  boostLabel?: string | null;
  boostConfidence?: number | null;
  needsReview?: boolean;
  reviewWarnings?: string[];
};

export type BookmakerMatch = {
  name: string;
  source: "domain" | "alias" | "canonical-name";
  matchedValue: string | null;
};

export type ScanResponse = {
  draftId: string;
  bet: BetDraft;
  duplicate: boolean;
  duplicateReasons: string[];
  bookmakerMatch?: BookmakerMatch | null;
};

export type ConfirmResponse = {
  bet: Record<string, unknown>;
};

export type PairResponse = {
  token: string;
  expiresAt: string | null;
};

export type LookupsResponse = {
  bookmakers: LookupBookmaker[];
  updatedAt: string;
};

/** Cache local das casas do usuário (chrome.storage.local, TTL 12h). */
export type LookupsCache = {
  bookmakers: LookupBookmaker[];
  updatedAt: string;
  fetchedAt: number;
};

export type ThemePreference = "system" | "light" | "dark";

export type ApiFailure = {
  status: number;
  message: string;
  code?: string;
  reasons?: string[];
};

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly reasons?: string[];

  constructor(failure: ApiFailure) {
    super(failure.message);
    this.name = "ApiError";
    this.status = failure.status;
    if (failure.code) this.code = failure.code;
    if (failure.reasons) this.reasons = failure.reasons;
  }
}

/** Estado temporário do fluxo, guardado em chrome.storage.session. */
export type DraftState = {
  imageDataUrl: string;
  draftId: string | null;
  bet: BetDraft | null;
  stage: "ready" | "review";
};
