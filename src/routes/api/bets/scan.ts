import { createFileRoute } from "@tanstack/react-router";
import { parseBetFromImageWithVerification } from "@/lib/bet-image-parser.server";

const MAX_IMAGE_DATA_URL_LENGTH = 5_500_000;
const IMAGE_DATA_URL = /^data:image\/(?:jpeg|png|webp);base64,/i;

function accessToken(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  return authorization.slice("Bearer ".length).trim() || null;
}

export const Route = createFileRoute("/api/bets/scan")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = accessToken(request);
        if (!token) return Response.json({ error: "Faça login para ler uma imagem." }, { status: 401 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.auth.getUser(token);
        const user = data.user;
        if (error || !user) return Response.json({ error: "Sua sessão expirou. Entre novamente." }, { status: 401 });

        let payload: { image?: unknown };
        try {
          payload = (await request.json()) as { image?: unknown };
        } catch {
          return Response.json({ error: "Não consegui ler o arquivo enviado." }, { status: 400 });
        }

        const image = payload.image;
        if (typeof image !== "string" || !IMAGE_DATA_URL.test(image) || image.length > MAX_IMAGE_DATA_URL_LENGTH) {
          return Response.json(
            { error: "Envie uma imagem JPG, PNG ou WebP de até 4 MB." },
            { status: 400 },
          );
        }

        const lovableKey = process.env["LOVABLE_API_KEY"];
        if (!lovableKey) {
          return Response.json({ error: "O leitor de imagens não está configurado. Configure a integração da IA para continuar." }, { status: 503 });
        }

        try {
          const parsed = await parseBetFromImageWithVerification(image, undefined, lovableKey);
          // Formato da tela de revisão: `odd` já é a odd efetiva final.
          return Response.json({
            bet: {
              bet_date: parsed.date,
              bookmaker: parsed.bookmaker,
              tipster: parsed.tipster,
              sport: parsed.sport,
              entry: parsed.entry,
              market: parsed.market,
              odd: parsed.odds,
              stake: parsed.stake,
              odd_base: parsed.odd_base,
              boost_percent: parsed.boost_percent,
              boost_amount: parsed.boost_amount,
              potential_return: parsed.potential_return,
              boost_label: parsed.boost_label,
              boost_confidence: parsed.boost_confidence,
              needs_review: parsed.needs_review,
              review_warnings: parsed.review_warnings,
            },
          });
        } catch (error) {
          console.error("Bet image scan failed for authenticated user", user.id, error);
          return Response.json(
            { error: error instanceof Error ? error.message : "Não consegui ler esta imagem." },
            { status: 422 },
          );
        }
      },
    },
  },
});
