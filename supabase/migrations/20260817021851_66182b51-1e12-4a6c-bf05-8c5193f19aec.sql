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