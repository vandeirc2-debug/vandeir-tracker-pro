-- Vandeir Tracker Pro — functions.sql (funcoes do schema public)
-- Gerado automaticamente a partir do banco Supabase ATIVO (catálogo pg_*).
-- Nenhum segredo, hash de senha ou token está incluído neste arquivo.
-- Ordem de aplicação: schema.sql -> functions.sql -> triggers.sql -> indexes.sql -> policies.sql -> data.sql


-- public.check_bookmaker_alias_owner()
-- security: INVOKER | config: search_path=public
CREATE OR REPLACE FUNCTION public.check_bookmaker_alias_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _owner uuid;
BEGIN
  SELECT user_id INTO _owner FROM public.bookmakers WHERE id = NEW.bookmaker_id;
  IF _owner IS NULL OR _owner <> NEW.user_id THEN
    RAISE EXCEPTION 'alias must point to a bookmaker owned by the same user';
  END IF;
  RETURN NEW;
END;
$function$;

-- public.claim_extension_pairing_code(_code_hash text)
-- security: DEFINER | config: search_path=public
;
REVOKE ALL ON FUNCTION public.claim_extension_pairing_code(_code_hash text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_extension_pairing_code(_code_hash text) TO authenticated, service_role;

-- public.compute_bet_profit()
-- security: INVOKER | config: search_path=public
CREATE OR REPLACE FUNCTION public.compute_bet_profit()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
$function$;

-- public.merge_lookup_entity(_entity text, _source uuid, _target uuid)
-- security: DEFINER | config: search_path=public
;
REVOKE ALL ON FUNCTION public.merge_lookup_entity(_entity text, _source uuid, _target uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_lookup_entity(_entity text, _source uuid, _target uuid) TO authenticated, service_role;

-- public.normalize_name(_name text)
-- security: INVOKER | config: search_path=public
;

-- public.set_updated_at()
-- security: INVOKER | config: search_path=public
CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;
