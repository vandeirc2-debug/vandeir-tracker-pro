REVOKE ALL ON FUNCTION public.merge_lookup_entity(text, uuid, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.merge_lookup_entity(text, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_lookup_entity(text, uuid, uuid) TO authenticated;