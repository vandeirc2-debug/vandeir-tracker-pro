CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  display_name TEXT,
  initial_bankroll NUMERIC(14,2) NOT NULL DEFAULT 1000,
  currency TEXT NOT NULL DEFAULT 'BRL',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile" ON public.profiles FOR ALL TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE TABLE public.tipsters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT NOT NULL,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tipsters TO authenticated;
GRANT ALL ON public.tipsters TO service_role;
ALTER TABLE public.tipsters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own tipsters" ON public.tipsters FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.bookmakers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bookmakers TO authenticated;
GRANT ALL ON public.bookmakers TO service_role;
ALTER TABLE public.bookmakers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own bookmakers" ON public.bookmakers FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.sports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sports TO authenticated;
GRANT ALL ON public.sports TO service_role;
ALTER TABLE public.sports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own sports" ON public.sports FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TYPE public.bet_status AS ENUM ('pendente','green','meio_green','red','meio_red','anulada','cashout');

CREATE TABLE public.bets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  bet_date DATE NOT NULL DEFAULT CURRENT_DATE,
  tipster_id UUID REFERENCES public.tipsters ON DELETE SET NULL,
  bookmaker_id UUID REFERENCES public.bookmakers ON DELETE SET NULL,
  sport_id UUID REFERENCES public.sports ON DELETE SET NULL,
  competition TEXT,
  entry TEXT NOT NULL,
  market TEXT,
  odd NUMERIC(10,3) NOT NULL DEFAULT 1,
  stake NUMERIC(14,2) NOT NULL DEFAULT 0,
  status public.bet_status NOT NULL DEFAULT 'pendente',
  profit NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bets TO authenticated;
GRANT ALL ON public.bets TO service_role;
ALTER TABLE public.bets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own bets" ON public.bets FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX bets_user_date_idx ON public.bets (user_id, bet_date DESC);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.compute_bet_profit()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'green' THEN
    NEW.profit = ROUND(NEW.stake * (NEW.odd - 1), 2);
  ELSIF NEW.status = 'meio_green' THEN
    NEW.profit = ROUND(NEW.stake * (NEW.odd - 1) / 2, 2);
  ELSIF NEW.status = 'red' THEN
    NEW.profit = ROUND(-NEW.stake, 2);
  ELSIF NEW.status = 'meio_red' THEN
    NEW.profit = ROUND(-NEW.stake / 2, 2);
  ELSIF NEW.status IN ('pendente','anulada') THEN
    NEW.profit = 0;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER bets_profit BEFORE INSERT OR UPDATE ON public.bets
FOR EACH ROW EXECUTE FUNCTION public.compute_bet_profit();

CREATE TRIGGER bets_updated_at BEFORE UPDATE ON public.bets
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.telegram_links (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  code text NOT NULL UNIQUE,
  chat_id bigint UNIQUE,
  linked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.telegram_links TO authenticated;
GRANT ALL ON public.telegram_links TO service_role;

ALTER TABLE public.telegram_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own telegram link" ON public.telegram_links
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

ALTER TABLE public.bets ADD COLUMN source text NOT NULL DEFAULT 'app';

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

CREATE TYPE public.financial_transaction_kind AS ENUM ('deposito', 'saque', 'ajuste');

CREATE TABLE public.financial_transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bookmaker_id uuid NOT NULL REFERENCES public.bookmakers(id) ON DELETE CASCADE,
  kind public.financial_transaction_kind NOT NULL,
  amount numeric(14,2) NOT NULL,
  description text,
  transaction_date date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX financial_transactions_user_date_idx
  ON public.financial_transactions (user_id, transaction_date DESC, created_at DESC);
CREATE INDEX financial_transactions_bookmaker_idx
  ON public.financial_transactions (bookmaker_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_transactions TO authenticated;
GRANT ALL ON public.financial_transactions TO service_role;

ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own financial transactions" ON public.financial_transactions
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);