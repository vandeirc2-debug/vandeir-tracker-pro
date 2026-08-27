import { createFileRoute } from "@tanstack/react-router";
import {
  authenticateExtensionToken,
  extensionTokenFromRequest,
  INVALID_SESSION_MESSAGE,
} from "@/lib/extension-auth.server";
import { confirmExtensionBet, ExtensionApiError } from "@/lib/extension-bets.server";

export const Route = createFileRoute("/api/extension/bets/confirm")({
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

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Não consegui ler o envio." }, { status: 400 });
        }

        try {
          const result = await confirmExtensionBet(supabaseAdmin as never, userId, body);
          return Response.json({ bet: result.bet });
        } catch (error) {
          if (error instanceof ExtensionApiError) {
            const payload: Record<string, unknown> = { error: error.message };
            if (error.code) payload["code"] = error.code;
            if (error.reasons) payload["reasons"] = error.reasons;
            return Response.json(payload, { status: error.status });
          }
          console.error("[EXTENSION_CONFIRM] erro inesperado:", error);
          return Response.json(
            { error: "Não consegui registrar a aposta agora. Tente novamente." },
            { status: 500 },
          );
        }
      },
    },
  },
});
