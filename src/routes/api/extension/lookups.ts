import { createFileRoute } from "@tanstack/react-router";
import {
  authenticateExtensionToken,
  extensionTokenFromRequest,
  INVALID_SESSION_MESSAGE,
} from "@/lib/extension-auth.server";

type AliasRow = { bookmaker_id: string; alias: string; kind: "label" | "domain" };

export const Route = createFileRoute("/api/extension/lookups")({
  server: {
    handlers: {
      GET: async ({ request }) => {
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

        const [{ data: bookmakers }, { data: aliases }] = await Promise.all([
          supabaseAdmin.from("bookmakers").select("id, name").eq("user_id", userId),
          supabaseAdmin
            .from("bookmaker_aliases")
            .select("bookmaker_id, alias, kind")
            .eq("user_id", userId),
        ]);

        const aliasList = (aliases ?? []) as AliasRow[];
        const list = ((bookmakers ?? []) as { id: string; name: string }[])
          .map((row) => ({
            id: row.id,
            name: row.name,
            aliases: aliasList
              .filter((alias) => alias.bookmaker_id === row.id)
              .map((alias) => ({ value: alias.alias, kind: alias.kind })),
          }))
          .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

        return Response.json({ bookmakers: list, updatedAt: new Date().toISOString() });
      },
    },
  },
});
