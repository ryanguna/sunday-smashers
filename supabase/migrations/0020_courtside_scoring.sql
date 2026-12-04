-- Let a duty official take back the winning point, and pin function search paths.
--
-- 1. Undo after the winning point.
--    The courtside console offers "Undo last point" at every score, including
--    straight after the rally that decided the match. By then the match row is
--    `completed`, and `matches_update_admin_or_duty` only let a duty official
--    touch a match that was `scheduled` or `in_progress`. So the umpire who
--    mis-tapped the last point got "not on the duty roster" and could not fix
--    it. The save path (`saveScore`) now re-opens the match to `in_progress`
--    before rewriting the rally log; this policy lets it do that, but only
--    while the result has not been submitted on the scoresheet. Once the sheet
--    is `submitted` or `verified`, only an organiser can change the result.
--
--    The lock check is a SECURITY DEFINER helper so the answer does not depend
--    on which scoresheet rows the official's own RLS happens to let them see.
--
-- 2. Four functions flagged by the Supabase linter (0011) had no fixed
--    search_path. They are pinned to `public, pg_temp`, which matches every
--    other function in this schema.
--
-- Re-runnable: `create or replace`, `drop policy if exists`, `alter function`.

create or replace function public.match_result_is_locked(p_match_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.scoresheets s
    where s.match_id = p_match_id
      and not public.scoresheet_is_open(s.status)
  );
$$;

comment on function public.match_result_is_locked is
  'True once the match''s scoresheet has been submitted or verified; the result can then only be changed by an organiser.';

revoke execute on function public.match_result_is_locked(uuid) from anon;

drop policy if exists "matches_update_admin_or_duty" on public.matches;
create policy "matches_update_admin_or_duty" on public.matches
  for update
  using (
    public.is_admin()
    or (
      public.is_match_duty_official(id)
      and (
        status in ('scheduled', 'in_progress')
        or (
          status in ('completed', 'forfeited', 'walkover', 'retired')
          and not public.match_result_is_locked(id)
        )
      )
    )
  )
  with check (
    public.is_admin()
    or (
      public.is_match_duty_official(id)
      and status in ('in_progress', 'completed', 'forfeited', 'walkover', 'retired')
    )
  );

alter function public.set_updated_at() set search_path = public, pg_temp;
alter function public.enforce_match_teams_in_division() set search_path = public, pg_temp;
alter function public.sync_photo_moderation() set search_path = public, pg_temp;
alter function public.guard_profile_email() set search_path = public, pg_temp;
