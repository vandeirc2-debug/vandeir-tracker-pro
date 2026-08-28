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
CREATE OR REPLACE FUNCTION public.claim_extension_pairing_code(_code_hash text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _user_id uuid;
BEGIN
  UPDATE public.extension_pairing_codes
     SET used_at = now()
   WHERE code_hash = _code_hash
     AND used_at IS NULL
     AND expires_at > now()
  RETURNING user_id INTO _user_id;

  RETURN _user_id;
END;
$function$;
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
CREATE OR REPLACE FUNCTION public.merge_lookup_entity(_entity text, _source uuid, _target uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _moved integer := 0;
  _source_name text;
  _target_name text;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF _source = _target THEN
    RAISE EXCEPTION 'origem e destino iguais';
  END IF;
  IF _entity NOT IN ('sports', 'bookmakers', 'tipsters') THEN
    RAISE EXCEPTION 'entidade invalida';
  END IF;

  IF _entity = 'sports' THEN
    SELECT name INTO _source_name FROM public.sports WHERE id = _source AND user_id = _uid;
    SELECT name INTO _target_name FROM public.sports WHERE id = _target AND user_id = _uid;
    IF _source_name IS NULL OR _target_name IS NULL THEN
      RAISE EXCEPTION 'cadastro nao encontrado';
    END IF;
    UPDATE public.bets SET sport_id = _target WHERE user_id = _uid AND sport_id = _source;
    GET DIAGNOSTICS _moved = ROW_COUNT;
    DELETE FROM public.sports WHERE id = _source AND user_id = _uid;

  ELSIF _entity = 'bookmakers' THEN
    SELECT name INTO _source_name FROM public.bookmakers WHERE id = _source AND user_id = _uid;
    SELECT name INTO _target_name FROM public.bookmakers WHERE id = _target AND user_id = _uid;
    IF _source_name IS NULL OR _target_name IS NULL THEN
      RAISE EXCEPTION 'cadastro nao encontrado';
    END IF;
    UPDATE public.bets SET bookmaker_id = _target WHERE user_id = _uid AND bookmaker_id = _source;
    GET DIAGNOSTICS _moved = ROW_COUNT;
    UPDATE public.financial_transactions SET bookmaker_id = _target
      WHERE user_id = _uid AND bookmaker_id = _source;
    UPDATE public.telegram_prefs SET last_bookmaker_id = _target
      WHERE user_id = _uid AND last_bookmaker_id = _source;
    DELETE FROM public.bookmakers WHERE id = _source AND user_id = _uid;

  ELSE
    SELECT name INTO _source_name FROM public.tipsters WHERE id = _source AND user_id = _uid;
    SELECT name INTO _target_name FROM public.tipsters WHERE id = _target AND user_id = _uid;
    IF _source_name IS NULL OR _target_name IS NULL THEN
      RAISE EXCEPTION 'cadastro nao encontrado';
    END IF;
    UPDATE public.bets SET tipster_id = _target WHERE user_id = _uid AND tipster_id = _source;
    GET DIAGNOSTICS _moved = ROW_COUNT;
    UPDATE public.telegram_prefs SET last_tipster_id = _target
      WHERE user_id = _uid AND last_tipster_id = _source;
    DELETE FROM public.tipsters WHERE id = _source AND user_id = _uid;
  END IF;

  INSERT INTO public.merge_audit (user_id, entity, source_id, source_name, target_id, target_name, bets_moved)
  VALUES (_uid, _entity, _source, _source_name, _target, _target_name, _moved);

  RETURN _moved;
END;
$function$;
REVOKE ALL ON FUNCTION public.merge_lookup_entity(_entity text, _source uuid, _target uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_lookup_entity(_entity text, _source uuid, _target uuid) TO authenticated, service_role;

-- public.normalize_name(_name text)
-- security: INVOKER | config: search_path=public
CREATE OR REPLACE FUNCTION public.normalize_name(_name text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT string_agg(
           CASE WHEN length(w) > 3 AND right(w, 1) = 's' THEN left(w, length(w) - 1) ELSE w END,
           ''
           ORDER BY ord
         )
  FROM (
    SELECT w, ord
    FROM regexp_split_to_table(
      regexp_replace(
        lower(translate(coalesce(_name, ''),
          'áàãâäéèêëíìîïóòõôöúùûüçñÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇÑ',
          'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')),
        '[^a-z0-9]+', ' ', 'g'),
      '\s+') WITH ORDINALITY AS t(w, ord)
    WHERE w <> ''
  ) parts
$function$;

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
