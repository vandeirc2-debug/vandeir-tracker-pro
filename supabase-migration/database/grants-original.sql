-- Vandeir Tracker Pro — grants-original.sql
-- BACKUP FIEL dos grants do schema public no banco Supabase ATIVO (catalogo pg_class.relacl).
-- Aplicar DEPOIS de schema.sql para reproduzir exatamente o comportamento atual.
-- No projeto atual anon, authenticated, service_role e postgres possuem TODOS os privilegios
-- de tabela; a seguranca efetiva vem do RLS (todas as 19 tabelas com RLS habilitado e
-- policies restritas a authenticated + auth.uid()).
-- Alternativa opcional e mais restritiva: grants-hardened.sql (altera o comportamento original).

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL ON TABLE public.bankrolls TO anon;
GRANT ALL ON TABLE public.bankrolls TO authenticated;
GRANT ALL ON TABLE public.bankrolls TO service_role;
GRANT ALL ON TABLE public.bankrolls TO postgres;
GRANT ALL ON TABLE public.bet_ingestions TO anon;
GRANT ALL ON TABLE public.bet_ingestions TO authenticated;
GRANT ALL ON TABLE public.bet_ingestions TO service_role;
GRANT ALL ON TABLE public.bet_ingestions TO postgres;
GRANT ALL ON TABLE public.bets TO anon;
GRANT ALL ON TABLE public.bets TO authenticated;
GRANT ALL ON TABLE public.bets TO service_role;
GRANT ALL ON TABLE public.bets TO postgres;
GRANT ALL ON TABLE public.bookmaker_aliases TO anon;
GRANT ALL ON TABLE public.bookmaker_aliases TO authenticated;
GRANT ALL ON TABLE public.bookmaker_aliases TO service_role;
GRANT ALL ON TABLE public.bookmaker_aliases TO postgres;
GRANT ALL ON TABLE public.bookmakers TO anon;
GRANT ALL ON TABLE public.bookmakers TO authenticated;
GRANT ALL ON TABLE public.bookmakers TO service_role;
GRANT ALL ON TABLE public.bookmakers TO postgres;
GRANT ALL ON TABLE public.extension_bet_drafts TO anon;
GRANT ALL ON TABLE public.extension_bet_drafts TO authenticated;
GRANT ALL ON TABLE public.extension_bet_drafts TO service_role;
GRANT ALL ON TABLE public.extension_bet_drafts TO postgres;
GRANT ALL ON TABLE public.extension_pairing_codes TO anon;
GRANT ALL ON TABLE public.extension_pairing_codes TO authenticated;
GRANT ALL ON TABLE public.extension_pairing_codes TO service_role;
GRANT ALL ON TABLE public.extension_pairing_codes TO postgres;
GRANT ALL ON TABLE public.extension_sessions TO anon;
GRANT ALL ON TABLE public.extension_sessions TO authenticated;
GRANT ALL ON TABLE public.extension_sessions TO service_role;
GRANT ALL ON TABLE public.extension_sessions TO postgres;
GRANT ALL ON TABLE public.financial_transactions TO anon;
GRANT ALL ON TABLE public.financial_transactions TO authenticated;
GRANT ALL ON TABLE public.financial_transactions TO service_role;
GRANT ALL ON TABLE public.financial_transactions TO postgres;
GRANT ALL ON TABLE public.merge_audit TO anon;
GRANT ALL ON TABLE public.merge_audit TO authenticated;
GRANT ALL ON TABLE public.merge_audit TO service_role;
GRANT ALL ON TABLE public.merge_audit TO postgres;
GRANT ALL ON TABLE public.profiles TO anon;
GRANT ALL ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;
GRANT ALL ON TABLE public.profiles TO postgres;
GRANT ALL ON TABLE public.sports TO anon;
GRANT ALL ON TABLE public.sports TO authenticated;
GRANT ALL ON TABLE public.sports TO service_role;
GRANT ALL ON TABLE public.sports TO postgres;
GRANT ALL ON TABLE public.telegram_drafts TO anon;
GRANT ALL ON TABLE public.telegram_drafts TO authenticated;
GRANT ALL ON TABLE public.telegram_drafts TO service_role;
GRANT ALL ON TABLE public.telegram_drafts TO postgres;
GRANT ALL ON TABLE public.telegram_jobs TO anon;
GRANT ALL ON TABLE public.telegram_jobs TO authenticated;
GRANT ALL ON TABLE public.telegram_jobs TO service_role;
GRANT ALL ON TABLE public.telegram_jobs TO postgres;
GRANT ALL ON TABLE public.telegram_links TO anon;
GRANT ALL ON TABLE public.telegram_links TO authenticated;
GRANT ALL ON TABLE public.telegram_links TO service_role;
GRANT ALL ON TABLE public.telegram_links TO postgres;
GRANT ALL ON TABLE public.telegram_prefs TO anon;
GRANT ALL ON TABLE public.telegram_prefs TO authenticated;
GRANT ALL ON TABLE public.telegram_prefs TO service_role;
GRANT ALL ON TABLE public.telegram_prefs TO postgres;
GRANT ALL ON TABLE public.telegram_sessions TO anon;
GRANT ALL ON TABLE public.telegram_sessions TO authenticated;
GRANT ALL ON TABLE public.telegram_sessions TO service_role;
GRANT ALL ON TABLE public.telegram_sessions TO postgres;
GRANT ALL ON TABLE public.telegram_updates TO anon;
GRANT ALL ON TABLE public.telegram_updates TO authenticated;
GRANT ALL ON TABLE public.telegram_updates TO service_role;
GRANT ALL ON TABLE public.telegram_updates TO postgres;
GRANT ALL ON TABLE public.tipsters TO anon;
GRANT ALL ON TABLE public.tipsters TO authenticated;
GRANT ALL ON TABLE public.tipsters TO service_role;
GRANT ALL ON TABLE public.tipsters TO postgres;

-- Funcoes expostas via Data API (mesmo comportamento do banco atual):
GRANT EXECUTE ON FUNCTION public.merge_lookup_entity(text, uuid, uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_extension_pairing_code(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.normalize_name(text) TO anon, authenticated, service_role;
