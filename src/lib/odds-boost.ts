// Regra pura e testável de odds turbinadas / ganhos aumentados.
// Independente de casa de apostas: usa apenas rótulos e valores financeiros.

export type BoostInput = {
  oddBase?: number | null;
  oddEffective?: number | null;
  stake?: number | null;
  potentialReturn?: number | null;
  boostPercent?: number | null;
  boostAmount?: number | null;
  boostLabel?: string | null;
};

export type BoostSource = "potential_return" | "boost_amount" | "boost_percent" | "odd_base";

export type BoostResolution = {
  /** Odd efetiva a registrar (retorno real do bilhete). */
  odd: number | null;
  oddBase: number | null;
  stake: number | null;
  potentialReturn: number | null;
  boostPercent: number | null;
  boostAmount: number | null;
  boostLabel: string | null;
  /** De onde saiu a odd efetiva. */
  source: BoostSource;
  hasBoost: boolean;
  /** Exige revisão manual: promoção detectada sem regra clara ou dados divergentes. */
  needsReview: boolean;
  warnings: string[];
};

const BOOST_LABEL = /(turbinad|aumentad|aument|boost|bonus\s+de\s+odds?|super\s*odd|odd\s*extra)/i;
const PROFIT_LABEL = /(ganho|lucro|premio)/i;
// Rótulos de turbo aplicam o percentual sobre o lucro (Aposta Turbinada, CA turbinada, +25% turbo…).
const TURBO_LABEL = /(turbinad|turbo|aumentad)/i;

/** Remove acentos para comparar rótulos sem depender da composição Unicode. */
function foldLabel(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Converte números em formato brasileiro ("1.234,56") ou internacional. */
export function parseMoneyNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const compact = value.replace(/[^0-9,.-]/g, "").trim();
  if (!compact) return null;
  let normalized = compact;
  if (compact.includes(",")) {
    normalized = compact.replace(/\./g, "").replace(",", ".");
  } else {
    const parts = compact.split(".");
    // "1.234" => milhar; "2.60" => decimal
    if (parts.length > 2) normalized = parts.join("");
    else if (parts.length === 2 && parts[1]!.length === 3) normalized = parts.join("");
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function positive(value: unknown): number | null {
  const parsed = parseMoneyNumber(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

/** É rótulo de promoção de odds (turbinada, ganhos aumentados, boost, bônus de odds…). */
export function isBoostLabel(label: string | null | undefined): boolean {
  return typeof label === "string" && BOOST_LABEL.test(foldLabel(label));
}

/** Resolve a odd efetiva final segundo a prioridade: retorno total > aumento em R$ > percentual sobre o lucro. */
export function resolveEffectiveOdd(input: BoostInput): BoostResolution {
  const oddBase = positive(input.oddBase) ?? positive(input.oddEffective);
  const stake = positive(input.stake);
  const potentialReturn = positive(input.potentialReturn);
  const boostAmount = positive(input.boostAmount);
  const boostPercent = positive(input.boostPercent);
  const boostLabel =
    typeof input.boostLabel === "string" && input.boostLabel.trim()
      ? input.boostLabel.trim()
      : null;

  const hasBoost = Boolean(boostAmount || boostPercent || isBoostLabel(boostLabel));
  const warnings: string[] = [];

  // Retorno base = odd base x stake. Quando o print mostra o retorno SEM o bônus
  // (ex.: "Prêmios R$252,00" com "+R$33,00" separado), o retorno final é a soma.
  const baseReturn = oddBase && stake ? round2(oddBase * stake) : null;
  let finalReturn = potentialReturn;
  let bonusSeparate = false;
  if (potentialReturn && boostAmount && baseReturn) {
    const tolerance = Math.max(0.05, baseReturn * 0.01);
    if (Math.abs(potentialReturn - baseReturn) <= tolerance) {
      finalReturn = round2(potentialReturn + boostAmount);
      bonusSeparate = true;
    }
  }

  const fromReturn = stake && finalReturn && finalReturn > 0 ? round2(finalReturn / stake) : null;
  const fromAmount =
    oddBase && stake && boostAmount ? round2(oddBase + boostAmount / stake) : null;
  const percentAppliesToProfit = isBoostLabel(boostLabel)
    ? PROFIT_LABEL.test(foldLabel(boostLabel!)) || TURBO_LABEL.test(foldLabel(boostLabel!))
    : false;
  const percentOnProfitExact =
    oddBase && boostPercent && percentAppliesToProfit
      ? 1 + (oddBase - 1) * (1 + boostPercent / 100)
      : null;
  const percentOnProfit = percentOnProfitExact !== null ? round2(percentOnProfitExact) : null;


  // Divergência material entre fontes: sinaliza revisão, sem conversão silenciosa.
  const candidates = [fromReturn, fromAmount, percentOnProfit].filter(
    (value): value is number => value !== null,
  );
  if (!bonusSeparate && candidates.length > 1) {
    const min = Math.min(...candidates);
    const max = Math.max(...candidates);
    if (max - min > 0.02) {
      warnings.push(
        "Os valores do print divergem entre retorno total, odd base e bônus. Confira a odd antes de salvar.",
      );
    }
  }


  let odd: number | null = null;
  let source: BoostSource = "odd_base";
  if (fromReturn && fromReturn > 1) {
    odd = fromReturn;
    source = "potential_return";
  } else if (fromAmount && fromAmount > 1) {
    odd = fromAmount;
    source = "boost_amount";
  } else if (percentOnProfit && percentOnProfit > 1) {
    odd = percentOnProfit;
    source = "boost_percent";
  } else {
    odd = oddBase;
    source = "odd_base";
  }

  // Promoção detectada mas sem base de cálculo confiável: manter odd visível e revisar.
  const unresolvedBoost = hasBoost && source === "odd_base";
  if (unresolvedBoost) {
    warnings.push(
      "Identifiquei uma promoção de odds, mas não consegui calcular a odd efetiva. Revise manualmente.",
    );
  }

  // Sem retorno exibido (ex.: bilhete perdido), o retorno potencial vem da odd efetiva.
  const oddForReturn = source === "boost_percent" ? percentOnProfitExact : odd;
  const resolvedReturn =
    finalReturn ??
    potentialReturn ??
    (oddForReturn && stake ? round2(oddForReturn * stake) : null);

  return {
    odd,
    oddBase,
    stake,
    potentialReturn: resolvedReturn,
    boostPercent,
    boostAmount,
    boostLabel,
    source,
    hasBoost,
    needsReview: warnings.length > 0,
    warnings,
  };
}
