-- ============================================================================
-- Switch ระบบดูแลช่วยเหลือนักเรียน from PIN password gate to Google Sign-In (SchoolAuth)
-- Keeps all original care_*(p_password) functions intact for backward compatibility.
-- Safe to run once in Supabase Dashboard -> SQL Editor (project cgwtgqyllalaogdgyxlo).
-- ============================================================================
BEGIN;

CREATE OR REPLACE FUNCTION public.care_require_auth()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.role(), '') <> 'authenticated' THEN
    RAISE EXCEPTION 'unauthorized: please sign in with Google';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.care_require_auth() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.care_require_auth() TO authenticated;

-- 1. List students + profiles
CREATE OR REPLACE FUNCTION public.care_get_students_auth()
RETURNS TABLE(
  id text, name text, grade text, roll_no text, status text, synced_at timestamptz, is_temp boolean,
  student_id text, national_id text, birth_date date, gender text, religion text, nationality text, ethnicity text,
  address_registered text, address_current text, lat double precision, lng double precision, pin_captured_at timestamptz,
  student_phone text, father_name text, father_phone text, father_occupation text,
  mother_name text, mother_phone text, mother_occupation text,
  guardian_name text, guardian_relation text, guardian_phone text,
  parents_marital_status text, family_income_estimate text,
  chronic_disease text, drug_allergy text, food_allergy text, blood_type text, health_coverage text,
  emergency_contact_name text, emergency_contact_phone text, notes text,
  created_at timestamptz, updated_at timestamptz, updated_by text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.care_require_auth();
  RETURN QUERY
    SELECT s.id, s.name, s.grade, s.roll_no, s.status, s.synced_at, s.is_temp,
           p.student_id, p.national_id, p.birth_date, p.gender, p.religion, p.nationality, p.ethnicity,
           p.address_registered, p.address_current, p.lat, p.lng, p.pin_captured_at,
           p.student_phone, p.father_name, p.father_phone, p.father_occupation,
           p.mother_name, p.mother_phone, p.mother_occupation,
           p.guardian_name, p.guardian_relation, p.guardian_phone,
           p.parents_marital_status, p.family_income_estimate,
           p.chronic_disease, p.drug_allergy, p.food_allergy, p.blood_type, p.health_coverage,
           p.emergency_contact_name, p.emergency_contact_phone, p.notes,
           p.created_at, p.updated_at, p.updated_by
    FROM care_students s
    LEFT JOIN care_profiles p ON p.student_id = s.id
    ORDER BY s.grade, s.roll_no;
END;
$$;
REVOKE ALL ON FUNCTION public.care_get_students_auth() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.care_get_students_auth() TO authenticated;

-- 2. Sync status
CREATE OR REPLACE FUNCTION public.care_get_sync_status_auth()
RETURNS TABLE(last_synced_at timestamptz, last_row_count text, last_error text, last_error_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.care_require_auth();
  RETURN QUERY
    SELECT
      (SELECT max(s.synced_at) FROM care_students s),
      (SELECT value FROM care_settings WHERE key = 'last_sync_row_count'),
      (SELECT value FROM care_settings WHERE key = 'last_sync_error'),
      (SELECT value::timestamptz FROM care_settings WHERE key = 'last_sync_error_at');
END;
$$;
REVOKE ALL ON FUNCTION public.care_get_sync_status_auth() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.care_get_sync_status_auth() TO authenticated;

-- 3. Upsert profile (with optimistic conflict check)
CREATE OR REPLACE FUNCTION public.care_upsert_profile_auth(
  p_student_id text,
  p_data jsonb,
  p_updated_by text,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_cur timestamptz;
BEGIN
  PERFORM public.care_require_auth();
  IF NOT EXISTS (SELECT 1 FROM care_students WHERE id = p_student_id) THEN
    RAISE EXCEPTION 'student id % not found in care_students', p_student_id;
  END IF;
  SELECT updated_at INTO v_cur FROM care_profiles WHERE student_id = p_student_id;
  IF p_expected_updated_at IS NOT NULL AND v_cur IS NOT NULL AND v_cur <> p_expected_updated_at THEN
    RAISE EXCEPTION 'CONFLICT: record was updated by another user';
  END IF;

  INSERT INTO care_profiles (
    student_id, national_id, birth_date, gender, religion, nationality, ethnicity,
    address_registered, address_current, student_phone,
    father_name, father_phone, father_occupation,
    mother_name, mother_phone, mother_occupation,
    guardian_name, guardian_relation, guardian_phone,
    parents_marital_status, family_income_estimate,
    chronic_disease, drug_allergy, food_allergy, blood_type, health_coverage,
    emergency_contact_name, emergency_contact_phone, notes,
    updated_by, updated_at
  ) VALUES (
    p_student_id,
    NULLIF(p_data->>'national_id',''), NULLIF(p_data->>'birth_date','')::date, NULLIF(p_data->>'gender',''),
    NULLIF(p_data->>'religion',''), NULLIF(p_data->>'nationality',''), NULLIF(p_data->>'ethnicity',''),
    NULLIF(p_data->>'address_registered',''), NULLIF(p_data->>'address_current',''), NULLIF(p_data->>'student_phone',''),
    NULLIF(p_data->>'father_name',''), NULLIF(p_data->>'father_phone',''), NULLIF(p_data->>'father_occupation',''),
    NULLIF(p_data->>'mother_name',''), NULLIF(p_data->>'mother_phone',''), NULLIF(p_data->>'mother_occupation',''),
    NULLIF(p_data->>'guardian_name',''), NULLIF(p_data->>'guardian_relation',''), NULLIF(p_data->>'guardian_phone',''),
    NULLIF(p_data->>'parents_marital_status',''), NULLIF(p_data->>'family_income_estimate',''),
    NULLIF(p_data->>'chronic_disease',''), NULLIF(p_data->>'drug_allergy',''), NULLIF(p_data->>'food_allergy',''),
    NULLIF(p_data->>'blood_type',''), NULLIF(p_data->>'health_coverage',''),
    NULLIF(p_data->>'emergency_contact_name',''), NULLIF(p_data->>'emergency_contact_phone',''), NULLIF(p_data->>'notes',''),
    p_updated_by, now()
  )
  ON CONFLICT (student_id) DO UPDATE SET
    national_id = EXCLUDED.national_id, birth_date = EXCLUDED.birth_date, gender = EXCLUDED.gender,
    religion = EXCLUDED.religion, nationality = EXCLUDED.nationality, ethnicity = EXCLUDED.ethnicity,
    address_registered = EXCLUDED.address_registered, address_current = EXCLUDED.address_current,
    student_phone = EXCLUDED.student_phone,
    father_name = EXCLUDED.father_name, father_phone = EXCLUDED.father_phone, father_occupation = EXCLUDED.father_occupation,
    mother_name = EXCLUDED.mother_name, mother_phone = EXCLUDED.mother_phone, mother_occupation = EXCLUDED.mother_occupation,
    guardian_name = EXCLUDED.guardian_name, guardian_relation = EXCLUDED.guardian_relation, guardian_phone = EXCLUDED.guardian_phone,
    parents_marital_status = EXCLUDED.parents_marital_status, family_income_estimate = EXCLUDED.family_income_estimate,
    chronic_disease = EXCLUDED.chronic_disease, drug_allergy = EXCLUDED.drug_allergy, food_allergy = EXCLUDED.food_allergy,
    blood_type = EXCLUDED.blood_type, health_coverage = EXCLUDED.health_coverage,
    emergency_contact_name = EXCLUDED.emergency_contact_name, emergency_contact_phone = EXCLUDED.emergency_contact_phone,
    notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.care_upsert_profile_auth(text, jsonb, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.care_upsert_profile_auth(text, jsonb, text, timestamptz) TO authenticated;

-- 4. Capture home GPS pin
CREATE OR REPLACE FUNCTION public.care_capture_pin_auth(p_student_id text, p_lat double precision, p_lng double precision)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.care_require_auth();
  IF NOT EXISTS (SELECT 1 FROM care_students WHERE id = p_student_id) THEN
    RAISE EXCEPTION 'student id % not found in care_students', p_student_id;
  END IF;
  INSERT INTO care_profiles (student_id, lat, lng, pin_captured_at, updated_at)
  VALUES (p_student_id, p_lat, p_lng, now(), now())
  ON CONFLICT (student_id) DO UPDATE SET lat = p_lat, lng = p_lng, pin_captured_at = now(), updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.care_capture_pin_auth(text, double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.care_capture_pin_auth(text, double precision, double precision) TO authenticated;

-- 5. Delete student
CREATE OR REPLACE FUNCTION public.care_delete_student_auth(p_student_id text, p_deleted_by text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.care_require_auth();
  DELETE FROM care_profiles WHERE student_id = p_student_id;
  DELETE FROM care_students WHERE id = p_student_id;
END;
$$;
REVOKE ALL ON FUNCTION public.care_delete_student_auth(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.care_delete_student_auth(text, text) TO authenticated;

-- 6. Add temporary student
CREATE OR REPLACE FUNCTION public.care_add_temp_student_auth(p_name text, p_grade text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id text;
BEGIN
  PERFORM public.care_require_auth();
  v_id := 'TEMP_' || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO care_students (id, name, grade, roll_no, status, synced_at, is_temp)
  VALUES (v_id, btrim(p_name), btrim(p_grade), '999', 'active', now(), true);
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.care_add_temp_student_auth(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.care_add_temp_student_auth(text, text) TO authenticated;

-- 7. Merge temporary student into synced student
CREATE OR REPLACE FUNCTION public.care_merge_temp_auth(p_temp_id text, p_real_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.care_require_auth();
  IF NOT EXISTS (SELECT 1 FROM care_students WHERE id = p_temp_id AND is_temp = true) THEN
    RAISE EXCEPTION 'temp student % not found', p_temp_id;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM care_students WHERE id = p_real_id AND is_temp = false) THEN
    RAISE EXCEPTION 'real student % not found (must be a synced, non-temp id)', p_real_id;
  END IF;

  INSERT INTO care_profiles (student_id) VALUES (p_real_id)
  ON CONFLICT (student_id) DO NOTHING;

  UPDATE care_profiles real_p SET
    national_id = coalesce(real_p.national_id, temp_p.national_id),
    birth_date = coalesce(real_p.birth_date, temp_p.birth_date),
    gender = coalesce(real_p.gender, temp_p.gender),
    religion = coalesce(real_p.religion, temp_p.religion),
    nationality = coalesce(real_p.nationality, temp_p.nationality),
    ethnicity = coalesce(real_p.ethnicity, temp_p.ethnicity),
    address_registered = coalesce(real_p.address_registered, temp_p.address_registered),
    address_current = coalesce(real_p.address_current, temp_p.address_current),
    lat = coalesce(real_p.lat, temp_p.lat),
    lng = coalesce(real_p.lng, temp_p.lng),
    pin_captured_at = coalesce(real_p.pin_captured_at, temp_p.pin_captured_at),
    student_phone = coalesce(real_p.student_phone, temp_p.student_phone),
    father_name = coalesce(real_p.father_name, temp_p.father_name),
    father_phone = coalesce(real_p.father_phone, temp_p.father_phone),
    father_occupation = coalesce(real_p.father_occupation, temp_p.father_occupation),
    mother_name = coalesce(real_p.mother_name, temp_p.mother_name),
    mother_phone = coalesce(real_p.mother_phone, temp_p.mother_phone),
    mother_occupation = coalesce(real_p.mother_occupation, temp_p.mother_occupation),
    guardian_name = coalesce(real_p.guardian_name, temp_p.guardian_name),
    guardian_relation = coalesce(real_p.guardian_relation, temp_p.guardian_relation),
    guardian_phone = coalesce(real_p.guardian_phone, temp_p.guardian_phone),
    parents_marital_status = coalesce(real_p.parents_marital_status, temp_p.parents_marital_status),
    family_income_estimate = coalesce(real_p.family_income_estimate, temp_p.family_income_estimate),
    chronic_disease = coalesce(real_p.chronic_disease, temp_p.chronic_disease),
    drug_allergy = coalesce(real_p.drug_allergy, temp_p.drug_allergy),
    food_allergy = coalesce(real_p.food_allergy, temp_p.food_allergy),
    blood_type = coalesce(real_p.blood_type, temp_p.blood_type),
    health_coverage = coalesce(real_p.health_coverage, temp_p.health_coverage),
    emergency_contact_name = coalesce(real_p.emergency_contact_name, temp_p.emergency_contact_name),
    emergency_contact_phone = coalesce(real_p.emergency_contact_phone, temp_p.emergency_contact_phone),
    notes = CASE WHEN temp_p.notes IS NOT NULL AND temp_p.notes <> '' THEN
              coalesce(real_p.notes || E'\n---\n', '') || temp_p.notes
            ELSE real_p.notes END,
    updated_at = now()
  FROM care_profiles temp_p
  WHERE temp_p.student_id = p_temp_id AND real_p.student_id = p_real_id;

  DELETE FROM care_profiles WHERE student_id = p_temp_id;
  DELETE FROM care_students WHERE id = p_temp_id;
END;
$$;
REVOKE ALL ON FUNCTION public.care_merge_temp_auth(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.care_merge_temp_auth(text, text) TO authenticated;

-- 8. Trigger sync
CREATE OR REPLACE FUNCTION public.care_trigger_sync_auth()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.care_require_auth();
  PERFORM public.care_fire_sync_request();
END;
$$;
REVOKE ALL ON FUNCTION public.care_trigger_sync_auth() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.care_trigger_sync_auth() TO authenticated;

COMMIT;
