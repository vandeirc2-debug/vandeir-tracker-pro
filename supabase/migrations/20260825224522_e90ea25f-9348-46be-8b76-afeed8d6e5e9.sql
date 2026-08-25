-- Normalização de nomes: minúsculas, sem acento, sem pontuação/espaços e sem plural simples
CREATE OR REPLACE FUNCTION public.normalize_name(_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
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
$$;

ALTER TABLE public.sports
  ADD COLUMN IF NOT EXISTS name_key text GENERATED ALWAYS AS (public.normalize_name(name)) STORED;
ALTER TABLE public.bookmakers
  ADD COLUMN IF NOT EXISTS name_key text GENERATED ALWAYS AS (public.normalize_name(name)) STORED;
ALTER TABLE public.tipsters
  ADD COLUMN IF NOT EXISTS name_key text GENERATED ALWAYS AS (public.normalize_name(name)) STORED;

CREATE INDEX IF NOT EXISTS sports_user_name_key_idx ON public.sports (user_id, name_key);
CREATE INDEX IF NOT EXISTS bookmakers_user_name_key_idx ON public.bookmakers (user_id, name_key);
CREATE INDEX IF NOT EXISTS tipsters_user_name_key_idx ON public.tipsters (user_id, name_key);

-- Trilha de auditoria das mesclagens
CREATE TABLE IF NOT EXISTS public.merge_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity text NOT NULL,
  source_id uuid NOT NULL,
  source_name text NOT NULL,
  target_id uuid NOT NULL,
  target_name text NOT NULL,
  bets_moved integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.merge_audit TO authenticated;
GRANT ALL ON public.merge_audit TO service_role;

ALTER TABLE public.merge_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own merge audit read" ON public.merge_audit
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own merge audit insert" ON public.merge_audit
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS merge_audit_user_created_idx ON public.merge_audit (user_id, created_at DESC);

-- Mesclagem confirmada pelo usuário
CREATE OR REPLACE FUNCTION public.merge_lookup_entity(_entity text, _source uuid, _target uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

REVOKE ALL ON FUNCTION public.merge_lookup_entity(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_lookup_entity(text, uuid, uuid) TO authenticated;