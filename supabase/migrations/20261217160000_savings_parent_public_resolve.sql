-- Direct student-number balance lookup resolver for savings-parent Edge Function.
-- Granted ONLY to service_role (never anon/authenticated).
-- Returns ONLY the internal ledger key (S...) for an active mapped student; returns NULL on 0 or ambiguous matches.
BEGIN;

CREATE OR REPLACE FUNCTION api.savings_parent_public_resolve(p_student_number text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  cleaned text;
  exact_key text;
  stripped text;
  matched_count integer;
  fuzzy_key text;
BEGIN
  cleaned := btrim(coalesce(p_student_number, ''));
  IF cleaned !~ '^[0-9]{1,24}$' THEN
    RETURN NULL;
  END IF;

  -- 1. Exact match (preserving leading zeros, e.g. '00142')
  SELECT m.savings_student_key
    INTO exact_key
    FROM private.savings_parent_student_map m
   WHERE m.school_student_number = cleaned
     AND m.active = true;

  IF exact_key IS NOT NULL THEN
    RETURN exact_key;
  END IF;

  -- 2. Leading-zero tolerant match ONLY if uniquely matched (e.g. '142' -> '00142')
  stripped := ltrim(cleaned, '0');
  IF stripped = '' THEN
    RETURN NULL;
  END IF;

  SELECT count(*), min(m.savings_student_key)
    INTO matched_count, fuzzy_key
    FROM private.savings_parent_student_map m
   WHERE ltrim(m.school_student_number, '0') = stripped
     AND m.active = true;

  IF matched_count = 1 THEN
    RETURN fuzzy_key;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION api.savings_parent_public_resolve(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION api.savings_parent_public_resolve(text) TO service_role;
ALTER FUNCTION api.savings_parent_public_resolve(text) OWNER TO school_portal_rpc_owner;

COMMIT;
