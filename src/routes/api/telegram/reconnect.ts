import { createFileRoute } from "@tanstack/react-router";
import { setWebhook } from "@/lib/telegram.server";

// Derived from the request so the webhook always points at this deployment.
// Override with TELEGRAM_WEBHOOK_URL when a specific public domain must be used.
function webhookUrl(request: Request): string {
  const override = process.env["TELEGRAM_WEBHOOK_URL"];
  if (override) return override;
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  let host = forwardedHost || url.host;
  // The editor preview host requires a Lovable login, so Telegram cannot reach it.
  // Map it to the stable public preview host for this project.
  const preview = host.match(/^id-preview--([^.]+)\.(.+)$/);
  if (preview) host = `project--${preview[1]}-dev.${preview[2]}`;
  const proto = host.startsWith("localhost") ? "http" : "https";
  return `${proto}://${host}/api/public/telegram/webhook`;
}

function accessToken(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  return authorization.slice("Bearer ".length).trim() || null;
}

export const Route = createFileRoute("/api/telegram/reconnect")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = accessToken(request);
        if (!token) return Response.json({ error: "Faça login para atualizar o bot." }, { status: 401 });

        try {
          // Use the same public Supabase client that authenticates the dashboard.
          // This endpoint does not need the service-role key and remains protected
          // by the signed-in user's access token.
          const { supabase } = await import("@/integrations/supabase/client");
          const { data, error } = await supabase.auth.getUser(token);
          if (error || !data.user) {
            return Response.json({ error: "Sua sessão expirou. Entre novamente." }, { status: 401 });
          }

          const url = webhookUrl(request);
          await setWebhook(url);
          return Response.json({ webhookUrl: url });
        } catch (setupError) {
          console.error("Telegram webhook reconnect failed", setupError);
          const message = setupError instanceof Error ? setupError.message : "";
          const isConfig = (setupError as any)?.isConfigError || message.includes("not configured") || message.includes("ausente");
          
          if (isConfig) {
            return Response.json(
              { error: "A integração com o Telegram não está configurada no servidor.", silent: true },
              { status: 503 },
            );
          }
          return Response.json(
            { error: "Não consegui atualizar a conexão do Telegram. Tente novamente em instantes." },
            { status: 502 },
          );
        }
      },
    },
  },
});
