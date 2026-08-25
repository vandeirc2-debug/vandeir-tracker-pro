// Pure parsing of the caption sent with a bet screenshot on Telegram.
export type CaptionParts = {
  bookmaker: string | null;
  tipster: string | null;
  bankroll: string | null;
  sport: string | null;
};

export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const PREFIXES: { field: keyof CaptionParts; test: RegExp }[] = [
  { field: "bookmaker", test: /^(?:c|casa|casas|🏠)\s*[:-]\s*/i },
  { field: "tipster", test: /^(?:t|tipster|tip|👤)\s*[:-]\s*/i },
  { field: "bankroll", test: /^(?:b|banca|bank|💰)\s*[:-]\s*/i },
  { field: "sport", test: /^(?:s|esporte|sport|⚽)\s*[:-]\s*/i },
];

const COMMON_SPORTS = [
  "futebol", "basquetebol", "basquete", "tenis", "tennis", "volei", "voleibol",
  "futsal", "mma", "ufc", "boxe", "e-sports", "esports", "futebol americano", "nfl", "nba", "hoquei",
  "formula 1", "f1", "automobilismo", "corrida",
];

function matchesBookmaker(line: string, knownBookmakers: string[]): boolean {
  const target = normalizeName(line);
  if (!target) return false;
  return knownBookmakers.some((name) => {
    const known = normalizeName(name);
    if (!known) return false;
    return known === target || known.includes(target) || target.includes(known);
  });
}

function matchesSport(line: string): boolean {
  const target = normalizeName(line);
  return COMMON_SPORTS.some(s => normalizeName(s) === target || target.includes(normalizeName(s)));
}

function canonicalCaptionSport(value: string): string {
  const normalized = normalizeName(value);
  if (["formula1", "f1", "automobilismo", "corrida"].includes(normalized)) return "Fórmula 1";
  return value;
}

export function parseCaption(
  caption: string | undefined | null,
  knownBookmakers: string[],
): CaptionParts {
  const parts: CaptionParts = { bookmaker: null, tipster: null, bankroll: null, sport: null };
  if (!caption) return parts;

  const lines = caption
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("/"));

  const plain: string[] = [];
  for (const line of lines) {
    const prefix = PREFIXES.find((item) => item.test.test(line));
    if (prefix) {
      const value = line.replace(prefix.test, "").trim();
      if (value && !parts[prefix.field]) {
        parts[prefix.field] = prefix.field === "sport" ? canonicalCaptionSport(value) : value;
      }
      continue;
    }
    if (plain.length < 3) plain.push(line);
  }

  // Convenção do usuário: 1ª linha sem prefixo = casa de aposta, 2ª linha = tipster.
  const remaining: string[] = [];
  for (const line of plain) {
    if (!parts.sport && matchesSport(line)) {
      parts.sport = canonicalCaptionSport(line);
      continue;
    }
    remaining.push(line);
  }

  // User preference: when two plain lines are provided, 1st is bookmaker, 2nd is tipster.
  // This logic is strict for exactly two lines.
  if (remaining.length === 2 && !parts.bookmaker && !parts.tipster) {
    parts.bookmaker = remaining[0] ?? null;
    parts.tipster = remaining[1] ?? null;
  } else {
    for (const line of remaining) {
      if (!parts.bookmaker) {
        parts.bookmaker = line;
        continue;
      }
      if (!parts.tipster) {
        parts.tipster = line;
        continue;
      }
      parts.tipster = `${parts.tipster} ${line}`.trim();
    }
  }

  // Se só houver uma linha e ela não parecer casa conhecida, ainda assim é a casa
  // (a convenção manda a casa primeiro), então nada mais a fazer aqui.
  void matchesBookmaker;

  return parts;
}

export function captionHasBookmakerMatch(line: string, knownBookmakers: string[]): boolean {
  return matchesBookmaker(line, knownBookmakers);
}
