-- Function: public.evaluate_promises
-- Evaluates all active promises for a given date, writes results, adjusts trust, and updates status.

CREATE OR REPLACE FUNCTION public.evaluate_promises(p_user_id uuid, p_date date)
RETURNS void AS $$
DECLARE
    v_promise RECORD;
    v_result text;
    v_weight numeric;
BEGIN
    FOR v_promise IN
        SELECT * FROM public.promises
        WHERE user_id = p_user_id
          AND status = 'active'
          AND p_date BETWEEN starts_at::date AND ends_at::date
    LOOP
        -- Determine result based on check_type
        CASE v_promise.check_type
            WHEN 'task_linked' THEN
                SELECT CASE WHEN COUNT(*) > 0 THEN 'kept' ELSE 'broken' END
                INTO v_result
                FROM public.tasks t
                WHERE t.id = (v_promise.params->>'task_id')::uuid
                  AND t.completed_at::date = p_date;
            WHEN 'time_based' THEN
                SELECT CASE WHEN EXISTS (
                    SELECT 1 FROM public.tasks t
                    WHERE t.id = (v_promise.params->>'task_id')::uuid
                      AND to_char(t.scheduled_at, 'HH24:MI') = v_promise.params->>'time'
                      AND t.completed_at::date = p_date
                ) THEN 'kept' ELSE 'broken' END
                INTO v_result;
            WHEN 'prayer_linked' THEN
                SELECT CASE WHEN COUNT(*) >= (v_promise.params->>'days')::int THEN 'kept' ELSE 'broken' END
                INTO v_result
                FROM public.prayer_logs pl
                WHERE pl.user_id = p_user_id
                  AND pl.date = p_date;
            WHEN 'streak' THEN
                -- simple streak: at least one task completed today
                SELECT CASE WHEN COUNT(*) > 0 THEN 'kept' ELSE 'broken' END
                INTO v_result
                FROM public.tasks t
                WHERE t.user_id = p_user_id AND t.completed_at::date = p_date;
            WHEN 'vow' THEN
                -- Vow result comes from vow_checkin; default kept if no entry (no penalty)
                SELECT COALESCE((SELECT result FROM public.promise_results pr WHERE pr.promise_id = v_promise.id AND pr.result_date = p_date), 'kept')
                INTO v_result;
            ELSE
                v_result := 'broken';
        END CASE;

        -- Insert result
        INSERT INTO public.promise_results (user_id, promise_id, result_date, result)
        VALUES (p_user_id, v_promise.id, p_date, v_result)
        ON CONFLICT (promise_id, result_date) DO UPDATE SET result = EXCLUDED.result;

        -- Adjust trust
        IF v_result = 'kept' THEN
            PERFORM public.adjust_trust(p_user_id, 2, 'promise_kept');
        ELSE
            PERFORM public.adjust_trust(p_user_id, -8, 'promise_broken');
            -- Apply additional penalty up to -3 per other active promise (capped)
            PERFORM public.adjust_trust(p_user_id, -LEAST(3, (SELECT COUNT(*) FROM public.promises WHERE user_id = p_user_id AND status = 'active' AND id <> v_promise.id)), 'promise_other_penalty');
        END IF;

        -- Mark promise as ended if date = ends_at
        IF p_date = v_promise.ends_at::date THEN
            UPDATE public.promises SET status = CASE WHEN v_result = 'kept' THEN 'kept' ELSE 'broken' END
            WHERE id = v_promise.id;
        END IF;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
