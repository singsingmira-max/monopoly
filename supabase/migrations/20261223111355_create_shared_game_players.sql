/*
# Create shared game players for live board control

1. New Tables
- `game_players` stores the shared worker roster for the single game.
- `game_players.id` is the stable player identifier.
- `game_players.name` is the worker nickname shown on the board and ranking.
- `game_players.avatar` is the selected anime avatar number from 1 to 6.
- `game_players.position` is the current board cell from 0 to 40.
- `game_players.score` is the worker's current savings/ranking score.
- `game_players.created_at` records when the worker was added.
- `game_players.updated_at` records the latest game change.

2. Security
- Row-level security is enabled.
- This is an intentionally shared single-tenant game roster, so the browser roles can read and update game rows.
- All four CRUD policies are explicit and scoped to the public shared game.
- The table is granted only the CRUD operations used by the browser.

3. Live Updates
- The table is added to the Supabase realtime publication when it is not already present.
- The frontend can subscribe to roster changes so worker and admin boards stay aligned.

4. Important Notes
- Administrators are never written into this table; only worker records are stored.
- Existing local worker data remains a fallback if the remote table is unavailable.
*/

CREATE TABLE IF NOT EXISTS public.game_players (
  id text PRIMARY KEY,
  name text NOT NULL,
  avatar integer NOT NULL CHECK (avatar BETWEEN 1 AND 6),
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 40),
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.game_players ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Shared game players are readable" ON public.game_players;
CREATE POLICY "Shared game players are readable"
ON public.game_players FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Shared game players can be added" ON public.game_players;
CREATE POLICY "Shared game players can be added"
ON public.game_players FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Shared game players can be updated" ON public.game_players;
CREATE POLICY "Shared game players can be updated"
ON public.game_players FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Shared game players can be removed" ON public.game_players;
CREATE POLICY "Shared game players can be removed"
ON public.game_players FOR DELETE
TO anon, authenticated
USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_players TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'game_players'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.game_players;
  END IF;
END
$$;
