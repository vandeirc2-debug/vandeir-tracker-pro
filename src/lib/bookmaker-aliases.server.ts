// Resolução canônica de casas de apostas (server-only).
// Converte apelidos, nomes de sites e domínios no nome/id canônico já
// cadastrado pelo usuário. NUNCA cria casa nova: em dúvida devolve null e o
// usuário escolhe manualmente.
import { normalizeName } from "@/lib/normalize";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type AliasDbClient = { from: (table: string) => any };
/* eslint-enable @typescript-eslint/no-explicit-any */

export type AliasKind = "label" | "domain";

export type BookmakerAliasRow = {
  id?: string;
  bookmaker_id: string;
  alias: string;
  kind: AliasKind;
};

export type BookmakerRow = { id: string; name: string };

export type ResolvedBookmaker = {
  bookmakerId: string;
  name: string;
  source: "domain" | "alias" | "canonical-name";
  confidence: "high" | "medium";
};

/**
 * Nomes genéricos: continuam existindo e podem ser escolhidos manualmente,
 * mas nunca são sugeridos por OCR, título de página ou domínio.
 */
export const GENERIC_BOOKMAKER_NAMES = [
  "Manual",
  "Atualizar Planilha",
  "Aposta Ganha",
  "Casa de Aposta",
  "Casa De Apostas",
];

const GENERIC_KEYS = new Set(GENERIC_BOOKMAKER_NAMES.map((name) => normalizeName(name)));

/** Palavras comuns de sites de aposta: nunca identificam a casa sozinhas. */
const AMBIGUOUS_KEYS = new Set([
  "bet",
  "aposta",
  "esporte",
  "sport",
  "casa",
  "cassino",
  "casino",
]);


export function isGenericBookmakerName(name: string | null | undefined): boolean {
  const key = normalizeName(name ?? "");
  return key.length > 0 && GENERIC_KEYS.has(key);
}

/** hostname em minúsculas, sem `www.` e sem ponto final. */
export function normalizeHostname(hostname: string | null | undefined): string {
  const clean = (hostname ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!clean) return "";
  return clean.startsWith("www.") ? clean.slice(4) : clean;
}

/** Igualdade de domínio ou subdomínio seguro (`www.x.com` para `x.com`). */
export function hostnameMatchesDomain(hostname: string, domain: string): boolean {
  const host = normalizeHostname(hostname);
  const target = normalizeHostname(domain);
  if (!host || !target) return false;
  return host === target || host.endsWith(`.${target}`);
}

export type ResolveContext = {
  rawBookmaker?: string | null;
  hostname?: string | null;
  title?: string | null;
};

export type ResolveData = {
  bookmakers: BookmakerRow[];
  aliases: BookmakerAliasRow[];
};

/** Resolução pura e testável (sem banco). */
export function resolveBookmakerFrom(
  data: ResolveData,
  context: ResolveContext,
): ResolvedBookmaker | null {
  const byId = new Map(data.bookmakers.map((row) => [row.id, row]));
  const allowed = (bookmakerId: string): BookmakerRow | null => {
    const row = byId.get(bookmakerId);
    if (!row) return null;
    return isGenericBookmakerName(row.name) ? null : row;
  };

  const domainAliases = data.aliases.filter((a) => a.kind === "domain");
  const labelAliases = data.aliases.filter((a) => a.kind === "label");

  // 1) domínio exato · 2) subdomínio seguro
  const host = normalizeHostname(context.hostname);
  if (host) {
    const exact = domainAliases.filter((a) => normalizeHostname(a.alias) === host);
    const unique = uniqueTarget(exact);
    if (unique) {
      const row = allowed(unique);
      if (row) return { bookmakerId: row.id, name: row.name, source: "domain", confidence: "high" };
    }
    const sub = domainAliases.filter((a) => hostnameMatchesDomain(host, a.alias));
    const uniqueSub = uniqueTarget(sub);
    if (uniqueSub) {
      const row = allowed(uniqueSub);
      if (row) return { bookmakerId: row.id, name: row.name, source: "domain", confidence: "high" };
    }
    // 2b) marca do hostname bate com o nome canônico (br.betano.com -> Betano)
    const labels = host
      .split(".")
      .map((part) => normalizeName(part))
      .filter(Boolean);
    const brandHits = data.bookmakers.filter((row) => {
      const key = normalizeName(row.name);
      if (!key || key.length < 3 || AMBIGUOUS_KEYS.has(key)) return false;
      return labels.some(
        (label) => label === key || (key.length >= 5 && label.length >= key.length && label.includes(key)),
      );
    });
    if (brandHits.length === 1) {
      const row = allowed(brandHits[0]!.id);
      if (row) return { bookmakerId: row.id, name: row.name, source: "domain", confidence: "high" };
    }
    if (brandHits.length > 1) return null;
  }

  const candidates: string[] = [];
  if (context.rawBookmaker?.trim()) candidates.push(context.rawBookmaker);
  if (context.title?.trim()) candidates.push(context.title);

  for (const candidate of candidates) {
    const key = normalizeName(candidate);
    if (!key) continue;

    const aliasHits = labelAliases.filter((a) => normalizeName(a.alias) === key);
    const uniqueAlias = uniqueTarget(aliasHits);
    if (uniqueAlias) {
      const row = allowed(uniqueAlias);
      if (row) return { bookmakerId: row.id, name: row.name, source: "alias", confidence: "high" };
    }
    if (aliasHits.length > 1) return null; // ambíguo: usuário decide

    const nameHits = data.bookmakers.filter((row) => normalizeName(row.name) === key);
    if (nameHits.length === 1) {
      const row = allowed(nameHits[0]!.id);
      if (row) {
        return {
          bookmakerId: row.id,
          name: row.name,
          source: "canonical-name",
          confidence: "high",
        };
      }
    }
    if (nameHits.length > 1) return null;
  }

  return null;
}

function uniqueTarget(rows: BookmakerAliasRow[]): string | null {
  if (rows.length === 0) return null;
  const ids = new Set(rows.map((row) => row.bookmaker_id));
  return ids.size === 1 ? rows[0]!.bookmaker_id : null;
}

export async function loadBookmakerAliasData(
  admin: AliasDbClient,
  userId: string,
): Promise<ResolveData> {
  const [{ data: bookmakers }, { data: aliases }] = await Promise.all([
    admin.from("bookmakers").select("id, name").eq("user_id", userId),
    admin.from("bookmaker_aliases").select("id, bookmaker_id, alias, kind").eq("user_id", userId),
  ]);
  return {
    bookmakers: (bookmakers ?? []) as BookmakerRow[],
    aliases: (aliases ?? []) as BookmakerAliasRow[],
  };
}

/** Resolve a casa canônica do usuário, ou null quando não há certeza. */
export async function resolveBookmakerAlias(
  admin: AliasDbClient,
  userId: string,
  context: ResolveContext,
): Promise<ResolvedBookmaker | null> {
  if (!context.rawBookmaker?.trim() && !context.hostname?.trim() && !context.title?.trim()) {
    return null;
  }
  const data = await loadBookmakerAliasData(admin, userId);
  return resolveBookmakerFrom(data, context);
}
