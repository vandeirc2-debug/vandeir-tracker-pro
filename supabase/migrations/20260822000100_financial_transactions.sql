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
