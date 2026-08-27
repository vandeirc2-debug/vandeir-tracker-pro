// Detecção local da casa de apostas a partir da aba ativa.
// Função pura e testável: nunca cria casa, nunca adivinha com baixa confiança.

export type LookupAlias = { value: string; kind: "label" | "domain" };
export type LookupBookmaker = { id: string; name: string; aliases: LookupAlias[] };

export type Detection = {
  id: string;
  name: string;
  source: "domain" | "alias" | "canonical-name" | "hostname-brand" | "page-brand";
  matchedValue: string | null;
};

/** Sinais curtos coletados da aba ativa (nunca o conteúdo inteiro da página). */
export type PageSignals = {
  hostname?: string | null;
  title?: string | null;
  siteName?: string | null;
  appName?: string | null;
  text?: string | null;
};

/** Termos genéricos: só podem ser escolhidos manualmente. */
export const GENERIC_NAMES = [
  "Manual",
  "Atualizar Planilha",
  "Aposta Ganha",
  "Casa de Aposta",
  "Casa De Apostas",
];

/** Palavras comuns em sites de aposta: nunca identificam casa sozinhas. */
const AMBIGUOUS_KEYS = new Set([
  "bet",
  "bets",
  "aposta",
  "apostas",
  "esporte",
  "esportes",
  "sport",
  "sports",
  "casa",
  "cassino",
  "casino",
]);

/** Limite de texto usado na detecção por conteúdo visível. */
export const MAX_TEXT_SIGNAL = 800;

/** Espelha public.normalize_name(): sem acento, pontuação e plural simples. */
export function normalizeName(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word))
    .join("");
}

const GENERIC_KEYS = new Set(GENERIC_NAMES.map((name) => normalizeName(name)));

export function isGenericName(name: string): boolean {
  const key = normalizeName(name);
  return key.length > 0 && GENERIC_KEYS.has(key);
}

function isAmbiguousKey(key: string): boolean {
  return AMBIGUOUS_KEYS.has(key);
}

export function normalizeHostname(hostname: string | null | undefined): string {
  const clean = (hostname ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!clean) return "";
  return clean.startsWith("www.") ? clean.slice(4) : clean;
}

export function hostnameMatchesDomain(hostname: string, domain: string): boolean {
  const host = normalizeHostname(hostname);
  const target = normalizeHostname(domain);
  if (!host || !target) return false;
  return host === target || host.endsWith(`.${target}`);
}

type Hit = { bookmaker: LookupBookmaker; matchedValue: string | null };

function unique(hits: Hit[]): Hit | null {
  if (hits.length === 0) return null;
  const ids = new Set(hits.map((hit) => hit.bookmaker.id));
  return ids.size === 1 ? hits[0]! : null;
}

/** Vence a marca mais específica (chave mais longa) quando não há empate. */
function bestByKeyLength(hits: (Hit & { key: string })[]): Hit | null {
  if (hits.length === 0) return null;
  const sorted = [...hits].sort((a, b) => b.key.length - a.key.length);
  const top = sorted[0]!;
  const tied = sorted.filter((hit) => hit.key.length === top.key.length);
  const ids = new Set(tied.map((hit) => hit.bookmaker.id));
  return ids.size === 1 ? top : null;
}

/** Rótulos do hostname: "br.betano.com" → ["br","betano","com"]. */
function hostLabels(host: string): string[] {
  return host
    .split(".")
    .map((part) => normalizeName(part))
    .filter(Boolean);
}

/**
 * Detecta a casa da aba atual. Retorna null quando não há certeza
 * (host desconhecido, marca ambígua, página bloqueada ou nome genérico).
 */
