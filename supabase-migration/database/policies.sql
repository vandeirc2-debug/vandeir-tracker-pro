-- Vandeir Tracker Pro — policies.sql (RLS do schema public — storage em ../storage/storage-config.md)
-- Gerado automaticamente a partir do banco Supabase ATIVO (catálogo pg_*).
-- Nenhum segredo, hash de senha ou token está incluído neste arquivo.
-- Ordem de aplicação: schema.sql -> functions.sql -> triggers.sql -> indexes.sql -> policies.sql -> data.sql


DROP POLICY IF EXISTS "own bankrolls" ON public.bankrolls;
CREATE POLICY "own bankrolls" ON public.bankrolls
  FOR ALL
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own bet ingestions read" ON public.bet_ingestions;
CREATE POLICY "own bet ingestions read" ON public.bet_ingestions
  FOR SELECT
  TO authenticated
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own bets" ON public.bets;
CREATE POLICY "own bets" ON public.bets
  FOR ALL
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own bookmaker aliases" ON public.bookmaker_aliases;
CREATE POLICY "own bookmaker aliases" ON public.bookmaker_aliases
  FOR ALL
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own bookmakers" ON public.bookmakers;
CREATE POLICY "own bookmakers" ON public.bookmakers
  FOR ALL
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own extension bet drafts read" ON public.extension_bet_drafts;
CREATE POLICY "own extension bet drafts read" ON public.extension_bet_drafts
  FOR SELECT
  TO authenticated
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own extension pairing codes read" ON public.extension_pairing_codes;
CREATE POLICY "own extension pairing codes read" ON public.extension_pairing_codes
  FOR SELECT
  TO authenticated
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own extension sessions read" ON public.extension_sessions;
CREATE POLICY "own extension sessions read" ON public.extension_sessions
  FOR SELECT
  TO authenticated
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own extension sessions revoke" ON public.extension_sessions;
CREATE POLICY "own extension sessions revoke" ON public.extension_sessions
  FOR UPDATE
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own financial transactions" ON public.financial_transactions;
CREATE POLICY "own financial transactions" ON public.financial_transactions
  FOR ALL
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own merge audit insert" ON public.merge_audit;
CREATE POLICY "own merge audit insert" ON public.merge_audit
  FOR INSERT
  TO authenticated
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own merge audit read" ON public.merge_audit;
CREATE POLICY "own merge audit read" ON public.merge_audit
  FOR SELECT
  TO authenticated
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own profile" ON public.profiles;
CREATE POLICY "own profile" ON public.profiles
  FOR ALL
  TO authenticated
  USING ((auth.uid() = id))
  WITH CHECK ((auth.uid() = id));

DROP POLICY IF EXISTS "own sports" ON public.sports;
CREATE POLICY "own sports" ON public.sports
  FOR ALL
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own telegram drafts" ON public.telegram_drafts;
CREATE POLICY "own telegram drafts" ON public.telegram_drafts
  FOR SELECT
  TO authenticated
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own telegram jobs" ON public.telegram_jobs;
CREATE POLICY "own telegram jobs" ON public.telegram_jobs
  FOR SELECT
  TO authenticated
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own telegram link" ON public.telegram_links;
CREATE POLICY "own telegram link" ON public.telegram_links
  FOR ALL
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own telegram prefs" ON public.telegram_prefs;
CREATE POLICY "own telegram prefs" ON public.telegram_prefs
  FOR ALL
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "own tipsters" ON public.tipsters;
CREATE POLICY "own tipsters" ON public.tipsters
  FOR ALL
  TO authenticated
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

-- Tabelas com RLS habilitado e SEM policy (acesso somente via service_role):
--   public.telegram_sessions
--   public.telegram_updates
