import 'server-only'

import { detectPlan, planRoundTimes, type PlanKey } from '@/lib/match-day-plan'
import { isSupabaseConfigured } from '@/lib/supabase/config'
import { createClient } from '@/lib/supabase/server'

export interface RoundSlot {
  id: string
  label?: string | null
  startsAt: string
  endsAt: string
}

export interface MatchDayPlanState {
  /** The slots that hold round-robin matches, in running order. */
  rounds: RoundSlot[]
  /** Slots that hold no round-robin match, such as knockout slots. */
  otherSlots: RoundSlot[]
  /** The plan the rounds are on now, or `null` if the times fit neither. */
  active: PlanKey | null
  /** Round-robin matches that already have a result. */
  resultsRecorded: number
  /** Sample times shown because no database is connected. */
  isDemo: boolean
}

/** What the card shows with no database: the published plan, read-only. */
const DEMO_STATE: MatchDayPlanState = {
  rounds: planRoundTimes('A', '2026-12-13T01:00:00.000Z', 19).map((round, index) => ({
    id: `demo-round-${index + 1}`,
    ...round,
  })),
  otherSlots: [],
  active: 'A',
  resultsRecorded: 0,
  isDemo: true,
}

/**
 * Reads the round-robin slots straight from the database.
 *
 * `null` when the read fails or before any round-robin match has a time: in
 * each case there is nothing to switch. Demo mode gets sample times.
 */
export async function loadMatchDayPlanState(): Promise<MatchDayPlanState | null> {
  if (!isSupabaseConfigured()) return DEMO_STATE
  try {
    const supabase = await createClient()
    const [slotResult, matchResult] = await Promise.all([
      supabase.from('time_slots').select('id, label, starts_at, ends_at').order('starts_at'),
      supabase.from('matches').select('time_slot_id, status').eq('stage', 'elims').not('time_slot_id', 'is', null),
    ])
    if (slotResult.error || matchResult.error) return null

    const used = new Set((matchResult.data ?? []).map((row) => row.time_slot_id))
    const all: RoundSlot[] = (slotResult.data ?? []).map((row) => ({
      id: row.id,
      label: row.label,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
    }))
    const rounds = all.filter((slot) => used.has(slot.id))
    if (rounds.length === 0) return null

    return {
      rounds,
      otherSlots: all.filter((slot) => !used.has(slot.id)),
      active: detectPlan(rounds.map((slot) => slot.startsAt)),
      resultsRecorded: (matchResult.data ?? []).filter((row) => row.status !== 'scheduled').length,
      isDemo: false,
    }
  } catch {
    return null
  }
}
