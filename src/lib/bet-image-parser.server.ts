import { resolveEffectiveOdd, type BoostResolution } from "@/lib/odds-boost";

export type ParsedImageBet = {
  date: string | null;
  bookmaker: string | null;
  tipster: string | null;
  sport: string | null;
  entry: string | null;
  market: string | null;
  /** Odd efetiva final (já com aumento/turbo, quando houver). */
  odds: number | null;
  stake: number | null;
  potential_return: number | null;
  odd_base: number | null;
  boost_percent: number | null;
  boost_amount: number | null;
  boost_label: string | null;
  /** 0 = sem promoção detectada; 1 = promoção clara; entre 0 e 1 = exige revisão. */
  boost_confidence: number;
  needs_review: boolean;
  review_warnings: string[];
};

type VisionResponse = {
  date: string | null;
  bookmaker: string | null;
  tipster: string | null;
  sport: string | null;
  entry: string | null;
  market: string | null;
  odd_base: number | null;
  odd_effective: number | null;
  stake: number | null;
  potential_return: number | null;
  boost_percent: number | null;
  boost_amount: number | null;
  boost_label: string | null;
  boost_confidence: number;
};

type ChatCompletion = {
  choices?: { message?: { content?: string | null } }[];
};

const AI_GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const DEFAULT_VISION_MODEL = "google/gemini-2.5-flash";
const SAO_PAULO_TIMEZONE = "America/Sao_Paulo";

const saoPauloDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: SAO_PAULO_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Data atual (YYYY-MM-DD) em America/Sao_Paulo, calculada em tempo de execução. */
export function currentDateInSaoPaulo(now: Date = new Date()): string {
  return saoPauloDateFormatter.format(now);
}

/** Ano atual em America/Sao_Paulo. */
export function currentYearInSaoPaulo(now: Date = new Date()): string {
  return currentDateInSaoPaulo(now).slice(0, 4);
}


