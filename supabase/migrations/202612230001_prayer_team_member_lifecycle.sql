ALTER TABLE public.prayer_team_members
  ADD COLUMN IF NOT EXISTS removed_at timestamptz,
  ADD COLUMN IF NOT EXISTS removed_by uuid;

CREATE INDEX IF NOT EXISTS prayer_team_members_active_not_removed_idx
  ON public.prayer_team_members (is_active, created_at DESC)
  WHERE removed_at IS NULL;

COMMENT ON COLUMN public.prayer_team_members.removed_at IS
  'When the member was removed from the Prayer Team; the row is retained for historical records.';

COMMENT ON COLUMN public.prayer_team_members.removed_by IS
  'Auth user ID of the administrator who removed the Prayer Team membership.';
