import { createFileRoute } from "@tanstack/react-router";
import {
  authenticateExtensionToken,
  extensionTokenFromRequest,
  INVALID_SESSION_MESSAGE,
} from "@/lib/extension-auth.server";
import { ExtensionApiError, scanExtensionBet } from "@/lib/extension-bets.server";
import { parseBetFromImageWithVerification } from "@/lib/bet-image-parser.server";

export const Route = createFileRoute("/api/extension/bets/scan")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        let userId: string;
        try {
          const session = await authenticateExtensionToken(
            supabaseAdmin as never,
            extensionTokenFromRequest(request),
          );
          userId = session.userId;
        } catch {
          return Response.json({ error: INVALID_SESSION_MESSAGE }, { status: 401 });
        }

        let body: { image?: unknown; hostname?: unknown; title?: unknown };
        try {
          body = (await request.json()) as { image?: unknown; hostname?: unknown; title?: unknown };
        } catch {
          return Response.json({ error: "Não consegui ler o envio." }, { status: 400 });
        }

        const lovableKey = process.env["LOVABLE_API_KEY"];
        if (!lovableKey) {
          return Response.json(
            { error: "O leitor de imagens não está configurado." },
            { status: 503 },
          );
        }

        const text = (value: unknown): string | null =>
          typeof value === "string" && value.trim() ? value.trim().slice(0, 300) : null;

        try {
          const result = await scanExtensionBet(supabaseAdmin as never, userId, body.image, {
            parseImage: (dataUrl, referenceDate) =>
              parseBetFromImageWithVerification(dataUrl, undefined, lovableKey, { referenceDate }),
            context: { hostname: text(body.hostname), title: text(body.title) },
          });
          return Response.json(result);
        } catch (error) {
          if (error instanceof ExtensionApiError) {
            return Response.json({ error: error.message }, { status: error.status });
          }
          console.error("[EXTENSION_SCAN] erro inesperado:", error);
          return Response.json(
            { error: "Não consegui processar este print agora. Tente novamente." },
            { status: 500 },
          );
        }
      },
    },
  },
});