const EXTRACTION_PROMPT = `Você extrai dados de prints de bilhetes de apostas, incluindo apostas MÚLTIPLAS. Analise o bilhete de aposta e retorne SOMENTE um objeto JSON válido, sem markdown.

IMPORTANTE PARA MÚLTIPLAS: Se o bilhete for uma aposta múltipla (vários jogos no mesmo bilhete), no campo "entry" você deve listar TODAS as seleções separadas por " / ". Exemplo: "Team Spirit / Bilibili Gaming / Palmeiras / Barcelona".

REGRA PARA MERCADOS (MUITO IMPORTANTE):
- O campo "market" deve conter os mercados/seleções reais identificados no bilhete.
- Se for múltipla, concatene as seleções separadas por " / ". Exemplo: "Resultado do 1º Tempo / Menos de 0.5 Total de gols / Próximo gol".
- NUNCA use automaticamente textos de interface da casa como nome do mercado.
- Exemplos de textos que NÃO são mercados: "CRIAR APOSTA", "APOSTA TURBINADA", "MÚLTIPLA", "SIMPLES". Se encontrar esses textos, IGNORE-OS e procure o mercado real (ex: "Resultado Final", "Ambas Marcam", etc).

REGRA DE OURO: nunca invente valores. Se algum campo não puder ser identificado com segurança, retorne null para esse campo.

REGRA DE INFERÊNCIA DE ESPORTE:
Se o campo "sport" não estiver explícito, use o campo "entry", "market" e os nomes dos times/competidores para determinar a modalidade.
- "Manchester City x Bournemouth" -> "Futebol"
- "Palmeiras x Flamengo" -> "Futebol"
- "Mais de 2.5 gols" -> "Futebol"
- "Lakers x Celtics" -> "Basquete"
- "Novak Djokovic" -> "Tênis"
- Se houver múltiplos esportes no mesmo bilhete, retorne null para "sport".
- Se não houver evidência clara, retorne null.

PROMOÇÕES DE ODDS (QUALQUER CASA): o bilhete pode ter "Aposta Turbinada", "Ganhos aumentados de 25%", "Boost", "Bônus de odds", "Super Odds" ou equivalente. Os percentuais variam (25%, 30%, 35%, 50%…). Nunca aplique uma regra fixa por casa: procure os rótulos e os valores financeiros exibidos.

Formato obrigatório:
{
  "bookmaker": null,
  "entry": null,
  "sport": null,
  "market": null,
  "date": null,
  "odd_base": null,
  "odd_effective": null,
  "stake": null,
  "potential_return": null,
  "boost_percent": null,
  "boost_amount": null,
  "boost_label": null,
  "boost_confidence": 0,
  "tipster": null
}

Definições dos campos:
- bookmaker: casa de apostas identificada no bilhete.
- entry: evento/jogo principal (ex: "Time A x Time B").
- sport: modalidade esportiva (ex: "Futebol", "Basquete").
- market: mercado/aposta realizada (ex: "Resultado Final", "Mais de 2.5 gols"). NUNCA use "Criar Aposta" ou "Múltipla" aqui.
- date: data do evento no formato YYYY-MM-DD. REGRA CRÍTICA: Se o ano não estiver visível na imagem (ex: "23/08"), NÃO invente um ano antigo (como 2023). Use o contexto da data atual fornecida na legenda/contexto para completar o ano. Se a imagem contiver MÚLTIPLAS seleções com datas diferentes, retorne a data da PRIMEIRA seleção ou a data do bilhete.
- odd_base: odd exibida antes do turbo/aumento, quando isso estiver claro (número). Se não houver promoção, é a odd total do bilhete.
- odd_effective: odd final já com o aumento, SOMENTE se o print mostrar esse número explicitamente. Caso contrário, null.
- stake: valor efetivamente apostado (número). Rótulos como "Aposta", "Valor total da aposta", "Valor apostado" são SEMPRE a stake, copie o número exatamente como aparece. NUNCA divida esse valor pela odd. Nunca confunda com saldo, lucro ou retorno.
- potential_return: o valor de retorno exibido no print (rótulos como "Prêmios", "Ganho total", "Retorno total", "Pagamento potencial"), copiado EXATAMENTE como aparece. NÃO some o bônus/turbo você mesmo: se o print mostrar o retorno e o bônus separados (ex.: "Prêmios R$252,00" e "+R$33,00"), retorne 252 aqui e 33 em boost_amount. Nunca retorne o lucro isolado. Se o bilhete estiver PERDIDO/red e não exibir ganho (ou exibir R$0,00), retorne null aqui — não é erro; a promoção de turbo ainda deve ser lida normalmente.
- boost_percent: percentual do aumento, apenas o número, sem o símbolo %.
- boost_amount: apenas o acréscimo em reais gerado pela promoção (ex.: "+R$40,00").
- boost_label: o texto da promoção como aparece no print (ex.: "Ganhos aumentados de 25%").
- boost_confidence: 0 se não houver promoção, 1 se a promoção e seus valores estiverem legíveis, 0.5 se houver dúvida.
- Todos os campos de promoção devem ser null quando não forem legíveis. Nunca invente valores.
- tipster: utilize a legenda fornecida quando disponível; caso contrário, null.`;

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").replace(/^[\s,:-]+|[\s,:-]+$/g, "").trim();
  return clean || null;
}

