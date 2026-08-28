-- Vandeir Tracker Pro — grants-hardened.sql
-- OPCIONAL. Nao e um backup fiel: endurece os grants em relacao ao banco atual.
-- Diferencas em relacao a grants-original.sql:
--   * remove completamente o acesso do role anon (nenhuma policy concede acesso a anon hoje);
--   * limita authenticated a SELECT/INSERT/UPDATE/DELETE (sem TRUNCATE/REFERENCES/TRIGGER/MAINTAIN).
-- Use apenas se quiser essa mudanca de comportamento de forma consciente.
-- Para restaurar o estado original, aplique grants-original.sql.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

REVOKE ALL ON TABLE public.bankrolls FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bankrolls TO authenticated;
GRANT ALL ON TABLE public.bankrolls TO service_role;
REVOKE ALL ON TABLE public.bet_ingestions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bet_ingestions TO authenticated;
GRANT ALL ON TABLE public.bet_ingestions TO service_role;
REVOKE ALL ON TABLE public.bets FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bets TO authenticated;
GRANT ALL ON TABLE public.bets TO service_role;
REVOKE ALL ON TABLE public.bookmaker_aliases FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bookmaker_aliases TO authenticated;
GRANT ALL ON TABLE public.bookmaker_aliases TO service_role;
REVOKE ALL ON TABLE public.bookmakers FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bookmakers TO authenticated;
GRANT ALL ON TABLE public.bookmakers TO service_role;
REVOKE ALL ON TABLE public.extension_bet_drafts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.extension_bet_drafts TO authenticated;
GRANT ALL ON TABLE public.extension_bet_drafts TO service_role;
REVOKE ALL ON TABLE public.extension_pairing_codes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.extension_pairing_codes TO authenticated;
GRANT ALL ON TABLE public.extension_pairing_codes TO service_role;
REVOKE ALL ON TABLE public.extension_sessions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.extension_sessions TO authenticated;
GRANT ALL ON TABLE public.extension_sessions TO service_role;
REVOKE ALL ON TABLE public.financial_transactions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.financial_transactions TO authenticated;
GRANT ALL ON TABLE public.financial_transactions TO service_role;
REVOKE ALL ON TABLE public.merge_audit FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.merge_audit TO authenticated;
GRANT ALL ON TABLE public.merge_audit TO service_role;
REVOKE ALL ON TABLE public.profiles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;
REVOKE ALL ON TABLE public.sports FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sports TO authenticated;
GRANT ALL ON TABLE public.sports TO service_role;
REVOKE ALL ON TABLE public.telegram_drafts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.telegram_drafts TO authenticated;
GRANT ALL ON TABLE public.telegram_drafts TO service_role;
REVOKE ALL ON TABLE public.telegram_jobs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.telegram_jobs TO authenticated;
GRANT ALL ON TABLE public.telegram_jobs TO service_role;
REVOKE ALL ON TABLE public.telegram_links FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.telegram_links TO authenticated;
GRANT ALL ON TABLE public.telegram_links TO service_role;
REVOKE ALL ON TABLE public.telegram_prefs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.telegram_prefs TO authenticated;
GRANT ALL ON TABLE public.telegram_prefs TO service_role;
REVOKE ALL ON TABLE public.telegram_sessions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.telegram_sessions TO authenticated;
GRANT ALL ON TABLE public.telegram_sessions TO service_role;
REVOKE ALL ON TABLE public.telegram_updates FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.telegram_updates TO authenticated;
GRANT ALL ON TABLE public.telegram_updates TO service_role;
REVOKE ALL ON TABLE public.tipsters FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tipsters TO authenticated;
GRANT ALL ON TABLE public.tipsters TO service_role;

-- Funcoes: somente authenticated/service_role.
REVOKE ALL ON FUNCTION public.merge_lookup_entity(text, uuid, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.claim_extension_pairing_code(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.merge_lookup_entity(text, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_extension_pairing_code(text) TO authenticated, service_role;
