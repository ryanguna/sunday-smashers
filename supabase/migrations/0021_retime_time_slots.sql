-- Re-time a set of time slots in one step.
--
-- The committee picks between two match day plans on the morning: the same
-- rounds, on a different clock. Switching means moving every round-robin slot
-- to a new start and end. Doing that as separate updates from the app has two
-- problems:
--
--   1. `time_slots` is unique on (tournament_id, starts_at), and that index
--      is checked row by row. Plan A's twelfth round and Plan B's eleventh
--      both start at 1:40 pm, so moving slots one at a time trips over a
--      slot that has not moved yet.
--   2. A failure half way would leave the day on two clocks at once.
--
-- So this parks the slots a century out of the way, then lands them on their
-- new times, inside the one transaction a function call already is.
--
-- Security invoker: the caller's own row-level rights on `time_slots` still
-- apply, and the admin check below gives a clear message rather than a silent
-- zero-row update.

create or replace function public.retime_time_slots(p_slots jsonb)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  moved integer;
begin
  if not public.is_admin() then
    raise exception 'Only admins may re-time the schedule'
      using errcode = 'insufficient_privilege';
  end if;

  update public.time_slots t
     set starts_at = t.starts_at + interval '100 years',
         ends_at = t.ends_at + interval '100 years'
    from jsonb_to_recordset(p_slots) as x(id uuid, starts_at timestamptz, ends_at timestamptz)
   where t.id = x.id;

  update public.time_slots t
     set starts_at = x.starts_at,
         ends_at = x.ends_at
    from jsonb_to_recordset(p_slots) as x(id uuid, starts_at timestamptz, ends_at timestamptz)
   where t.id = x.id;

  get diagnostics moved = row_count;
  return moved;
end;
$$;

revoke all on function public.retime_time_slots(jsonb) from public, anon;
grant execute on function public.retime_time_slots(jsonb) to authenticated;

comment on function public.retime_time_slots(jsonb) is
  'Moves the given time slots to new start and end times atomically. Admins only.';
