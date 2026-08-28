-- Vandeir Tracker Pro — triggers.sql (triggers do schema public)
-- Gerado automaticamente a partir do banco Supabase ATIVO (catálogo pg_*).
-- Nenhum segredo, hash de senha ou token está incluído neste arquivo.
-- Ordem de aplicação: schema.sql -> functions.sql -> triggers.sql -> indexes.sql -> policies.sql -> data.sql


-- Tabela: public.bets
DROP TRIGGER IF EXISTS bets_profit ON public.bets;
CREATE TRIGGER bets_profit BEFORE INSERT OR UPDATE ON public.bets FOR EACH ROW EXECUTE FUNCTION compute_bet_profit();
DROP TRIGGER IF EXISTS bets_updated_at ON public.bets;
CREATE TRIGGER bets_updated_at BEFORE UPDATE ON public.bets FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Tabela: public.bookmaker_aliases
DROP TRIGGER IF EXISTS bookmaker_aliases_owner_check ON public.bookmaker_aliases;
CREATE TRIGGER bookmaker_aliases_owner_check BEFORE INSERT OR UPDATE ON public.bookmaker_aliases FOR EACH ROW EXECUTE FUNCTION check_bookmaker_alias_owner();

-- Tabela: public.profiles
DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Tabela: public.telegram_drafts
DROP TRIGGER IF EXISTS telegram_drafts_updated_at ON public.telegram_drafts;
CREATE TRIGGER telegram_drafts_updated_at BEFORE UPDATE ON public.telegram_drafts FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Tabela: public.telegram_jobs
DROP TRIGGER IF EXISTS telegram_jobs_updated_at ON public.telegram_jobs;
CREATE TRIGGER telegram_jobs_updated_at BEFORE UPDATE ON public.telegram_jobs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Tabela: public.telegram_prefs
DROP TRIGGER IF EXISTS telegram_prefs_updated_at ON public.telegram_prefs;
CREATE TRIGGER telegram_prefs_updated_at BEFORE UPDATE ON public.telegram_prefs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Tabela: public.telegram_sessions
DROP TRIGGER IF EXISTS telegram_sessions_updated_at ON public.telegram_sessions;
CREATE TRIGGER telegram_sessions_updated_at BEFORE UPDATE ON public.telegram_sessions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
