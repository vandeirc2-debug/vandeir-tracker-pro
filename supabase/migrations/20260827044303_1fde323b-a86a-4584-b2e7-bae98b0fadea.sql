CREATE TABLE public.extension_pairing_codes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL UNIQUE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone NOT NULL,
  used_at timestamp with time zone
);

GRANT SELECT ON public.extension_pairing_codes TO authenticated;
GRANT ALL ON public.extension_pairing_codes TO service_role;
ALTER TABLE public.extension_pairing_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own extension pairing codes read" ON public.extension_pairing_codes
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE INDEX extension_pairing_codes_user_idx ON public.extension_pairing_codes (user_id, created_at DESC);

CREATE TABLE public.extension_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  label text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone NOT NULL,
  revoked_at timestamp with time zone
);

GRANT SELECT, UPDATE ON public.extension_sessions TO authenticated;
GRANT ALL ON public.extension_sessions TO service_role;
ALTER TABLE public.extension_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own extension sessions read" ON public.extension_sessions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own extension sessions revoke" ON public.extension_sessions
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX extension_sessions_user_idx ON public.extension_sessions (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.claim_extension_pairing_code(_code_hash text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

REVOKE ALL ON FUNCTION public.claim_extension_pairing_code(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_extension_pairing_code(text) FROM anon;
REVOKE ALL ON FUNCTION public.claim_extension_pairing_code(text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.claim_extension_pairing_code(text) TO service_role;