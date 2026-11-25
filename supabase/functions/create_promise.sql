-- Function: public.create_promise
-- Creates a promise with validation, caps enforcement, and weight calculation.

CREATE OR REPLACE FUNCTION public.create_promise(
    p_user_id uuid,
    p_text text,
    p_check_type text,
    p_params jsonb,
    p_starts_at timestamptz,
    p_ends_at timestamptz,
    p_client_event_id uuid
) RETURNS jsonb AS $$
DECLARE
    v_caps jsonb;
    v_weights jsonb;
    v_weight numeric;
    v_active_count int;
    v_daily_new int;
    v_level int;
    v_caps_entry jsonb;
    v_result jsonb;
BEGIN
    -- Ensure user is authenticated
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION '55000', '{"error":"unauthenticated"}';
    END IF;
    IF auth.uid() <> p_user_id THEN
        RAISE EXCEPTION '55000', '{"error":"cannot_create_for_other_user"}';
    END IF;

    -- Load caps and weights from config
    SELECT value::jsonb INTO v_caps FROM public.config WHERE key = 'promise_caps';
    SELECT value::jsonb INTO v_weights FROM public.config WHERE key = 'promise_weights';

    -- Determine user level (assumed stored in profiles table)
    SELECT level INTO v_level FROM public.profiles WHERE id = p_user_id;
    IF v_level IS NULL THEN v_level := 1; END IF;

    -- Enforce caps per level for checkable promises
    IF p_check_type <> 'vow' THEN
        v_caps_entry := v_caps->'checkable'->>v_level::text;
        IF v_caps_entry IS NULL THEN
            RAISE EXCEPTION '55000', '{"error":"caps_not_defined"}';
        END IF;
        SELECT COUNT(*) INTO v_active_count FROM public.promises WHERE user_id = p_user_id AND status = 'active' AND check_type <> 'vow';
        IF v_active_count >= (v_caps_entry::int) THEN
            RAISE EXCEPTION '55000', '{"error":"promise_cap_exceeded","cap":' || v_caps_entry || '}';
        END IF;
    END IF;

    -- Daily new promise cap (including vows)
    SELECT COUNT(*) INTO v_daily_new FROM public.promises WHERE user_id = p_user_id AND created_at::date = now()::date;
    IF v_daily_new >= 2 THEN
        RAISE EXCEPTION '55000', '{"error":"daily_new_promise_cap_exceeded"}';
    END IF;

    -- Compute weight from config, never from text
    IF NOT v_weights ? p_check_type THEN
        RAISE EXCEPTION '55000', '{"error":"unknown_check_type"}';
    END IF;
    v_weight := (v_weights->p_check_type->>'default')::numeric;

    INSERT INTO public.promises (
        user_id, text, check_type, params, weight, status, starts_at, ends_at, created_at
    ) VALUES (
        p_user_id, trim(p_text), p_check_type, p_params, v_weight, 'active', p_starts_at, p_ends_at, now()
    ) RETURNING id INTO v_result;

    RETURN jsonb_build_object('id', v_result);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
