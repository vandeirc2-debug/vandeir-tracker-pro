CREATE TABLE public.bookmaker_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bookmaker_id uuid NOT NULL REFERENCES public.bookmakers(id) ON DELETE CASCADE,
  alias text NOT NULL,
  alias_key text GENERATED ALWAYS AS (public.normalize_name(alias)) STORED,
  kind text NOT NULL DEFAULT 'label' CHECK (kind IN ('label', 'domain')),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.bookmaker_aliases TO authenticated;
GRANT ALL ON public.bookmaker_aliases TO service_role;

ALTER TABLE public.bookmaker_aliases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own bookmaker aliases" ON public.bookmaker_aliases
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE UNIQUE INDEX bookmaker_aliases_user_kind_key_uidx
  ON public.bookmaker_aliases (user_id, kind, alias_key);
CREATE INDEX bookmaker_aliases_lookup_idx
  ON public.bookmaker_aliases (user_id, kind, alias_key);
CREATE INDEX bookmaker_aliases_bookmaker_idx
  ON public.bookmaker_aliases (bookmaker_id);

CREATE OR REPLACE FUNCTION public.check_bookmaker_alias_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _owner uuid;
BEGIN
  SELECT user_id INTO _owner FROM public.bookmakers WHERE id = NEW.bookmaker_id;
  IF _owner IS NULL OR _owner <> NEW.user_id THEN
    RAISE EXCEPTION 'alias must point to a bookmaker owned by the same user';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER bookmaker_aliases_owner_check
  BEFORE INSERT OR UPDATE ON public.bookmaker_aliases
  FOR EACH ROW EXECUTE FUNCTION public.check_bookmaker_alias_owner();

INSERT INTO public.bookmaker_aliases (user_id, bookmaker_id, alias, kind)
SELECT b.user_id, b.id, seed.alias, 'label'
FROM (VALUES
  ('ESPORTIVAVIP', 'Esportiva'),
  ('Betersporte', 'BETesporte'),
  ('Rei do Pitaco', 'Pitaco')
) AS seed(alias, canonical)
JOIN public.bookmakers b
  ON public.normalize_name(b.name) = public.normalize_name(seed.canonical)
ON CONFLICT (user_id, kind, alias_key) DO NOTHING;