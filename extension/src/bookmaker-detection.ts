// Detecção local da casa de apostas a partir da aba ativa.
// Função pura e testável: nunca cria casa, nunca adivinha com baixa confiança.

export type LookupAlias = { value: string; kind: "label" | "domain" };
export type LookupBookmaker = { id: string; name: string; aliases: LookupAlias[] };

export type Detection = {
  id: string;
  name: string;
  source: "domain" | "alias" | "canonical-name";
  matchedValue: string | null;
};

/** Termos genéricos: só podem ser escolhidos manualmente. */
export const GENERIC_NAMES = [
  "Manual",
  "Atualizar Planilha",
  "Aposta Ganha",
  "Casa de Aposta",
  "Casa De Apostas",
];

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

/**
 * Detecta a casa da aba atual. Retorna null quando não há certeza
 * (host desconhecido, alias ambíguo, página bloqueada ou nome genérico).
 */
export function detectBookmaker(
  bookmakers: LookupBookmaker[],
  page: { hostname?: string | null; title?: string | null },
): Detection | null {
  const usable = bookmakers.filter((row) => !isGenericName(row.name));
  const host = normalizeHostname(page.hostname);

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
  }

  const title = page.title?.trim();
  if (title) {
    const titleKey = normalizeName(title);
    const words = title
      .split(/[\s|\-–—·:,/]+/)
      .map((part) => part.trim())
      .filter((part) => part.length >= 3);
    const keys = new Set<string>([titleKey, ...words.map((word) => normalizeName(word))]);
    keys.delete("");

    const aliasHits: Hit[] = [];
    for (const bookmaker of usable) {
      for (const alias of bookmaker.aliases) {
        if (alias.kind !== "label") continue;
        if (keys.has(normalizeName(alias.value))) {
          aliasHits.push({ bookmaker, matchedValue: alias.value });
        }
      }
    }
    const aliasHit = unique(aliasHits);
    if (aliasHit) {
      return {
        id: aliasHit.bookmaker.id,
        name: aliasHit.bookmaker.name,
        source: "alias",
        matchedValue: aliasHit.matchedValue,
      };
    }
    if (aliasHits.length > 1) return null;

    const nameHits: Hit[] = usable
      .filter((bookmaker) => keys.has(normalizeName(bookmaker.name)))
      .map((bookmaker) => ({ bookmaker, matchedValue: bookmaker.name }));
    const nameHit = unique(nameHits);
    if (nameHit) {
      return {
        id: nameHit.bookmaker.id,
        name: nameHit.bookmaker.name,
        source: "canonical-name",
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
