-- Vandeir Tracker Pro — schema.sql (tipos, tabelas, PK/FK/constraints, grants, RLS habilitado)
-- Gerado automaticamente a partir do banco Supabase ATIVO (catálogo pg_*).
-- Nenhum segredo, hash de senha ou token está incluído neste arquivo.
-- Ordem de aplicação: schema.sql -> functions.sql -> triggers.sql -> indexes.sql -> policies.sql -> data.sql


CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

-- ENUMs / tipos customizados
DO $$ BEGIN
  CREATE TYPE public.bet_status AS ENUM ('pendente', 'green', 'meio_green', 'red', 'meio_red', 'anulada', 'cashout');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE public.financial_transaction_kind AS ENUM ('deposito', 'saque', 'ajuste');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.bankrolls (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  name text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT bankrolls_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bankrolls TO authenticated;
GRANT ALL ON public.bankrolls TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.bankrolls no projeto de origem.
-- ALTER TABLE public.bankrolls ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.bet_ingestions (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  bet_id uuid,
  source text,
  image_sha256 text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT bet_ingestions_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bet_ingestions TO authenticated;
GRANT ALL ON public.bet_ingestions TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.bet_ingestions no projeto de origem.
-- ALTER TABLE public.bet_ingestions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.bets (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  bet_date date DEFAULT CURRENT_DATE,
  tipster_id uuid,
  bookmaker_id uuid,
  sport_id uuid,
  competition text,
  entry text,
  market text,
  odd numeric(10,3) DEFAULT 1,
  stake numeric(14,2) DEFAULT 0,
  status bet_status DEFAULT 'pendente'::bet_status,
  profit numeric(14,2) DEFAULT 0,
  notes text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  source text DEFAULT 'app'::text,
  bankroll_id uuid,
  telegram_file_unique_id text,
  odd_base numeric,
  boost_percent numeric,
  boost_amount numeric,
  potential_return numeric,
  boost_label text,
  CONSTRAINT bets_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bets TO authenticated;
GRANT ALL ON public.bets TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.bets no projeto de origem.
-- ALTER TABLE public.bets ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.bookmaker_aliases (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  bookmaker_id uuid,
  alias text,
  alias_key text DEFAULT normalize_name(alias),
  kind text DEFAULT 'label'::text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT bookmaker_aliases_pkey PRIMARY KEY (id),
  CONSTRAINT bookmaker_aliases_kind_check CHECK ((kind = ANY (ARRAY['label'::text, 'domain'::text])))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bookmaker_aliases TO authenticated;
GRANT ALL ON public.bookmaker_aliases TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.bookmaker_aliases no projeto de origem.
-- ALTER TABLE public.bookmaker_aliases ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.bookmakers (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  name text,
  created_at timestamp with time zone DEFAULT now(),
  name_key text DEFAULT normalize_name(name),
  CONSTRAINT bookmakers_pkey PRIMARY KEY (id),
  CONSTRAINT bookmakers_user_id_name_key UNIQUE (user_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bookmakers TO authenticated;
GRANT ALL ON public.bookmakers TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.bookmakers no projeto de origem.
-- ALTER TABLE public.bookmakers ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.extension_bet_drafts (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  payload jsonb DEFAULT '{}'::jsonb,
  image_sha256 text,
  status text DEFAULT 'review'::text,
  bet_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  expires_at timestamp with time zone DEFAULT (now() + '00:30:00'::interval),
  CONSTRAINT extension_bet_drafts_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.extension_bet_drafts TO authenticated;
GRANT ALL ON public.extension_bet_drafts TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.extension_bet_drafts no projeto de origem.
-- ALTER TABLE public.extension_bet_drafts ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.extension_pairing_codes (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  code_hash text,
  created_at timestamp with time zone DEFAULT now(),
  expires_at timestamp with time zone,
  used_at timestamp with time zone,
  CONSTRAINT extension_pairing_codes_pkey PRIMARY KEY (id),
  CONSTRAINT extension_pairing_codes_code_hash_key UNIQUE (code_hash)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.extension_pairing_codes TO authenticated;
GRANT ALL ON public.extension_pairing_codes TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.extension_pairing_codes no projeto de origem.
-- ALTER TABLE public.extension_pairing_codes ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.extension_sessions (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  token_hash text,
  label text,
  created_at timestamp with time zone DEFAULT now(),
  expires_at timestamp with time zone,
  revoked_at timestamp with time zone,
  CONSTRAINT extension_sessions_pkey PRIMARY KEY (id),
  CONSTRAINT extension_sessions_token_hash_key UNIQUE (token_hash)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.extension_sessions TO authenticated;
GRANT ALL ON public.extension_sessions TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.extension_sessions no projeto de origem.
-- ALTER TABLE public.extension_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.financial_transactions (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  bookmaker_id uuid,
  kind financial_transaction_kind,
  amount numeric(14,2),
  description text,
  transaction_date date DEFAULT CURRENT_DATE,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT financial_transactions_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_transactions TO authenticated;
GRANT ALL ON public.financial_transactions TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.financial_transactions no projeto de origem.
-- ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.merge_audit (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  entity text,
  source_id uuid,
  source_name text,
  target_id uuid,
  target_name text,
  bets_moved integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT merge_audit_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.merge_audit TO authenticated;
GRANT ALL ON public.merge_audit TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.merge_audit no projeto de origem.
-- ALTER TABLE public.merge_audit ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid,
  display_name text,
  initial_bankroll numeric(14,2) DEFAULT 1000,
  currency text DEFAULT 'BRL'::text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  avatar_url text,
  unit_value numeric DEFAULT 0,
  CONSTRAINT profiles_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.profiles no projeto de origem.
-- ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.sports (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  name text,
  created_at timestamp with time zone DEFAULT now(),
  name_key text DEFAULT normalize_name(name),
  CONSTRAINT sports_pkey PRIMARY KEY (id),
  CONSTRAINT sports_user_id_name_key UNIQUE (user_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sports TO authenticated;
GRANT ALL ON public.sports TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.sports no projeto de origem.
-- ALTER TABLE public.sports ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.telegram_drafts (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  chat_id bigint,
  message_id bigint,
  job_id uuid,
  file_id text,
  file_unique_id text,
  payload jsonb DEFAULT '{}'::jsonb,
  confidence numeric,
  status text DEFAULT 'review'::text,
  bet_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT telegram_drafts_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.telegram_drafts TO authenticated;
GRANT ALL ON public.telegram_drafts TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.telegram_drafts no projeto de origem.
-- ALTER TABLE public.telegram_drafts ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.telegram_jobs (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  chat_id bigint,
  file_id text,
  caption text,
  status text DEFAULT 'pending'::text,
  bet_id uuid,
  error text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  file_unique_id text,
  attempts integer DEFAULT 1,
  update_id bigint,
  CONSTRAINT telegram_jobs_pkey PRIMARY KEY (id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.telegram_jobs TO authenticated;
GRANT ALL ON public.telegram_jobs TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.telegram_jobs no projeto de origem.
-- ALTER TABLE public.telegram_jobs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.telegram_links (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  code text,
  chat_id bigint,
  linked_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  expires_at timestamp with time zone,
  CONSTRAINT telegram_links_pkey PRIMARY KEY (id),
  CONSTRAINT telegram_links_user_id_key UNIQUE (user_id),
  CONSTRAINT telegram_links_chat_id_key UNIQUE (chat_id),
  CONSTRAINT telegram_links_code_key UNIQUE (code)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.telegram_links TO authenticated;
GRANT ALL ON public.telegram_links TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.telegram_links no projeto de origem.
-- ALTER TABLE public.telegram_links ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.telegram_prefs (
  user_id uuid,
  detect_bookmaker_from_image boolean DEFAULT true,
  last_bookmaker_id uuid,
  last_tipster_id uuid,
  last_bankroll_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  require_confirmation boolean DEFAULT true,
  pending_alert_hours integer DEFAULT 12,
  daily_summary_hour integer DEFAULT 21,
  max_open_bets integer DEFAULT 15,
  max_stake numeric DEFAULT 0,
  max_daily_loss numeric DEFAULT 0,
  max_red_streak integer DEFAULT 3,
  max_house_exposure numeric DEFAULT 0,
  alerts_muted_until timestamp with time zone,
  last_pending_alert_at timestamp with time zone,
  last_summary_date date,
  CONSTRAINT telegram_prefs_pkey PRIMARY KEY (user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.telegram_prefs TO authenticated;
GRANT ALL ON public.telegram_prefs TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.telegram_prefs no projeto de origem.
-- ALTER TABLE public.telegram_prefs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.telegram_sessions (
  chat_id bigint,
  user_id uuid,
  mode text,
  draft_id uuid,
  bet_id uuid,
  field text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT telegram_sessions_pkey PRIMARY KEY (chat_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.telegram_sessions TO authenticated;
GRANT ALL ON public.telegram_sessions TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.telegram_sessions no projeto de origem.
-- ALTER TABLE public.telegram_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.telegram_updates (
  update_id bigint,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT telegram_updates_pkey PRIMARY KEY (update_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.telegram_updates TO authenticated;
GRANT ALL ON public.telegram_updates TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.telegram_updates no projeto de origem.
-- ALTER TABLE public.telegram_updates ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.tipsters (
  id uuid DEFAULT gen_random_uuid(),
  user_id uuid,
  name text,
  notes text,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  name_key text DEFAULT normalize_name(name),
  CONSTRAINT tipsters_pkey PRIMARY KEY (id),
  CONSTRAINT tipsters_user_id_name_key UNIQUE (user_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tipsters TO authenticated;
GRANT ALL ON public.tipsters TO service_role;
-- ATENCAO: RLS NAO estava habilitado em public.tipsters no projeto de origem.
-- ALTER TABLE public.tipsters ENABLE ROW LEVEL SECURITY;

-- Foreign keys (aplicadas depois de todas as tabelas existirem)
ALTER TABLE public.bankrolls ADD CONSTRAINT bankrolls_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.bet_ingestions ADD CONSTRAINT bet_ingestions_bet_id_fkey FOREIGN KEY (bet_id) REFERENCES bets(id) ON DELETE CASCADE;
ALTER TABLE public.bet_ingestions ADD CONSTRAINT bet_ingestions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.bets ADD CONSTRAINT bets_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.bets ADD CONSTRAINT bets_bankroll_id_fkey FOREIGN KEY (bankroll_id) REFERENCES bankrolls(id) ON DELETE SET NULL;
ALTER TABLE public.bets ADD CONSTRAINT bets_sport_id_fkey FOREIGN KEY (sport_id) REFERENCES sports(id) ON DELETE SET NULL;
ALTER TABLE public.bets ADD CONSTRAINT bets_bookmaker_id_fkey FOREIGN KEY (bookmaker_id) REFERENCES bookmakers(id) ON DELETE SET NULL;
ALTER TABLE public.bets ADD CONSTRAINT bets_tipster_id_fkey FOREIGN KEY (tipster_id) REFERENCES tipsters(id) ON DELETE SET NULL;
ALTER TABLE public.bookmaker_aliases ADD CONSTRAINT bookmaker_aliases_bookmaker_id_fkey FOREIGN KEY (bookmaker_id) REFERENCES bookmakers(id) ON DELETE CASCADE;
ALTER TABLE public.bookmaker_aliases ADD CONSTRAINT bookmaker_aliases_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.bookmakers ADD CONSTRAINT bookmakers_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.extension_bet_drafts ADD CONSTRAINT extension_bet_drafts_bet_id_fkey FOREIGN KEY (bet_id) REFERENCES bets(id) ON DELETE SET NULL;
ALTER TABLE public.extension_bet_drafts ADD CONSTRAINT extension_bet_drafts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.extension_pairing_codes ADD CONSTRAINT extension_pairing_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.extension_sessions ADD CONSTRAINT extension_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.financial_transactions ADD CONSTRAINT financial_transactions_bookmaker_id_fkey FOREIGN KEY (bookmaker_id) REFERENCES bookmakers(id) ON DELETE CASCADE;
ALTER TABLE public.financial_transactions ADD CONSTRAINT financial_transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.merge_audit ADD CONSTRAINT merge_audit_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.sports ADD CONSTRAINT sports_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.telegram_drafts ADD CONSTRAINT telegram_drafts_job_id_fkey FOREIGN KEY (job_id) REFERENCES telegram_jobs(id) ON DELETE SET NULL;
ALTER TABLE public.telegram_drafts ADD CONSTRAINT telegram_drafts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.telegram_drafts ADD CONSTRAINT telegram_drafts_bet_id_fkey FOREIGN KEY (bet_id) REFERENCES bets(id) ON DELETE SET NULL;
ALTER TABLE public.telegram_jobs ADD CONSTRAINT telegram_jobs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.telegram_jobs ADD CONSTRAINT telegram_jobs_bet_id_fkey FOREIGN KEY (bet_id) REFERENCES bets(id) ON DELETE SET NULL;
ALTER TABLE public.telegram_links ADD CONSTRAINT telegram_links_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.telegram_prefs ADD CONSTRAINT telegram_prefs_last_tipster_id_fkey FOREIGN KEY (last_tipster_id) REFERENCES tipsters(id) ON DELETE SET NULL;
ALTER TABLE public.telegram_prefs ADD CONSTRAINT telegram_prefs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.telegram_prefs ADD CONSTRAINT telegram_prefs_last_bankroll_id_fkey FOREIGN KEY (last_bankroll_id) REFERENCES bankrolls(id) ON DELETE SET NULL;
ALTER TABLE public.telegram_prefs ADD CONSTRAINT telegram_prefs_last_bookmaker_id_fkey FOREIGN KEY (last_bookmaker_id) REFERENCES bookmakers(id) ON DELETE SET NULL;
ALTER TABLE public.telegram_sessions ADD CONSTRAINT telegram_sessions_draft_id_fkey FOREIGN KEY (draft_id) REFERENCES telegram_drafts(id) ON DELETE CASCADE;
ALTER TABLE public.telegram_sessions ADD CONSTRAINT telegram_sessions_bet_id_fkey FOREIGN KEY (bet_id) REFERENCES bets(id) ON DELETE CASCADE;
ALTER TABLE public.telegram_sessions ADD CONSTRAINT telegram_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.tipsters ADD CONSTRAINT tipsters_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
