'use server'

import { revalidatePath } from 'next/cache'

import { getCurrentUser, isAdmin } from '@/lib/auth'
import { isSupabaseConfigured } from '@/lib/supabase/config'
import { createClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/types'
import {
  canAssignOfficial,
  type DutyAssignmentInsert,
  type SchedulePatch,
} from '@/lib/schedule-admin'
import { DUTY_AUDIT_ACTION, loadScheduleContext, SCHEDULE_AUDIT_ACTION } from './data'
import { withDemoHint } from '@/lib/demo-mode'
import { knockoutSlotKey, MATCH_DAY_PLANS, planKnockoutTimes, planRoundTimes, type PlanKey } from '@/lib/match-day-plan'
import { formatSlotTime } from '@/lib/results-view'
import { loadMatchDayPlanState } from './plan-data'
import { PRACTICE_RESET_WORD, practiceResetAllowed } from '@/lib/practice-reset'

/**
 * Write actions behind the schedule builder and the duty roster.
 *
 * Every action re-checks `isAdmin()` server-side — the `/admin` layout only
 * stops people *navigating* here; a Server Action is a public POST endpoint
 * and must defend itself, with RLS as the final backstop.
 *
 * The duty save additionally re-validates the "nobody officiates a match
 * they play in" invariant against freshly loaded rows, because the client
 * could be a stale tab (or not our UI at all).
 *
 * ATOMICITY: supabase-js has no client-side transactions, so the roster save
 * is a scoped delete followed by one multi-row insert. The insert is atomic;
 * the worst case is an empty roster for the affected matches, which the
 * "Derive from schedule" button rebuilds in one click.
 */

export interface ScheduleActionResult {
  ok: boolean
  message: string
  /** True when nothing was written because Supabase isn't configured. */
  demo?: boolean
  count?: number
}

const DEMO_RESULT: ScheduleActionResult = {
  ok: false,
  demo: true,
  message: withDemoHint('Demo mode — no database is connected, so that was previewed but not saved. 🎄'),
}

async function writeAudit(
  action: string,
  entityId: string,
  metadata: Record<string, Json>,
): Promise<void> {
  try {
    const supabase = await createClient()
    const actor = await getCurrentUser()
    await supabase.from('audit_log').insert({
      actor_id: actor?.id ?? null,
      action,
      entity_type: 'match',
      entity_id: entityId,
      metadata,
    })
  } catch {
    // Audit logging must never block the operational change it describes.
  }
}

function revalidateSchedule() {
  revalidatePath('/admin/schedule')
  revalidatePath('/admin/duty-roster')
  revalidatePath('/schedule')
  revalidatePath('/tv')
  revalidatePath('/live')
  revalidatePath('/players')
}

// ---------------------------------------------------------------------------
// Publish the schedule
// ---------------------------------------------------------------------------

export interface PublishScheduleInput {
  patches: SchedulePatch[]
  /** The admin accepted publishing with unresolved hard conflicts. */
  overrideConflicts?: boolean
  /** The admin accepted moving matches that already have a result. */
  confirmMoveResults?: boolean
  /** Conflict headlines recorded alongside an override, for the audit trail. */
  conflictSummary?: string[]
}

/** Writes court + time slot onto every match whose placement changed. */
export async function publishScheduleAction(
  input: PublishScheduleInput,
): Promise<ScheduleActionResult> {
  if (input.patches.length === 0) {
    return { ok: false, message: 'Nothing has moved, so there is nothing to publish.' }
  }
  if (!isSupabaseConfigured()) return DEMO_RESULT
  if (!(await isAdmin())) {
    return { ok: false, message: 'Only admins can publish the schedule.' }
  }

  const context = await loadScheduleContext()
  if (!context) {
    return { ok: false, message: 'Could not read the current schedule — try again in a moment.' }
  }

  const byId = new Map(context.matches.map((match) => [match.id, match]))
  const unknown = input.patches.filter((patch) => !byId.has(patch.id))
  if (unknown.length > 0) {
    return { ok: false, message: 'That schedule is out of date — reload the page and try again.' }
  }

  const movedWithResults = input.patches.filter((patch) => byId.get(patch.id)?.hasResult)
  if (movedWithResults.length > 0 && !input.confirmMoveResults) {
    return {
      ok: false,
      message: `${movedWithResults.length} match(es) already have a result — confirm the move before publishing.`,
    }
  }

  const supabase = await createClient()
  const results = await Promise.all(
    input.patches.map((patch) =>
      supabase
        .from('matches')
        .update({ court_id: patch.court_id, time_slot_id: patch.time_slot_id })
        .eq('id', patch.id),
    ),
  )
  const failed = results.find((result) => result.error)
  if (failed?.error) {
    return { ok: false, message: `Could not publish the schedule: ${failed.error.message}` }
  }

  await writeAudit(SCHEDULE_AUDIT_ACTION, input.patches[0].id, {
    matches_moved: input.patches.length,
    moved_with_results: movedWithResults.map((patch) => patch.id),
    override_conflicts: Boolean(input.overrideConflicts),
    conflicts: input.conflictSummary ?? [],
  })

  revalidateSchedule()
  return {
    ok: true,
    count: input.patches.length,
    message: `Ho ho ho — ${input.patches.length} match${input.patches.length === 1 ? '' : 'es'} now have a court and a time. 🎄`,
  }
}

// ---------------------------------------------------------------------------
// Save the duty roster
// ---------------------------------------------------------------------------

export interface SaveDutyRosterInput {
  /** Every match the save covers — their existing rows are replaced. */
  matchIds: string[]
  rows: DutyAssignmentInsert[]
}

/**
 * Replaces the duty roster for the given matches.
 *
 * The persisted shape is exactly what `getSchedule()` in
 * `src/lib/public-data.ts` reads: `source_match_id` set for derived seats
 * (which it surfaces as `source: 'derived'`) and null for admin-assigned
 * ones (`source: 'manual'`), so the player dashboard, `/schedule` and `/tv`
 * pick this up with no extra mapping.
 */
export async function saveDutyRosterAction(
  input: SaveDutyRosterInput,
): Promise<ScheduleActionResult> {
  if (input.matchIds.length === 0) {
    return { ok: false, message: 'There are no scheduled matches to roster yet.' }
  }
  if (!isSupabaseConfigured()) return DEMO_RESULT
  if (!(await isAdmin())) {
    return { ok: false, message: 'Only admins can publish the duty roster.' }
  }

  const context = await loadScheduleContext()
  if (!context) {
    return { ok: false, message: 'Could not read the current schedule — try again in a moment.' }
  }

  // Re-run the invariant server-side: a stale tab must never be able to
  // roster someone onto a match they are playing in, or onto two courts at
  // once. `duties` carries the whole proposed roster so the second seat is
  // caught against the first.
  const proposed = input.rows.map((r) => ({ matchId: r.match_id, playerId: r.player_id }))
  for (const row of input.rows) {
    const verdict = canAssignOfficial({
      matchId: row.match_id,
      playerId: row.player_id,
      matches: context.matches,
      placements: context.savedPlacements,
      courts: context.courts,
      slots: context.slots,
      teams: context.teams,
      duties: proposed,
    })
    if (!verdict.allowed) {
      return { ok: false, message: `Blocked: ${verdict.reason}` }
    }
  }

  const supabase = await createClient()
  const { error: deleteError } = await supabase
    .from('duty_assignments')
    .delete()
    .in('match_id', input.matchIds)
  if (deleteError) {
    return { ok: false, message: `Could not clear the old roster: ${deleteError.message}` }
  }

  if (input.rows.length > 0) {
    const { error: insertError } = await supabase.from('duty_assignments').insert(input.rows)
    if (insertError) {
      return { ok: false, message: `Could not save the roster: ${insertError.message}` }
    }
  }

  await writeAudit(DUTY_AUDIT_ACTION, input.matchIds[0], {
    matches: input.matchIds.length,
    duties: input.rows.length,
  })

  revalidateSchedule()
  return {
    ok: true,
    count: input.rows.length,
    message: `${input.rows.length} duty seats are locked in — umpires, scoresheets and lines. 🏸`,
  }
}

// ---------------------------------------------------------------------------
// Match day plan
// ---------------------------------------------------------------------------

/**
 * Puts the round robin on Plan A's or Plan B's clock.
 *
 * Only slot times change: the round-robin rounds, and the knockout slots
 * (found by name), which start later on Plan B. Matches keep their slot,
 * court, officials and results, so this is safe to run mid-tournament and to
 * undo.
 */
export async function switchMatchDayPlanAction(plan: PlanKey): Promise<ScheduleActionResult> {
  if (!isSupabaseConfigured()) return DEMO_RESULT
  if (!(await isAdmin())) {
    return { ok: false, message: 'Only admins can switch the match day plan.' }
  }

  const state = await loadMatchDayPlanState()
  if (!state || state.isDemo) {
    return { ok: false, message: 'Could not read the round-robin times. Try again in a moment.' }
  }
  const label = MATCH_DAY_PLANS[plan].label
  const times = planRoundTimes(plan, state.rounds[0].startsAt, state.rounds.length)
  const knockoutTimes = planKnockoutTimes(plan, state.rounds[0].startsAt)
  const knockout = state.otherSlots.flatMap((slot) => {
    const time = knockoutTimes.get(knockoutSlotKey(slot.label) ?? 'semi')
    return knockoutSlotKey(slot.label) && time ? [{ slot, time }] : []
  })
  const sameInstant = (a: string, b: string) => new Date(a).getTime() === new Date(b).getTime()
  const knockoutAligned = knockout.every(({ slot, time }) => sameInstant(slot.startsAt, time.startsAt) && sameInstant(slot.endsAt, time.endsAt))
  if (state.active === plan && knockoutAligned) {
    return { ok: true, message: `The schedule is already on ${label}.` }
  }
  const moving = new Set(knockout.map(({ slot }) => slot.id))
  const lastEnd = new Date(times[times.length - 1].endsAt).getTime()
  const firstStart = new Date(times[0].startsAt).getTime()
  const overlapping = state.otherSlots.filter((slot) => {
    if (moving.has(slot.id)) return false
    const start = new Date(slot.startsAt).getTime()
    return start >= firstStart && start < lastEnd
  })
  if (overlapping.length > 0) {
    return {
      ok: false,
      message: `${label} runs until ${formatSlotTime(times[times.length - 1].endsAt)}, but ${overlapping.length === 1 ? 'a later time slot starts' : `${overlapping.length} later time slots start`} before then. Move ${overlapping.length === 1 ? 'it' : 'them'} in Settings first.`,
    }
  }

  try {
    const supabase = await createClient()
    const { error } = await supabase.rpc('retime_time_slots', {
      p_slots: [
        ...state.rounds.map((slot, index) => ({
          id: slot.id,
          starts_at: times[index].startsAt,
          ends_at: times[index].endsAt,
        })),
        ...knockout.map(({ slot, time }) => ({ id: slot.id, starts_at: time.startsAt, ends_at: time.endsAt })),
      ] as unknown as Json,
    })
    if (error) {
      return {
        ok: false,
        message: `Could not switch to ${label}. Nothing was changed. (${error.message})`,
      }
    }

    await writeAudit('schedule.plan_switched', state.rounds[0].id, {
      plan,
      previous: state.active,
      rounds: state.rounds.length,
      knockout_slots: knockout.length,
      first_start: times[0].startsAt,
      last_end: times[times.length - 1].endsAt,
    })

    revalidateSchedule()
    revalidatePath('/court-sheets')
    return {
      ok: true,
      message: `Now on ${label}: first game ${formatSlotTime(times[0].startsAt)}, last round ends ${formatSlotTime(times[times.length - 1].endsAt)}${knockoutTimes.get('semi') && knockout.length > 0 ? `, semi-finals ${formatSlotTime(knockoutTimes.get('semi')!.startsAt)}` : ''}.`,
    }
  } catch (error) {
    return {
      ok: false,
      message: `Could not switch to ${label}. Nothing was changed. (${(error as Error).message})`,
    }
  }
}

// ---------------------------------------------------------------------------
// Practice reset
// ---------------------------------------------------------------------------

const PLACING_AWARDS = ['champion', 'runner_up', 'third_place', 'fourth_place'] as const

/**
 * Wipes a rehearsal so the organisers can run the day again.
 *
 * Clears every round-robin result, deletes the knockout matches and the
 * placings that came from them, and puts the round robin on the chosen plan.
 * The round-robin line-up, courts, times and officials are kept. A match that
 * was moved by hand stays where it was moved to.
 *
 * Refused from midnight on tournament day: on the day itself a wiped result
 * cannot be got back. The typed word is checked here as well as in the page.
 *
 * Not one transaction. The steps run in an order where stopping part-way
 * leaves a state that pressing the button again completes.
 */
export async function resetForPracticeAction(plan: PlanKey, typedWord: string): Promise<ScheduleActionResult> {
  if (!isSupabaseConfigured()) return DEMO_RESULT
  if (!(await isAdmin())) {
    return { ok: false, message: 'Only admins can reset the practice data.' }
  }
  if (typedWord.trim() !== PRACTICE_RESET_WORD) {
    return { ok: false, message: `Type ${PRACTICE_RESET_WORD} to confirm. Nothing was changed.` }
  }
  const state = await loadMatchDayPlanState()
  if (!state || state.isDemo) {
    return { ok: false, message: 'Could not read the round-robin times. Nothing was changed.' }
  }
  if (!practiceResetAllowed(state.rounds[0].startsAt)) {
    return {
      ok: false,
      message: 'The practice reset is switched off from tournament day onwards, so real results cannot be wiped. Nothing was changed.',
    }
  }

  const failed = (step: string, detail: string): ScheduleActionResult => ({
    ok: false,
    message: `The reset stopped while ${step}. Press it again to finish. (${detail})`,
  })

  try {
    const supabase = await createClient()

    const awards = await supabase.from('awards').delete({ count: 'exact' }).in('award_type', [...PLACING_AWARDS])
    if (awards.error) return failed('clearing the placings', awards.error.message)

    // Knockout matches take their scoresheets and score events with them.
    const knockout = await supabase.from('matches').delete({ count: 'exact' }).neq('stage', 'elims')
    if (knockout.error) return failed('removing the knockout matches', knockout.error.message)

    const played = await supabase.from('matches').select('id').eq('stage', 'elims').neq('status', 'scheduled')
    if (played.error) return failed('reading the results', played.error.message)
    const playedIds = (played.data ?? []).map((row) => row.id)

    if (playedIds.length > 0) {
      const sheets = await supabase.from('scoresheets').delete().in('match_id', playedIds)
      if (sheets.error) return failed('clearing scoresheets', sheets.error.message)
      const events = await supabase.from('score_events').delete().in('match_id', playedIds)
      if (events.error) return failed('clearing live scores', events.error.message)

      const cleared = await supabase
        .from('matches')
        .update({
          status: 'scheduled',
          score_a: 0,
          score_b: 0,
          winner_team_id: null,
          forfeited_by_team_id: null,
          forfeit_reason: null,
          started_at: null,
          completed_at: null,
        })
        .in('id', playedIds)
      if (cleared.error) return failed('clearing the results', cleared.error.message)
    }

    await writeAudit('practice.reset', state.rounds[0].id, {
      plan,
      results_cleared: playedIds.length,
      knockout_matches_removed: knockout.count ?? 0,
      placings_removed: awards.count ?? 0,
    })

    const switched = await switchMatchDayPlanAction(plan)

    revalidateSchedule()
    for (const path of ['/court-sheets', '/admin/matches', '/admin/draw', '/admin/awards', '/standings', '/bracket', '/awards', '/results']) {
      revalidatePath(path)
    }

    const label = MATCH_DAY_PLANS[plan].label
    if (!switched.ok) {
      return { ok: false, message: `Results were cleared, but the switch to ${label} did not work. ${switched.message}` }
    }
    return {
      ok: true,
      message: `Reset done. ${playedIds.length} result${playedIds.length === 1 ? '' : 's'} cleared, ${knockout.count ?? 0} knockout match${(knockout.count ?? 0) === 1 ? '' : 'es'} and ${awards.count ?? 0} placing${(awards.count ?? 0) === 1 ? '' : 's'} removed. The schedule is on ${label}.`,
    }
  } catch (error) {
    return failed('running', (error as Error).message)
  }
}
