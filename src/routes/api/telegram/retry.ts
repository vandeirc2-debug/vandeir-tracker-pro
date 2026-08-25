import { createFileRoute } from "@tanstack/react-router";

function accessToken(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  return authorization.slice("Bearer ".length).trim() || null;
}

function saoPauloDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export const Route = createFileRoute("/api/telegram/retry")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = accessToken(request);
        if (!token) return Response.json({ error: "Faça login para reprocessar." }, { status: 401 });

        let jobId: string | undefined;
        try {
          const body = (await request.json()) as { jobId?: string };
          jobId = body.jobId;
        } catch {
          return Response.json({ error: "Requisição inválida." }, { status: 400 });
        }
        if (!jobId) return Response.json({ error: "Informe o item da fila." }, { status: 400 });

        try {
          const { supabase } = await import("@/integrations/supabase/client");
          const { data: authData, error: authError } = await supabase.auth.getUser(token);
          if (authError || !authData.user) {
            return Response.json({ error: "Sua sessão expirou. Entre novamente." }, { status: 401 });
          }
          const userId = authData.user.id;

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: job } = await supabaseAdmin
            .from("telegram_jobs")
            .select("id, user_id, chat_id, file_id, file_unique_id, caption, created_at, attempts")
            .eq("id", jobId)
            .eq("user_id", userId)
            .maybeSingle();

          if (!job) return Response.json({ error: "Item da fila não encontrado." }, { status: 404 });
          if (!job.file_id) {
            return Response.json({ error: "Este item não tem imagem para reprocessar." }, { status: 400 });
          }

          const { handlePhoto } = await import("@/routes/api/public/telegram/webhook");
          await supabaseAdmin
            .from("telegram_jobs")
            .update({ status: "retried", attempts: Number(job.attempts ?? 1) + 1 })
            .eq("id", job.id);


          await handlePhoto(
            supabaseAdmin,
            userId,
            Number(job.chat_id),
            job.file_id,
            job.caption ?? undefined,
            saoPauloDate(new Date(job.created_at)),
            job.file_unique_id ?? null,
          );

          return Response.json({ ok: true });
        } catch (error) {
          console.error("Telegram retry failed", error);
          return Response.json(
            { error: error instanceof Error ? error.message : "Não consegui reprocessar a print." },
            { status: 502 },
          );
        }
      },
    },
  },
});
