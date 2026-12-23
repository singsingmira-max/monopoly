/*
# Fix administrator password hashing casts

1. Modified Functions
- `verify_admin_login` keeps the same local-facing RPC contract but now explicitly casts the hashing algorithm argument to `text`.
- `update_game_settings` keeps the same validated settings and password-change contract with the same explicit cast.

2. Purpose
- PostgreSQL could not resolve `digest(text, unknown)` when the hashing algorithm was passed as an untyped string literal.
- Explicit casts make password verification and password updates work consistently.

3. Security
- The functions remain `SECURITY DEFINER` with a fixed `search_path`.
- Passwords remain stored only as SHA-256 hashes.
- Existing execute grants and row-level security remain unchanged.

4. Important Notes
- The browser now performs administrator login locally through `localStorage`; these functions are retained for synchronizing the prize editor when it saves settings.
- No table, row, or stored password data is deleted or recreated.
*/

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

  RETURN v_hash = encode(digest(p_password, 'sha256'::text), 'hex');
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

  IF v_hash IS NULL OR v_hash <> encode(digest(p_current_password, 'sha256'::text), 'hex') THEN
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
    SET password_hash = encode(digest(p_new_password, 'sha256'::text), 'hex'),
        updated_at = now()
    WHERE username = v_username;
  END IF;

  RETURN true;
END;
$$;
