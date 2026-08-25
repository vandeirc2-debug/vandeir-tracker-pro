CREATE TABLE public.bankrolls (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bankrolls TO authenticated;
GRANT ALL ON public.bankrolls TO service_role;
ALTER TABLE public.bankrolls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own bankrolls" ON public.bankrolls FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER TABLE public.bets ADD COLUMN bankroll_id uuid REFERENCES public.bankrolls(id) ON DELETE SET NULL;

CREATE TABLE public.telegram_prefs (
  user_id uuid NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  detect_bookmaker_from_image boolean NOT NULL DEFAULT true,
  last_bookmaker_id uuid REFERENCES public.bookmakers(id) ON DELETE SET NULL,
  last_tipster_id uuid REFERENCES public.tipsters(id) ON DELETE SET NULL,
  last_bankroll_id uuid REFERENCES public.bankrolls(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.telegram_prefs TO authenticated;
GRANT ALL ON public.telegram_prefs TO service_role;
ALTER TABLE public.telegram_prefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own telegram prefs" ON public.telegram_prefs FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER telegram_prefs_updated_at BEFORE UPDATE ON public.telegram_prefs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.telegram_jobs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chat_id bigint NOT NULL,
  file_id text,
  caption text,
  status text NOT NULL DEFAULT 'pending',
  bet_id uuid REFERENCES public.bets(id) ON DELETE SET NULL,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.telegram_jobs TO authenticated;
GRANT ALL ON public.telegram_jobs TO service_role;
ALTER TABLE public.telegram_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own telegram jobs" ON public.telegram_jobs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX idx_telegram_jobs_user_status ON public.telegram_jobs (user_id, status, created_at);
CREATE TRIGGER telegram_jobs_updated_at BEFORE UPDATE ON public.telegram_jobs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();