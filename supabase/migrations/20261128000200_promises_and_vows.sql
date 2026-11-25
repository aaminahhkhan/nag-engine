-- Migration: Promises & Vows (Milestone 9)
-- Creates tables, RLS policies, and config rows for promise caps and weights

-- 1. Create promises table
CREATE TABLE public.promises (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES auth.users(id),
    text text NOT NULL,
    check_type text NOT NULL CHECK (check_type IN ('task_linked','time_based','prayer_linked','streak','vow')),
    params jsonb NOT NULL,
    weight numeric NOT NULL,
    status text NOT NULL CHECK (status IN ('active','kept','broken','ended')),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Create promise_results table
CREATE TABLE public.promise_results (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES auth.users(id),
    promise_id uuid NOT NULL REFERENCES public.promises(id) ON DELETE CASCADE,
    result_date date NOT NULL,
    result text NOT NULL CHECK (result IN ('kept','broken')),
    UNIQUE (promise_id, result_date)
);

-- 3. RLS policies – only the owner can read/write
CREATE POLICY "owner_select_promises" ON public.promises
    FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "owner_insert_promises" ON public.promises
    FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "owner_update_promises" ON public.promises
    FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "owner_delete_promises" ON public.promises
    FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "owner_select_results" ON public.promise_results
    FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "owner_insert_results" ON public.promise_results
    FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "owner_update_results" ON public.promise_results
    FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "owner_delete_results" ON public.promise_results
    FOR DELETE USING (auth.uid() = user_id);

ALTER TABLE public.promises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promise_results ENABLE ROW LEVEL SECURITY;

-- 4. Config rows for caps (per level) and weights per check_type / difficulty
INSERT INTO public.config (key, value) VALUES
    ('promise_caps', '{"checkable": {"1":3,"2":3,"3":3,"4":3,"5":3,"6":3,"7":3,"8":3,"9":3,"10":5,"11":5,"12":5,"13":5,"14":5,"15":5,"16":5,"17":5,"18":5,"19":5,"20":7,"21":7,"22":7,"23":7,"24":7,"25":7,"26":7,"27":7,"28":7,"29":7,"30":7}}'),
    ('vow_caps', '{"daily":3}'),
    ('promise_weights', '{
        "task_linked": {"default": 1},
        "time_based": {"default": 1.2},
        "prayer_linked": {"default": 1.5},
        "streak": {"default": 2},
        "vow": {"default": 0.5}
    }');

-- 5. Register RPCs (SQL files are imported separately)
\i supabase/functions/create_promise.sql
\i supabase/functions/vow_checkin.sql
\i supabase/functions/evaluate_promises.sql
