import type { DraftState, LookupsCache, ThemePreference } from "./types";

const TOKEN_KEY = "vt_token";
const DRAFT_KEY = "vt_draft";
const LOOKUPS_KEY = "vt_lookups";
const THEME_KEY = "vt_theme";

export const LOOKUPS_TTL_MS = 12 * 60 * 60 * 1000;

/** Token fica apenas em chrome.storage.local — nunca em localStorage. */
export async function getToken(): Promise<string | null> {
  const stored = await chrome.storage.local.get(TOKEN_KEY);
  const token = stored[TOKEN_KEY];
  return typeof token === "string" && token.length > 0 ? token : null;
}

export async function setToken(token: string): Promise<void> {
  await chrome.storage.local.set({ [TOKEN_KEY]: token });
}

export async function clearSession(): Promise<void> {
  await chrome.storage.local.remove([TOKEN_KEY, LOOKUPS_KEY]);
  await clearDraftState();
}

export async function getDraftState(): Promise<DraftState | null> {
  const stored = await chrome.storage.session.get(DRAFT_KEY);
  const value = stored[DRAFT_KEY];
  return value && typeof value === "object" ? (value as DraftState) : null;
}

export async function setDraftState(state: DraftState): Promise<void> {
  await chrome.storage.session.set({ [DRAFT_KEY]: state });
}

export async function clearDraftState(): Promise<void> {
  await chrome.storage.session.remove(DRAFT_KEY);
}

export async function getLookupsCache(): Promise<LookupsCache | null> {
  const stored = await chrome.storage.local.get(LOOKUPS_KEY);
  const value = stored[LOOKUPS_KEY];
  if (!value || typeof value !== "object") return null;
  const cache = value as LookupsCache;
  return Array.isArray(cache.bookmakers) ? cache : null;
}

export async function setLookupsCache(cache: LookupsCache): Promise<void> {
  await chrome.storage.local.set({ [LOOKUPS_KEY]: cache });
}

export function isLookupsStale(cache: LookupsCache | null, now = Date.now()): boolean {
  if (!cache) return true;
  return now - cache.fetchedAt > LOOKUPS_TTL_MS;
}

export async function getThemePreference(): Promise<ThemePreference> {
  const stored = await chrome.storage.local.get(THEME_KEY);
  const value = stored[THEME_KEY];
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

export async function setThemePreference(theme: ThemePreference): Promise<void> {
  await chrome.storage.local.set({ [THEME_KEY]: theme });
}
