import { createFileRoute } from "@tanstack/react-router";
import { INVALID_CODE_MESSAGE, pairExtension } from "@/lib/extension-auth.server";

export const Route = createFileRoute("/api/extension/pair")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let payload: { code?: unknown; label?: unknown };
        try {
          payload = (await request.json()) as { code?: unknown; label?: unknown };
        } catch {
          return Response.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });
        }

        const code = typeof payload.code === "string" ? payload.code : "";
        const label = typeof payload.label === "string" ? payload.label : null;
        if (!code) return Response.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        try {
          const { token, expiresAt } = await pairExtension(supabaseAdmin as never, code, label);
          return Response.json({ token, expiresAt });
        } catch (err) {
          const message = err instanceof Error ? err.message : INVALID_CODE_MESSAGE;
          return Response.json(
            { error: message },
            { status: message === INVALID_CODE_MESSAGE ? 401 : 500 },
          );
        }
      },
    },
  },
});
