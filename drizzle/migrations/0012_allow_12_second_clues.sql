ALTER TABLE public.rooms ALTER COLUMN clue_seconds SET DEFAULT 12;
DO $$
DECLARE f record; d text;
BEGIN
  FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind='f' AND p.prosrc ~ 'p_seconds NOT IN ?\(20,30,45,60\)'
  LOOP
    d := regexp_replace(pg_get_functiondef(f.oid), 'p_seconds NOT IN ?\(20,30,45,60\)', 'p_seconds NOT IN (12,20,30,45,60)', 'g');
    EXECUTE d;
  END LOOP;
END $$;