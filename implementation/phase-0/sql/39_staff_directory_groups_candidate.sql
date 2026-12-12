-- Migration 39: Add subject_group & homeroom_class to public.staff_directory
-- and extend api.gw_portal_manage_directory to accept both optional fields.
BEGIN;

ALTER TABLE public.staff_directory
  ADD COLUMN IF NOT EXISTS subject_group text,
  ADD COLUMN IF NOT EXISTS homeroom_class text;

GRANT SELECT (subject_group, homeroom_class),
      INSERT (subject_group, homeroom_class),
      UPDATE (subject_group, homeroom_class)
  ON public.staff_directory TO school_portal_rpc_owner;

GRANT school_portal_rpc_owner TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
GRANT CREATE ON SCHEMA api TO school_portal_rpc_owner;
SET LOCAL ROLE school_portal_rpc_owner;

CREATE OR REPLACE FUNCTION api.gw_portal_manage_directory(
  p_action text, p_id uuid, p_version timestamptz, p_data jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
SET timezone = 'Asia/Bangkok'
AS $$
DECLARE
  actor uuid := private.assert_portal_admin_mfa();
  saved_version timestamptz;
  image text;
  sort_order integer;
  subj_grp text;
  hr_cls text;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('add', 'edit', 'delete') OR p_id IS NULL
     OR (p_action = 'add') IS DISTINCT FROM (p_version IS NULL)
     OR (p_action = 'delete') IS DISTINCT FROM (p_data IS NULL) THEN
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'invalid_portal_directory_command';
  END IF;

  IF p_action <> 'delete' THEN
    IF jsonb_typeof(p_data) IS DISTINCT FROM 'object'
       OR (p_data - ARRAY['full_name','position','photo','display_order','head_of','employment_type','subject_group','homeroom_class']) <> '{}'::jsonb
       OR nullif(btrim(p_data->>'full_name'), '') IS NULL
       OR nullif(btrim(p_data->>'position'), '') IS NULL
       OR (p_data->>'display_order' IS NOT NULL AND NOT pg_input_is_valid(p_data->>'display_order', 'integer')) THEN
      RAISE SQLSTATE 'PT400' USING MESSAGE = 'invalid_portal_directory_fields';
    END IF;
    image := p_data->>'photo';
    sort_order := (p_data->>'display_order')::integer;
    subj_grp := nullif(btrim(p_data->>'subject_group'), '');
    hr_cls := nullif(btrim(p_data->>'homeroom_class'), '');
    IF (subj_grp IS NOT NULL AND length(subj_grp) > 80) OR (hr_cls IS NOT NULL AND length(hr_cls) > 80) THEN
      RAISE SQLSTATE 'PT400' USING MESSAGE = 'invalid_portal_directory_fields';
    END IF;
    IF image IS NOT NULL AND (length(image) > 2000000 OR image !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$') THEN
      RAISE SQLSTATE 'PT400' USING MESSAGE = 'invalid_portal_directory_photo';
    END IF;
  END IF;

  IF p_action = 'add' THEN
    INSERT INTO public.staff_directory(id, full_name, position, photo, display_order, head_of, employment_type, subject_group, homeroom_class)
    VALUES(
      p_id, btrim(p_data->>'full_name'), btrim(p_data->>'position'), image, coalesce(sort_order, 0),
      nullif(btrim(p_data->>'head_of'), ''), nullif(btrim(p_data->>'employment_type'), ''),
      subj_grp, hr_cls
    )
    ON CONFLICT (id) DO NOTHING RETURNING updated_at INTO saved_version;
  ELSIF p_action = 'edit' THEN
    UPDATE public.staff_directory SET
      full_name = btrim(p_data->>'full_name'),
      position = btrim(p_data->>'position'),
      photo = CASE WHEN p_data ? 'photo' THEN image ELSE photo END,
      display_order = coalesce(sort_order, display_order),
      head_of = CASE WHEN p_data ? 'head_of' THEN nullif(btrim(p_data->>'head_of'), '') ELSE head_of END,
      employment_type = CASE WHEN p_data ? 'employment_type' THEN nullif(btrim(p_data->>'employment_type'), '') ELSE employment_type END,
      subject_group = CASE WHEN p_data ? 'subject_group' THEN subj_grp ELSE subject_group END,
      homeroom_class = CASE WHEN p_data ? 'homeroom_class' THEN hr_cls ELSE homeroom_class END,
      updated_at = clock_timestamp()
    WHERE id = p_id AND updated_at = p_version RETURNING updated_at INTO saved_version;
  ELSE
    DELETE FROM public.staff_directory WHERE id = p_id AND updated_at = p_version
    RETURNING updated_at INTO saved_version;
  END IF;

  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'portal_directory_changed';
  END IF;

  INSERT INTO private.portal_admin_audit(actor_employee_id, action, target_id)
  VALUES(actor, 'directory_' || p_action, p_id::text);

  RETURN jsonb_build_object('id', p_id, 'updated_at', saved_version, 'deleted', p_action = 'delete');
END
$$;

RESET ROLE;
REVOKE ALL ON FUNCTION api.gw_portal_manage_directory(text, uuid, timestamptz, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION api.gw_portal_manage_directory(text, uuid, timestamptz, jsonb) TO authenticated;
REVOKE CREATE ON SCHEMA api FROM school_portal_rpc_owner;
REVOKE school_portal_rpc_owner FROM CURRENT_USER GRANTED BY CURRENT_USER;

COMMIT;
