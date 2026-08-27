CREATE TABLE public.extension_bet_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  image_sha256 text NOT NULL,
  status text NOT NULL DEFAULT 'review',
  bet_id uuid REFERENCES public.bets(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes')
);

GRANT SELECT ON public.extension_bet_drafts TO authenticated;
GRANT ALL ON public.extension_bet_drafts TO service_role;
ALTER TABLE public.extension_bet_drafts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own extension bet drafts read" ON public.extension_bet_drafts
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE INDEX idx_extension_bet_drafts_user_hash
  ON public.extension_bet_drafts (user_id, image_sha256);
CREATE INDEX idx_extension_bet_drafts_expires
  ON public.extension_bet_drafts (expires_at);

CREATE TABLE public.bet_ingestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bet_id uuid NOT NULL REFERENCES public.bets(id) ON DELETE CASCADE,
  source text NOT NULL,
  image_sha256 text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.bet_ingestions TO authenticated;
GRANT ALL ON public.bet_ingestions TO service_role;
ALTER TABLE public.bet_ingestions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own bet ingestions read" ON public.bet_ingestions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE INDEX idx_bet_ingestions_user_hash
  ON public.bet_ingestions (user_id, image_sha256);
CREATE INDEX idx_bet_ingestions_bet ON public.bet_ingestions (bet_id);