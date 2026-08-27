ALTER TABLE public.bets
  ADD COLUMN IF NOT EXISTS odd_base numeric,
  ADD COLUMN IF NOT EXISTS boost_percent numeric,
  ADD COLUMN IF NOT EXISTS boost_amount numeric,
  ADD COLUMN IF NOT EXISTS potential_return numeric,
  ADD COLUMN IF NOT EXISTS boost_label text;