-- Function: public.vow_checkin
-- Records a daily check‑in for a vow. Idempotent, adds +1 trust per day, never a loss.

CREATE OR REPLACE FUNCTION public.vow_checkin(
    p_user_id uuid,
    p_promise_id uuid,
    p_kept boolean,
    p_client_event_id uuid
) RETURNS jsonb AS $$
DECLARE
    v_existing int;
    v_result jsonb;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION '55000', '{"error":"unauthenticated"}';
    END IF;
    IF auth.uid() <> p_user_id THEN
        RAISE EXCEPTION '55000', '{"error":"cannot_checkin_for_other_user"}';
    END IF;

    -- Ensure the promise exists and is a vow
    IF NOT EXISTS (SELECT 1 FROM public.promises WHERE id = p_promise_id AND user_id = p_user_id AND check_type = 'vow') THEN
        RAISE EXCEPTION '55000', '{"error":"vow_not_found"}';
    END IF;

    -- Idempotent: one result per day
    SELECT COUNT(*) INTO v_existing FROM public.promise_results
        WHERE promise_id = p_promise_id AND result_date = now()::date;
    IF v_existing > 0 THEN
        RETURN jsonb_build_object('status','already_checked_in');
    END IF;

    INSERT INTO public.promise_results (
        user_id, promise_id, result_date, result
    ) VALUES (
        p_user_id, p_promise_id, now()::date,
        CASE WHEN p_kept THEN 'kept' ELSE 'broken' END
    );

    -- Adjust trust if kept (vow never penalises)
    IF p_kept THEN
        PERFORM public.adjust_trust(p_user_id, 1, 'vow_checkin');
    END IF;

    RETURN jsonb_build_object('status','checked_in');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
