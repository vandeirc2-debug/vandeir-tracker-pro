-- Preferências do bot: confirmação, lembretes e limites de risco
ALTER TABLE public.telegram_prefs
  ADD COLUMN IF NOT EXISTS require_confirmation boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pending_alert_hours integer NOT NULL DEFAULT 12,
  ADD COLUMN IF NOT EXISTS daily_summary_hour integer NOT NULL DEFAULT 21,
  ADD COLUMN IF NOT EXISTS max_open_bets integer NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS max_stake numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_daily_loss numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_red_streak integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS max_house_exposure numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS alerts_muted_until timestamptz,
  ADD COLUMN IF NOT EXISTS last_pending_alert_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_summary_date date;

-- Código de vínculo expira
ALTER TABLE public.telegram_links
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

-- Fila: rastreio de tentativas, arquivo único e idempotência
ALTER TABLE public.telegram_jobs
  ADD COLUMN IF NOT EXISTS file_unique_id text,
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS update_id bigint;

-- Marca a imagem de origem da aposta (antiduplicidade)
ALTER TABLE public.bets
  ADD COLUMN IF NOT EXISTS telegram_file_unique_id text;
CREATE INDEX IF NOT EXISTS bets_telegram_file_unique_idx
  ON public.bets (user_id, telegram_file_unique_id);

-- Idempotência das atualizações recebidas do Telegram
CREATE TABLE public.telegram_updates (
  update_id bigint PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_updates TO service_role;
ALTER TABLE public.telegram_updates ENABLE ROW LEVEL SECURITY;

-- Rascunhos aguardando revisão/confirmação
CREATE TABLE public.telegram_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chat_id bigint NOT NULL,
  message_id bigint,
  job_id uuid REFERENCES public.telegram_jobs(id) ON DELETE SET NULL,
  file_id text,
  file_unique_id text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  confidence numeric,
  status text NOT NULL DEFAULT 'review',
  bet_id uuid REFERENCES public.bets(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.telegram_drafts TO authenticated;
GRANT ALL ON public.telegram_drafts TO service_role;
ALTER TABLE public.telegram_drafts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own telegram drafts" ON public.telegram_drafts
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE TRIGGER telegram_drafts_updated_at BEFORE UPDATE ON public.telegram_drafts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX IF NOT EXISTS telegram_drafts_user_status_idx
  ON public.telegram_drafts (user_id, status, created_at DESC);

-- Estado da edição guiada por etapas
CREATE TABLE public.telegram_sessions (
  chat_id bigint PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode text NOT NULL,
  draft_id uuid REFERENCES public.telegram_drafts(id) ON DELETE CASCADE,
  bet_id uuid REFERENCES public.bets(id) ON DELETE CASCADE,
  field text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_sessions TO service_role;
ALTER TABLE public.telegram_sessions ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER telegram_sessions_updated_at BEFORE UPDATE ON public.telegram_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();