// Server-only helpers for the Telegram bot integration.
import { createHash, timingSafeEqual } from "crypto";
import { parseBetFromImageWithVerification } from "@/lib/bet-image-parser.server";

function botToken(): string | undefined {
  return process.env["TELEGRAM_BOT_TOKEN"];
}

export function deriveWebhookSecret(): string {
  const token = botToken();
  if (!token) return "disabled";
  return createHash("sha256").update(`telegram-webhook:${token}`).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function telegram(method: string, body: unknown) {
  const token = botToken();
  if (!token) {
    const error = new Error("Configuração do Telegram ausente");
    (error as any).isConfigError = true;
    (error as any).silent = true;
    throw error;
  }
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Telegram ${method} failed [${response.status}]: ${text}`);
  const json = JSON.parse(text) as { ok: boolean; description?: string; result?: unknown };
  if (!json.ok) throw new Error(`Telegram ${method} error: ${json.description ?? "unknown"}`);
  return json.result;
}

export async function sendMessage(chatId: number, text: string, replyMarkup?: unknown) {
  return telegram("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", ...(replyMarkup ? { reply_markup: replyMarkup } : {}) });
}

export async function setWebhook(webhookUrl: string) {
  return telegram("setWebhook", {
    url: webhookUrl,
    secret_token: deriveWebhookSecret(),
    allowed_updates: ["message", "edited_message", "callback_query"],
    drop_pending_updates: false,
  });
}

export async function answerCallback(callbackId: string, text: string) {
  try {
    await telegram("answerCallbackQuery", { callback_query_id: callbackId, text });
  } catch (error) {
    console.error("answerCallbackQuery failed", error);
  }
}

export async function editMessageText(chatId: number, messageId: number, text: string, replyMarkup?: unknown) {
  try {
    await telegram("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: "HTML",
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (error) {
    console.error("editMessageText failed", error);
  }
}

export async function downloadPhotoAsDataUrl(fileId: string): Promise<string> {
  const token = botToken();
  if (!token) {
    throw new Error("O leitor de imagens não está configurado. Configure as chaves de API para continuar.");
  }
  console.log(`[TELEGRAM] Buscando informações do arquivo file_id: ${fileId}`);
  const file = (await telegram("getFile", { file_id: fileId })) as { file_path?: string };
  if (!file?.file_path) {
    console.error(`[TELEGRAM] getFile não retornou file_path para o ID: ${fileId}`);
    throw new Error("Não foi possível localizar o caminho do arquivo no Telegram.");
  }
  console.log(`[TELEGRAM] Baixando arquivo de: https://api.telegram.org/file/bot${token.slice(0, 5)}.../${file.file_path}`);
  const response = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
  if (!response.ok) {
    const errorBody = await response.text();
    console.error(`[TELEGRAM] Falha no download do arquivo: ${response.status} - ${errorBody}`);
    throw new Error(`Telegram file download failed: ${response.status}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  console.log(`[TELEGRAM] Download concluído: ${arrayBuffer.byteLength} bytes`);
  const bytes = Buffer.from(arrayBuffer);
  const contentType = response.headers.get("content-type")?.split(";")[0];
  const extension = file.file_path.split(".").pop()?.toLowerCase();
  const mimeByExtension: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
  };
  const mimeType = contentType?.startsWith("image/") ? contentType : mimeByExtension[extension ?? ""] ?? "image/jpeg";
  return `data:${mimeType};base64,${bytes.toString("base64")}`;
}

export type ParsedBet = {
  date: string | null;
  bookmaker: string | null;
  tipster: string | null;
  sport: string | null;
  entry: string | null;
  market: string | null;
  odds: number | null;
  stake: number | null;
  potential_return: number | null;
};

export async function parseBetFromImage(
  dataUrl: string,
  caption?: string,
  options?: { referenceDate?: string },
): Promise<ParsedBet> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");
  return parseBetFromImageWithVerification(dataUrl, caption, lovableKey, options);
}

/* Legacy single-pass parser kept in history only. The production parser above reads
 * high-detail images twice and validates the structured response before saving.
const SYSTEM_PROMPT = `Você é um tipster profissional de elite. Sua missão é ler bilhetes de apostas e estruturar os dados perfeitamente em JSON. Você NÃO COPIA o texto cru da casa de aposta, você o INTERPRETA e RESUME de forma limpa e muito profissional.

ESTRUTURA JSON OBRIGATÓRIA:
{"bet_date":null,"bookmaker":null,"tipster":null,"sport":null,"competition":null,"entry":"string","market":"string","odd":0.0,"stake":0.0,"status":"pendente"}

REGRA DE SEPARAÇÃO (MUITO IMPORTANTE):
- "entry" (Entrada): DEVE conter o nome do jogo E TAMBÉM as seleções/palpites que foram feitos, resumidos e unidos pelo sinal " + ". Remova textos inúteis como "(Handicap - Resultado Final)".
- "market" (Mercado): DEVE conter APENAS o nome da categoria. NUNCA coloque os palpites aqui.

EXEMPLO 1 (Para apostas Bet Builder/Criar Aposta):
Se ler: Jogo São Paulo x Bolívar. Seleções: São Paulo -1 (Handicap), Mais de 1.5 (Gols), 2-6 (Total de Gols).
COMO VOCÊ DEVE RETORNAR NO JSON:
- "entry": "São Paulo x Bolívar - São Paulo -1 + Mais de 1.5 Gols + 2 a 6 Gols"
- "market": "Criar Aposta"

EXEMPLO 2 (Para apostas simples):
- "entry": "Flamengo x Vasco - Flamengo Vence"
- "market": "Resultado Final"

OUTRAS REGRAS:
1. SPORT: Deduza pelos times (Futebol, Basquetebol, Tênis, etc).
2. TIPO DA APOSTA: Considere tudo como aposta simples (Não use a palavra múltipla).
3. VALORES: odd e stake como float (ex: 90.00). Retorne null se não achar a stake.
4. SEGURANÇA: NUNCA retorne dados dos times Pachuca ou Puebla.`;

export async function parseBetFromImage(dataUrl: string, caption?: string): Promise<ParsedBet> {
  const { lovableKey } = keys();
  
  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "openai/gpt-4o-mini",
      temperature: 0.0,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: [{ type: "text", text: "Extraia os dados desta aposta interpretando de forma profissional e enxuta: " + (caption || "") }, { type: "image_url", image_url: { url: dataUrl } }] }
      ],
    }),
  });

  const text = await response.text();
  if (!response.ok) throw new Error("Erro na API de visão da IA.");

  const json = JSON.parse(text) as { choices?: { message?: { content?: string } }[] };
  const content = json.choices?.[0]?.message?.content ?? "";
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("Não consegui identificar os dados. Envie a print como ARQUIVO (documento).");
  
  const parsed = JSON.parse(match[0]) as Partial<ParsedBet>;
  const rawString = JSON.stringify(parsed).toLowerCase();
  
  if (rawString.includes("pachuca") || rawString.includes("puebla")) {
      throw new Error("⚠️ A API do Gateway retornou um erro de leitura (fallback). Por favor, envie esta imagem como **ARQUIVO** para forçar a leitura correta.");
  }

  // --- Limpeza Limpa e Direta ---
  let entry = parsed.entry ?? null;
  if (entry) {
    entry = entry.replace(/^[\s\,\-\:]+|[\s\,\-\:]+$/g, '').trim();
    if (!entry) entry = "Aposta enviada pelo Telegram";
  }

  let market = parsed.market ?? null;
  if (market) {
    market = market.replace(/^[\s\,\-\:]+|[\s\,\-\:]+$/g, '').trim();
  }

  // FILTRO SEGURO PARA O ESPORTE
  let sport = parsed.sport ?? null;
  if (sport) {
    const lowerSport = sport.toLowerCase();
    if (lowerSport.includes("esportiva") || lowerSport.includes("bet") || lowerSport.includes("sorte")) {
      const marketText = (parsed.market || parsed.entry || "").toLowerCase();
      if (marketText.match(/escanteio|gol|marcam|chute|cartão|cartao|tempo|chutes/)) {
        sport = "Futebol";
      } else {
        sport = null;
      }
    }
  }

  return {
    bet_date: parsed.bet_date ?? null,
    bookmaker: parsed.bookmaker ?? null,
    tipster: parsed.tipster ?? null,
    sport: sport,
    competition: parsed.competition ?? null,
    entry: entry ?? "Aposta enviada pelo Telegram",
    market: market,
    odd: typeof parsed.odd === "number" ? parsed.odd : null,
    stake: typeof parsed.stake === "number" ? parsed.stake : null,
    status: parsed.status ?? "pendente",
  };
}
*/
