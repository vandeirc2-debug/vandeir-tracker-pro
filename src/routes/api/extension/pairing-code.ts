import { createFileRoute } from "@tanstack/react-router";
import { createPairingCode, PAIRING_CODE_TTL_MINUTES } from "@/lib/extension-auth.server";

function siteToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim() || null;
}

export const Route = createFileRoute("/api/extension/pairing-code")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = siteToken(request);
        if (!token) {
          return Response.json({ error: "Faça login para gerar um código." }, { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.auth.getUser(token);
        const user = data?.user;
        if (error || !user) {
          return Response.json({ error: "Sua sessão expirou. Entre novamente." }, { status: 401 });
        }

        try {
          const result = await createPairingCode(supabaseAdmin as never, user.id);
          return Response.json({
            code: result.code,
            expiresAt: result.expiresAt,
            expiresInMinutes: PAIRING_CODE_TTL_MINUTES,
          });
        } catch (err) {
          return Response.json(
            { error: err instanceof Error ? err.message : "Não consegui gerar o código." },
            { status: 500 },
          );
        }
      },
    },
  },
});
