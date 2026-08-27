import type { DraftState } from "./types";

const TOKEN_KEY = "vt_token";
const DRAFT_KEY = "vt_draft";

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
  await chrome.storage.local.remove(TOKEN_KEY);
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
