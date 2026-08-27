import { createFileRoute } from "@tanstack/react-router";
import {
  authenticateExtensionToken,
  extensionTokenFromRequest,
  revokeExtensionSession,
  INVALID_SESSION_MESSAGE,
} from "@/lib/extension-auth.server";

export const Route = createFileRoute("/api/extension/revoke")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = extensionTokenFromRequest(request);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        try {
          const session = await authenticateExtensionToken(supabaseAdmin as never, token);
          await revokeExtensionSession(supabaseAdmin as never, session.sessionId);
          return Response.json({ ok: true });
        } catch (err) {
          const message = err instanceof Error ? err.message : INVALID_SESSION_MESSAGE;
          return Response.json(
            { error: message },
            { status: message === INVALID_SESSION_MESSAGE ? 401 : 500 },
          );
        }
      },
    },
  },
});
