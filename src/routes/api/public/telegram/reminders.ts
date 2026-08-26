import { createFileRoute } from "@tanstack/react-router";

/**
 * Endpoint agendado (pg_cron) que envia:
 *  - lembretes de apostas pendentes antigas
 *  - resumo diário no horário escolhido pelo usuário
 *  - alertas de gestão de risco
 *
 * Chamado com o header `apikey` do projeto. Nenhum dado é retornado ao chamador.
 */
export const Route = createFileRoute("/api/public/telegram/reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apikey = request.headers.get("apikey") ?? "";
        const accepted = [
          process.env["SUPABASE_ANON_KEY"],
          process.env["SUPABASE_PUBLISHABLE_KEY"],
        ].filter((value): value is string => !!value && value.length > 10);
        if (!accepted.includes(apikey)) {
          return new Response("unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { sendMessage } = await import("@/lib/telegram.server");
        const reports = await import("@/lib/telegram-reports.server");

        const nowHour = reports.spHour();
        const today = reports.spDate();

        const { data: prefs } = await supabaseAdmin
          .from("telegram_prefs")
          .select(
            "user_id, pending_alert_hours, daily_summary_hour, last_summary_date, last_pending_alert_at, alerts_muted_until, max_stake, max_daily_loss, max_house_exposure, max_red_streak, max_open_bets",
          );

        if (!prefs?.length) return Response.json({ ok: true, users: 0 });

        let sent = 0;
        for (const pref of prefs) {
          const { data: link } = await supabaseAdmin
            .from("telegram_links")
            .select("chat_id")
            .eq("user_id", pref.user_id)
            .not("chat_id", "is", null)
            .maybeSingle();
          const chatId = link?.chat_id ? Number(link.chat_id) : null;
          if (!chatId) continue;

          const muted = reports.alertsMuted(pref);

          // 1) Resumo diário
          if (
            Number(pref.daily_summary_hour ?? 0) > 0 &&
            nowHour === Number(pref.daily_summary_hour) &&
            pref.last_summary_date !== today
          ) {
            await sendMessage(
              chatId,
              "🗒️ <b>Resumo do dia</b>\n\n" +
                (await reports.reportHoje(supabaseAdmin, pref.user_id)),
            );
            await supabaseAdmin
              .from("telegram_prefs")
              .update({ last_summary_date: today })
              .eq("user_id", pref.user_id);
            sent += 1;
          }

          // 2) Lembrete de pendentes antigas
          const hours = Number(pref.pending_alert_hours ?? 0);
          if (hours > 0 && !muted) {
            const lastAlert = pref.last_pending_alert_at
              ? new Date(pref.last_pending_alert_at).getTime()
              : 0;
            const dueAgain = Date.now() - lastAlert > hours * 3600 * 1000;
            if (dueAgain) {
              const cutoff = reports.addDays(today, -Math.ceil(hours / 24));
              const { count } = await supabaseAdmin
                .from("bets")
                .select("id", { count: "exact", head: true })
                .eq("user_id", pref.user_id)
                .eq("status", "pendente")
                .lte("bet_date", cutoff);
              const pendingCount = count ?? 0;
              if (pendingCount > 0) {
                const appUrl = (
                  process.env["APP_URL"] ?? "https://vandeir-bot-buddy.lovable.app"
                ).replace(/\/+$/, "");
                await sendMessage(
                  chatId,
                  `⏳ <b>${pendingCount} aposta(s) sem resultado</b>\nAtualize os resultados pelo painel.`,
                  {
                    inline_keyboard: [
                      [{ text: "Abrir pendentes de hoje", url: `${appUrl}/pendentes-hoje` }],
                    ],
                  },
                );
                await supabaseAdmin
                  .from("telegram_prefs")
                  .update({ last_pending_alert_at: new Date().toISOString() })
                  .eq("user_id", pref.user_id);
                sent += 1;
              }
            }
          }

          // 3) Alertas de risco
          if (!muted) {
            const alerts = await reports.evaluateRisk(supabaseAdmin, pref.user_id, pref);
            if (alerts.length) {
              await sendMessage(
                chatId,
                `🚨 <b>Gestão de risco</b>\n\n${alerts.join("\n")}\n\nUse /risco para ajustar os limites.`,
              );
              sent += 1;
            }
          }
        }

        return Response.json({ ok: true, sent });
      },
    },
  },
});
