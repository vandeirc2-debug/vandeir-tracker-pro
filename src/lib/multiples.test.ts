import { describe, expect, it } from "vitest";
import { multipleInfo, splitGames, splitMarketLines } from "./multiples";

describe("splitGames", () => {
  it("não separa mercados com barra em aposta simples", () => {
    const entry =
      "1º Tempo - Vasco da Gama - Mais de 7.5 Chutes / Mais de 1 Escanteios no 1º Tempo";
    expect(splitGames(entry)).toEqual([entry]);
  });

  it("separa múltipla com vários confrontos", () => {
    expect(splitGames("Vasco x Vitória / Palmeiras x Santos / Bzenec x Trinec")).toEqual([
      "Vasco x Vitória",
      "Palmeiras x Santos",
      "Bzenec x Trinec",
    ]);
  });

  it("aceita 'vs' e '+' como separadores de confronto", () => {
    expect(splitGames("Real Madrid vs Barcelona + Bayern vs Dortmund")).toHaveLength(2);
  });

  it("aposta simples com um confronto continua uma linha", () => {
    expect(splitGames("Palmeiras x Santos")).toEqual(["Palmeiras x Santos"]);
  });

  it("entrada vazia", () => {
    expect(splitGames("")).toEqual([]);
    expect(splitGames(null)).toEqual([]);
  });
});

describe("splitMarketLines", () => {
  it("quebra as seleções do mercado", () => {
    expect(splitMarketLines("Over 2.5 / Ambas marcam")).toEqual(["Over 2.5", "Ambas marcam"]);
  });
});

describe("multipleInfo", () => {
  it("marca múltipla apenas com mais de um jogo", () => {
    expect(multipleInfo({ entry: "A x B / C x D", market: "Over / Under" }).isMultiple).toBe(true);
    expect(multipleInfo({ entry: "A x B", market: "Over 2.5 / Handicap" }).isMultiple).toBe(false);
  });
});
