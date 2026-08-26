// Heurística de detecção de apostas múltiplas a partir dos dados existentes.
// Não altera registros: apenas interpreta os textos de `entry` e `market`.

const GAME_SEPARATORS = /\s*(?:\/|\||\+|;|\n)\s*/g;

/** Um "jogo" costuma vir como "Time A x Time B". Só isso conta como confronto. */
function looksLikeMatch(text: string): boolean {
  return /\S\s+(?:x|vs\.?|×)\s+\S/i.test(text);
}

/**
 * Divide a `entry` em confrontos. A barra "/" só separa jogos quando os dois
 * lados parecem confrontos ("A x B / C x D"); em mercados como
 * "Mais de 7.5 Chutes / Mais de 1 Escanteio" nada é separado.
 */
export function splitGames(entry: string | null | undefined): string[] {
  const raw = (entry ?? "").trim();
  if (!raw) return [];
  const chunks = raw
    .split(GAME_SEPARATORS)
    .map((piece) => piece.trim())
    .filter(Boolean);
  const matches = chunks.filter(looksLikeMatch);
  if (matches.length > 1) return matches;
  return [raw];
}

/** Linhas de mercado, uma por seleção. */
export function splitMarketLines(market: string | null | undefined): string[] {
  const raw = (market ?? "").trim();
  if (!raw) return [];
  return raw
    .split(GAME_SEPARATORS)
    .map((piece) => piece.trim())
    .filter(Boolean);
}

export type BetShape = { entry?: string | null; market?: string | null };

export type MultipleInfo = {
  isMultiple: boolean;
  games: string[];
  marketLines: string[];
  count: number;
};

export function multipleInfo(bet: BetShape): MultipleInfo {
  const games = splitGames(bet.entry);
  const marketLines = splitMarketLines(bet.market);
  const count = games.length;
  return { isMultiple: count > 1, games, marketLines, count };
}
