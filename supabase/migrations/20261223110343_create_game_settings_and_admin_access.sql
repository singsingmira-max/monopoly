/*
# Create shared game settings and protected admin access

1. New Tables
- `game_settings` stores the public prize fund shown to workers and the finish screen.
- `game_settings.id` is the single shared settings row identifier.
- `game_settings.first_prize`, `second_prize`, and `third_prize` describe finish rewards.
- `game_settings.safe_reward` describes the Safe square reward.
- `game_settings.lap_bonus` describes the full-lap reward.
- `game_settings.season_bonus` describes the seasonal special bonus.
- `game_settings.updated_at` records the latest save time.
- `admin_access` stores only SHA-256 password hashes for the two named administrators.
- `admin_access.username` identifies `Xypken` or `sbahbas`.
- `admin_access.password_hash` is never granted to the browser role.

2. Seed Data
- The shared settings row starts with the requested example prize descriptions.
- Both administrators start with the password `admin2026`.

3. Security
- Row-level security is enabled on both tables.
- Workers can read the public prize settings.
- Direct browser writes are denied; the only write path is a password-checked security-definer function.
- Admin password verification and settings updates are exposed only through validated functions.
- Passwords are stored as hashes, never as plain text.

4. Important Notes
- This is a single shared game, so prize settings intentionally apply to every worker.
- The database function validates the administrator name, current password, and all prize text before saving.
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.game_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  first_prize text NOT NULL DEFAULT '$150 + выбор смен',
  second_prize text NOT NULL DEFAULT '$100 + выбор смен',
  third_prize text NOT NULL DEFAULT '$50 + выбор смен',
  safe_reward text NOT NULL DEFAULT '+$10 на баланс',
  lap_bonus text NOT NULL DEFAULT '+1% к ставке',
  season_bonus text NOT NULL DEFAULT 'Спецбонус сезона: дополнительный выходной',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_access (
  username text PRIMARY KEY CHECK (username IN ('xypken', 'sbahbas')),
  password_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.game_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_access ENABLE ROW LEVEL SECURITY;

INSERT INTO public.game_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.admin_access (username, password_hash)
VALUES
  ('xypken', encode(digest('admin2026', 'sha256'), 'hex')),
  ('sbahbas', encode(digest('admin2026', 'sha256'), 'hex'))
ON CONFLICT (username) DO NOTHING;

DROP POLICY IF EXISTS "Workers can read prize settings" ON public.game_settings;
CREATE POLICY "Workers can read prize settings"
ON public.game_settings FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Direct prize inserts are denied" ON public.game_settings;
CREATE POLICY "Direct prize inserts are denied"
ON public.game_settings FOR INSERT
TO anon, authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "Direct prize updates are denied" ON public.game_settings;
CREATE POLICY "Direct prize updates are denied"
ON public.game_settings FOR UPDATE
TO anon, authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "Direct prize deletes are denied" ON public.game_settings;
CREATE POLICY "Direct prize deletes are denied"
ON public.game_settings FOR DELETE
TO anon, authenticated
USING (false);

DROP POLICY IF EXISTS "Admin access is not directly readable" ON public.admin_access;
CREATE POLICY "Admin access is not directly readable"
ON public.admin_access FOR SELECT
TO anon, authenticated
USING (false);

DROP POLICY IF EXISTS "Direct admin inserts are denied" ON public.admin_access;
CREATE POLICY "Direct admin inserts are denied"
ON public.admin_access FOR INSERT
TO anon, authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "Direct admin updates are denied" ON public.admin_access;
CREATE POLICY "Direct admin updates are denied"
ON public.admin_access FOR UPDATE
TO anon, authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "Direct admin deletes are denied" ON public.admin_access;
CREATE POLICY "Direct admin deletes are denied"
ON public.admin_access FOR DELETE
TO anon, authenticated
USING (false);

CREATE OR REPLACE FUNCTION public.verify_admin_login(
  p_username text,
  p_password text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hash text;
BEGIN
  IF lower(trim(p_username)) NOT IN ('xypken', 'sbahbas') OR p_password IS NULL THEN
    RETURN false;
  END IF;

  SELECT password_hash INTO v_hash
  FROM public.admin_access
  WHERE username = lower(trim(p_username));

  RETURN v_hash = encode(digest(p_password, 'sha256'), 'hex');
END;
$$;

CREATE OR REPLACE FUNCTION public.update_game_settings(
  p_admin_username text,
  p_current_password text,
  p_first_prize text,
  p_second_prize text,
  p_third_prize text,
  p_safe_reward text,
  p_lap_bonus text,
  p_season_bonus text,
  p_new_password text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username text := lower(trim(p_admin_username));
  v_hash text;
BEGIN
  IF v_username NOT IN ('xypken', 'sbahbas') OR p_current_password IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT password_hash INTO v_hash
  FROM public.admin_access
  WHERE username = v_username;

  IF v_hash IS NULL OR v_hash <> encode(digest(p_current_password, 'sha256'), 'hex') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_first_prize IS NULL OR length(trim(p_first_prize)) NOT BETWEEN 1 AND 240
    OR p_second_prize IS NULL OR length(trim(p_second_prize)) NOT BETWEEN 1 AND 240
    OR p_third_prize IS NULL OR length(trim(p_third_prize)) NOT BETWEEN 1 AND 240
    OR p_safe_reward IS NULL OR length(trim(p_safe_reward)) NOT BETWEEN 1 AND 240
    OR p_lap_bonus IS NULL OR length(trim(p_lap_bonus)) NOT BETWEEN 1 AND 240
    OR p_season_bonus IS NULL OR length(trim(p_season_bonus)) NOT BETWEEN 1 AND 240 THEN
    RAISE EXCEPTION 'Invalid prize settings';
  END IF;

  UPDATE public.game_settings
  SET first_prize = trim(p_first_prize),
      second_prize = trim(p_second_prize),
      third_prize = trim(p_third_prize),
      safe_reward = trim(p_safe_reward),
      lap_bonus = trim(p_lap_bonus),
      season_bonus = trim(p_season_bonus),
      updated_at = now()
  WHERE id = 1;

  IF p_new_password IS NOT NULL AND length(p_new_password) > 0 THEN
    IF length(p_new_password) < 6 OR length(p_new_password) > 128 THEN
      RAISE EXCEPTION 'Invalid password';
    END IF;

    UPDATE public.admin_access
    SET password_hash = encode(digest(p_new_password, 'sha256'), 'hex'),
        updated_at = now()
    WHERE username = v_username;
  END IF;

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.verify_admin_login(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_game_settings(text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT SELECT ON public.game_settings TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_admin_login(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_game_settings(text, text, text, text, text, text, text, text, text) TO anon, authenticated;
