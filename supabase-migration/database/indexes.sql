-- Vandeir Tracker Pro — indexes.sql (indices que NAO vem de PK/UNIQUE declarada em schema.sql)
-- Gerado automaticamente a partir do banco Supabase ATIVO (catálogo pg_*).
-- Nenhum segredo, hash de senha ou token está incluído neste arquivo.
-- Ordem de aplicação: schema.sql -> functions.sql -> triggers.sql -> indexes.sql -> policies.sql -> data.sql

-- bankrolls_pkey: criado por constraint em schema.sql
-- bet_ingestions_pkey: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS idx_bet_ingestions_bet ON public.bet_ingestions USING btree (bet_id);
CREATE INDEX IF NOT EXISTS idx_bet_ingestions_user_hash ON public.bet_ingestions USING btree (user_id, image_sha256);
-- bets_pkey: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS bets_telegram_file_unique_idx ON public.bets USING btree (user_id, telegram_file_unique_id);
CREATE INDEX IF NOT EXISTS bets_user_date_idx ON public.bets USING btree (user_id, bet_date DESC);
CREATE INDEX IF NOT EXISTS bookmaker_aliases_bookmaker_idx ON public.bookmaker_aliases USING btree (bookmaker_id);
CREATE INDEX IF NOT EXISTS bookmaker_aliases_lookup_idx ON public.bookmaker_aliases USING btree (user_id, kind, alias_key);
-- bookmaker_aliases_pkey: criado por constraint em schema.sql
CREATE UNIQUE INDEX IF NOT EXISTS bookmaker_aliases_user_kind_key_uidx ON public.bookmaker_aliases USING btree (user_id, kind, alias_key);
-- bookmakers_pkey: criado por constraint em schema.sql
-- bookmakers_user_id_name_key: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS bookmakers_user_name_key_idx ON public.bookmakers USING btree (user_id, name_key);
-- extension_bet_drafts_pkey: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS idx_extension_bet_drafts_expires ON public.extension_bet_drafts USING btree (expires_at);
CREATE INDEX IF NOT EXISTS idx_extension_bet_drafts_user_hash ON public.extension_bet_drafts USING btree (user_id, image_sha256);
-- extension_pairing_codes_code_hash_key: criado por constraint em schema.sql
-- extension_pairing_codes_pkey: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS extension_pairing_codes_user_idx ON public.extension_pairing_codes USING btree (user_id, created_at DESC);
-- extension_sessions_pkey: criado por constraint em schema.sql
-- extension_sessions_token_hash_key: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS extension_sessions_user_idx ON public.extension_sessions USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS financial_transactions_bookmaker_idx ON public.financial_transactions USING btree (bookmaker_id);
-- financial_transactions_pkey: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS financial_transactions_user_date_idx ON public.financial_transactions USING btree (user_id, transaction_date DESC, created_at DESC);
-- merge_audit_pkey: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS merge_audit_user_created_idx ON public.merge_audit USING btree (user_id, created_at DESC);
-- profiles_pkey: criado por constraint em schema.sql
-- sports_pkey: criado por constraint em schema.sql
-- sports_user_id_name_key: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS sports_user_name_key_idx ON public.sports USING btree (user_id, name_key);
-- telegram_drafts_pkey: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS telegram_drafts_user_status_idx ON public.telegram_drafts USING btree (user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_telegram_jobs_user_status ON public.telegram_jobs USING btree (user_id, status, created_at);
-- telegram_jobs_pkey: criado por constraint em schema.sql
-- telegram_links_chat_id_key: criado por constraint em schema.sql
-- telegram_links_code_key: criado por constraint em schema.sql
-- telegram_links_pkey: criado por constraint em schema.sql
-- telegram_links_user_id_key: criado por constraint em schema.sql
-- telegram_prefs_pkey: criado por constraint em schema.sql
-- telegram_sessions_pkey: criado por constraint em schema.sql
-- telegram_updates_pkey: criado por constraint em schema.sql
-- tipsters_pkey: criado por constraint em schema.sql
-- tipsters_user_id_name_key: criado por constraint em schema.sql
CREATE INDEX IF NOT EXISTS tipsters_user_name_key_idx ON public.tipsters USING btree (user_id, name_key);