export function detectBookmaker(
  bookmakers: LookupBookmaker[],
  page: PageSignals,
): Detection | null {
  const usable = bookmakers.filter((row) => !isGenericName(row.name));
  const host = normalizeHostname(page.hostname);

  // 1) aliases de domínio explícitos (exato, depois subdomínio)
  if (host) {
    const exact: Hit[] = [];
    const sub: Hit[] = [];
    for (const bookmaker of usable) {
      for (const alias of bookmaker.aliases) {
        if (alias.kind !== "domain") continue;
        if (normalizeHostname(alias.value) === host)
          exact.push({ bookmaker, matchedValue: alias.value });
        else if (hostnameMatchesDomain(host, alias.value))
          sub.push({ bookmaker, matchedValue: alias.value });
      }
    }
    const hit = unique(exact) ?? unique(sub);
    if (hit) {
      return {
        id: hit.bookmaker.id,
        name: hit.bookmaker.name,
        source: "domain",
        matchedValue: hit.matchedValue,
      };
    }
    if (exact.length > 1 || sub.length > 1) return null;

    // 2) nome canônico na marca do hostname (br.betano.com → Betano)
    const labels = hostLabels(host);
    const brandHits: (Hit & { key: string })[] = [];
    for (const bookmaker of usable) {
      const key = normalizeName(bookmaker.name);
      if (!key || key.length < 3 || isAmbiguousKey(key)) continue;
      const exactLabel = labels.some((label) => label === key);
      const partialLabel =
        key.length >= 5 &&
        labels.some((label) => label.length >= key.length && label.includes(key));
      if (exactLabel || partialLabel) {
        brandHits.push({ bookmaker, matchedValue: host, key });
      }
    }
    const brandHit = bestByKeyLength(brandHits);
    if (brandHit) {
      return {
        id: brandHit.bookmaker.id,
        name: brandHit.bookmaker.name,
        source: "hostname-brand",
        matchedValue: brandHit.matchedValue,
      };
    }
    if (brandHits.length > 1) return null;
  }

  // 3) aliases de rótulo e nome canônico no título/metadados/texto visível
  const signals = [page.title, page.siteName, page.appName, page.text]
    .map((value) => (typeof value === "string" ? value.slice(0, MAX_TEXT_SIGNAL) : ""))
    .filter(Boolean);

  if (signals.length > 0) {
    const keys = new Set<string>();
    const blobs: string[] = [];
    for (const signal of signals) {
      const normalized = normalizeName(signal);
      if (normalized) blobs.push(normalized);
      keys.add(normalized);
      for (const part of signal.split(/[\s|\-–—·:,/]+/)) {
        const key = normalizeName(part);
        if (key.length >= 3) keys.add(key);
      }
    }
    keys.delete("");

    const matchesSignal = (value: string): boolean => {
      const key = normalizeName(value);
      if (!key || isAmbiguousKey(key)) return false;
      if (keys.has(key)) return true;
      return key.length >= 5 && blobs.some((blob) => blob.includes(key));
    };

    // 3a) aliases de rótulo
    const aliasHits: (Hit & { key: string })[] = [];
    for (const bookmaker of usable) {
      for (const alias of bookmaker.aliases) {
        if (alias.kind !== "label") continue;
        if (matchesSignal(alias.value)) {
          aliasHits.push({
            bookmaker,
            matchedValue: alias.value,
            key: normalizeName(alias.value),
          });
        }
      }
    }
    const aliasHit = bestByKeyLength(aliasHits);
    if (aliasHit) {
      return {
        id: aliasHit.bookmaker.id,
        name: aliasHit.bookmaker.name,
        source: "alias",
        matchedValue: aliasHit.matchedValue,
      };
    }
    if (aliasHits.length > 1) return null;

    // 3b) nome canônico
    const nameHits: (Hit & { key: string })[] = [];
    for (const bookmaker of usable) {
      const key = normalizeName(bookmaker.name);
      if (!key) continue;
      const exactKey = keys.has(key) && key.length >= 3 && !isAmbiguousKey(key);
      if (exactKey || matchesSignal(bookmaker.name)) {
        nameHits.push({ bookmaker, matchedValue: null, key });
      }
    }
    const nameHit = bestByKeyLength(nameHits);
    if (nameHit) {
      return {
        id: nameHit.bookmaker.id,
        name: nameHit.bookmaker.name,
        source: page.title && keys.size > 0 ? "canonical-name" : "page-brand",
        matchedValue: null,
      };
    }
  }

  return null;
}

/** Aliases visíveis no popup: "Reconhece: ESPORTIVAVIP · esportivavip.com". */
export function aliasSummary(bookmaker: LookupBookmaker | undefined): string[] {
  return (bookmaker?.aliases ?? []).map((alias) => alias.value);
}