function numberFromVision(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const compact = value.replace(/[^0-9,.-]/g, "").trim();
  if (!compact) return null;
  const normalized = compact.includes(",") ? compact.replace(/\./g, "").replace(",", ".") : compact;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseJsonObject(content: string | null | undefined): VisionResponse {
  if (!content) throw new Error("A IA não retornou dados de leitura.");
  let parsed: any;
  try {
    parsed = JSON.parse(content);
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("A IA não retornou um JSON válido.");
    parsed = JSON.parse(match[0]);
  }
  
  let date = cleanText(parsed.date);

  // Normalização de data: sem ano na imagem usamos o ano atual em São Paulo.
  if (date && date.includes("/")) {
    const parts = date.split("/");
    const d = parts[0];
    const m = parts[1];
    const y = parts[2];

    if (parts.length === 2 && d && m) {
      date = `${currentYearInSaoPaulo()}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    } else if (parts.length === 3 && d && m && y) {
      let year = y;
      if (year.length === 2) year = `20${year}`;
      date = `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
  }


  return {
    bookmaker: cleanText(parsed.bookmaker),
    entry: cleanText(parsed.entry),
    sport: cleanText(parsed.sport),
    market: cleanText(parsed.market),
    date: date,
    odd_base: numberFromVision(parsed.odd_base ?? parsed.odds),
    odd_effective: numberFromVision(parsed.odd_effective),
    stake: numberFromVision(parsed.stake),
    potential_return: numberFromVision(parsed.potential_return),
    boost_percent: numberFromVision(parsed.boost_percent),
    boost_amount: numberFromVision(parsed.boost_amount),
    boost_label: cleanText(parsed.boost_label),
    boost_confidence: numberFromVision(parsed.boost_confidence) ?? 0,
    tipster: cleanText(parsed.tipster),
  };
}

async function requestVisionJson(systemPrompt: string, userText: string, dataUrl: string, lovableKey: string | undefined) {
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");
  
  console.log(`[IA] Iniciando chamada com modelo: ${DEFAULT_VISION_MODEL}`);
  const startTime = Date.now();
  
  const response = await fetch(AI_GATEWAY_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: DEFAULT_VISION_MODEL,
      temperature: 0,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            { type: "text", text: userText },
            { type: "image_url", image_url: { url: dataUrl, detail: "high" } },
          ],
        },
      ],
    }),
  });

  const duration = Date.now() - startTime;
  const text = await response.text();

  if (response.status === 429) {
    console.error(`[IA] Rate limit atingido para ${DEFAULT_VISION_MODEL}`);
    throw new Error("O leitor de imagens atingiu o limite temporário (Rate Limit). Aguarde um minuto e tente novamente.");
  }

  if (!response.ok) {
    console.error(`[IA] Erro ${response.status} após ${duration}ms: ${text}`);
    throw new Error("Não consegui processar esta imagem agora. Tente novamente em instantes.");
  }

  console.log(`[IA] Sucesso com modelo ${DEFAULT_VISION_MODEL} em ${duration}ms`);
  const completion = JSON.parse(text) as ChatCompletion;
  const content = completion.choices?.[0]?.message?.content;
  console.log(`[IA] Resposta bruta (content):`, content);
  return parseJsonObject(content);
}

export async function parseBetFromImageWithVerification(
  dataUrl: string,
  caption: string | undefined,
  lovableKey: string | undefined,
  options?: { referenceDate?: string },
): Promise<ParsedImageBet> {
  console.log(`[IA] Iniciando extração com verificação...`);
  const extracted = await requestVisionJson(
    EXTRACTION_PROMPT,
    `Extraia os dados deste bilhete. Data de referência (hoje): ${options?.referenceDate || currentDateInSaoPaulo()}.${caption?.trim() ? `\nLegenda fornecida pelo usuário: ${caption.trim()}` : ""}`,
    dataUrl,
    lovableKey
  );

  const boost: BoostResolution = resolveEffectiveOdd({
    oddBase: extracted.odd_base,
    oddEffective: extracted.odd_effective,
    stake: extracted.stake,
    potentialReturn: extracted.potential_return,
    boostPercent: extracted.boost_percent,
    boostAmount: extracted.boost_amount,
    boostLabel: extracted.boost_label,
  });

  let stake = boost.stake;
  // Stake ausente: deduz pelo retorno total e pela odd efetiva.
  if (stake === null && boost.odd && boost.odd > 0 && boost.potentialReturn) {
    stake = Math.round((boost.potentialReturn / boost.odd) * 100) / 100;
  }

  const result: ParsedImageBet = {
    date: extracted.date,
    bookmaker: extracted.bookmaker,
    tipster: extracted.tipster,
    sport: extracted.sport,
    entry: extracted.entry,
    market: extracted.market,
    odds: boost.odd,
    stake,
    potential_return: boost.potentialReturn,
    odd_base: boost.oddBase,
    boost_percent: boost.boostPercent,
    boost_amount: boost.boostAmount,
    boost_label: boost.boostLabel,
    boost_confidence: boost.hasBoost
      ? boost.needsReview
        ? 0.5
        : (extracted.boost_confidence || 1)
      : 0,
    needs_review: boost.needsReview,
    review_warnings: boost.warnings,
  };

  if (!result.entry || result.odds === null || result.stake === null) {
    throw new Error("Não consegui confirmar entrada, odd e stake nesta imagem. Envie uma print mais nítida ou como arquivo.");
  }

  return result;
}

export async function parseBetFromImage(
  dataUrl: string,
  caption: string | undefined,
  options?: { referenceDate?: string },
): Promise<ParsedImageBet> {
  const lovableKey = process.env['LOVABLE_API_KEY'];
  return parseBetFromImageWithVerification(dataUrl, caption, lovableKey, options);
}

// Keep export for normalization if needed by webhook, but simplified
export function normalizeSportForStorage(value: string | null | undefined): string | null {
  if (!value) return null;
  return cleanText(value);
}