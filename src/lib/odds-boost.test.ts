import { describe, expect, it } from "vitest";
import { isBoostLabel, parseMoneyNumber, resolveEffectiveOdd } from "@/lib/odds-boost";

describe("parseMoneyNumber", () => {
  it("lê valores brasileiros e internacionais", () => {
    expect(parseMoneyNumber("R$100,00")).toBe(100);
    expect(parseMoneyNumber("R$ 1.234,56")).toBe(1234.56);
    expect(parseMoneyNumber("2,60")).toBe(2.6);
    expect(parseMoneyNumber("2.60")).toBe(2.6);
    expect(parseMoneyNumber("1.234")).toBe(1234);
    expect(parseMoneyNumber("+R$40,00")).toBe(40);
    expect(parseMoneyNumber("")).toBeNull();
  });
});

describe("isBoostLabel", () => {
  it("reconhece promoções de qualquer casa", () => {
    for (const label of [
      "Aposta Turbinada",
      "Ganhos aumentados de 25%",
      "Odds Boost",
      "Bônus de odds",
      "Super Odds",
    ]) {
      expect(isBoostLabel(label)).toBe(true);
    }
    expect(isBoostLabel("Criar Aposta")).toBe(false);
    expect(isBoostLabel(null)).toBe(false);
  });
});

describe("resolveEffectiveOdd", () => {
  it("usa retorno total / stake como fonte principal", () => {
    const result = resolveEffectiveOdd({
      oddBase: 2.6,
      stake: 100,
      potentialReturn: 300,
      boostPercent: 25,
      boostAmount: 40,
      boostLabel: "Ganhos aumentados de 25%",
    });
    expect(result.odd).toBe(3);
    expect(result.oddBase).toBe(2.6);
    expect(result.boostAmount).toBe(40);
    expect(result.source).toBe("potential_return");
    expect(result.needsReview).toBe(false);
  });

  it("usa aumento em reais quando não há retorno total", () => {
    const result = resolveEffectiveOdd({
      oddBase: 2.6,
      stake: 100,
      boostAmount: 40,
      boostLabel: "Aposta Turbinada",
    });
    expect(result.odd).toBe(3);
    expect(result.source).toBe("boost_amount");
  });

  it("aplica percentual sobre o lucro quando é a única informação", () => {
    const result = resolveEffectiveOdd({
      oddBase: 2.6,
      boostPercent: 25,
      boostLabel: "Ganhos aumentados de 25%",
    });
    expect(result.odd).toBe(3);
    expect(result.source).toBe("boost_percent");
  });

  it("cobre percentuais variados sobre o lucro", () => {
    const cases: [number, number][] = [
      [30, 3.08],
      [35, 3.16],
      [50, 3.4],
    ];
    for (const [percent, expected] of cases) {
      const result = resolveEffectiveOdd({
        oddBase: 2.6,
        boostPercent: percent,
        boostLabel: `Ganhos aumentados de ${percent}%`,
      });
      expect(result.odd).toBe(expected);
    }
  });

  it("mantém a odd quando não há promoção", () => {
    const result = resolveEffectiveOdd({ oddBase: 1.85, stake: 50 });
    expect(result.odd).toBe(1.85);
    expect(result.hasBoost).toBe(false);
    expect(result.needsReview).toBe(false);
    expect(result.source).toBe("odd_base");
  });

  it("usa retorno total mesmo sem promoção declarada", () => {
    const result = resolveEffectiveOdd({ oddBase: 1.85, stake: 50, potentialReturn: 92.5 });
    expect(result.odd).toBe(1.85);
  });

  it("não inventa conta quando a promoção é incompleta", () => {
    const result = resolveEffectiveOdd({
      oddBase: 2.6,
      boostLabel: "Aposta Turbinada",
    });
    expect(result.odd).toBe(2.6);
    expect(result.hasBoost).toBe(true);
    expect(result.needsReview).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it("não aplica percentual quando o texto não indica ganhos/lucro", () => {
    const result = resolveEffectiveOdd({ oddBase: 2.6, boostPercent: 25, boostLabel: "Boost" });
    expect(result.odd).toBe(2.6);
    expect(result.needsReview).toBe(true);
  });

  it("sinaliza divergência material entre as fontes", () => {
    const result = resolveEffectiveOdd({
      oddBase: 2.6,
      stake: 100,
      potentialReturn: 300,
      boostAmount: 90,
      boostLabel: "Ganhos aumentados",
    });
    expect(result.odd).toBe(3);
    expect(result.needsReview).toBe(true);
    expect(result.warnings[0]).toMatch(/divergem/i);
  });

  it("aceita strings em formato brasileiro", () => {
    const result = resolveEffectiveOdd({
      oddBase: "2,60" as never,
      stake: "R$100,00" as never,
      potentialReturn: "R$300,00" as never,
      boostLabel: "Ganhos aumentados de 25%",
      boostPercent: "25" as never,
      boostAmount: "+R$40,00" as never,
    });
    expect(result.odd).toBe(3);
    expect(result.boostPercent).toBe(25);
  });
});

describe("casos reais de casas", () => {
  it("Betano: prêmios são retorno base e o bônus soma ao final", () => {
    const result = resolveEffectiveOdd({
      oddBase: 2.1,
      stake: 120,
      potentialReturn: 252,
      boostPercent: 25,
      boostAmount: 33,
      boostLabel: "Criar Aposta Turbinada +25%",
    });
    expect(result.odd).toBe(2.38);
    expect(result.potentialReturn).toBe(285);
    expect(result.needsReview).toBe(false);
    expect(result.warnings).toHaveLength(0);
  });

  it("4Play: ganho total é o retorno final", () => {
    const result = resolveEffectiveOdd({
      oddBase: 3.6,
      stake: 19,
      potentialReturn: 80.75,
    });
    expect(result.odd).toBe(4.25);
    expect(result.needsReview).toBe(false);
  });

  it("Esportiva: bilhete perdido com aposta turbinada +25%", () => {
    const result = resolveEffectiveOdd({
      oddBase: 3.33,
      stake: 120,
      boostPercent: 25,
      boostLabel: "Aposta turbinada +25%",
    });
    expect(result.stake).toBe(120);
    expect(result.odd).toBe(3.91);
    expect(result.potentialReturn).toBe(469.2);
    expect(result.needsReview).toBe(false);
  });

  it("Pagol: CA turbinada +25% sem ganho exibido", () => {
    const result = resolveEffectiveOdd({
      oddBase: 4,
      stake: 34,
      boostPercent: 25,
      boostLabel: "CA turbinada +25%",
    });
    expect(result.stake).toBe(34);
    expect(result.odd).toBe(4.75);
    expect(result.potentialReturn).toBe(161.5);
    expect(result.needsReview).toBe(false);
  });
});
