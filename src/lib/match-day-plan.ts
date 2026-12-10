/**
 * Match day plans: the same round robin on two different clocks.
 *
 * The committee decides on the day, from the weather, whether to run the
 * shorter rounds (Plan A) or start earlier and give each round more time
 * (Plan B). Nothing else differs: the line-up, the courts, the duty roster
 * and the scoring are identical. So a plan is only a first serve and a round
 * length, and switching is only re-timing the round-robin slots in order.
 */

import { SYDNEY_TIME_ZONE } from './tournament'

export type PlanKey = 'A' | 'B'

export interface MatchDayPlan {
  key: PlanKey
  label: string
  /** Wall-clock first serve at the hall, 24-hour "HH:MM". */
  firstStart: string
  /** Minutes from one round's start to the next. */
  roundMinutes: number
  /** Wall-clock start of the semi-finals, 24-hour "HH:MM". */
  knockoutStart: string
  blurb: string
}

export const MATCH_DAY_PLANS: Record<PlanKey, MatchDayPlan> = {
  A: {
    key: 'A',
    label: 'Plan A',
    firstStart: '11:50',
    roundMinutes: 10,
    knockoutStart: '15:15',
    blurb: 'The published timetable. Ten-minute rounds.',
  },
  B: {
    key: 'B',
    label: 'Plan B',
    firstStart: '11:30',
    roundMinutes: 13,
    knockoutStart: '15:45',
    blurb: 'Starts 20 minutes earlier and gives every round 13 minutes.',
  },
}

export const PLAN_KEYS: readonly PlanKey[] = ['A', 'B']

export function parsePlanKey(value: string | null | undefined): PlanKey | null {
  const upper = value?.toUpperCase()
  return upper === 'A' || upper === 'B' ? upper : null
}

export interface RoundTime {
  startsAt: string
  endsAt: string
}

/** Minutes the hall's clock is ahead of UTC at that instant. */
function zoneOffsetMinutes(instant: number): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SYDNEY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant))
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'))
  return Math.round((asUtc - Math.floor(instant / 60_000) * 60_000) / 60_000)
}

/** The hall's calendar date at that instant, "YYYY-MM-DD". */
export function hallDate(iso: string): string | null {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return null
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SYDNEY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed)
}

/** The instant a wall-clock time on a hall date happens. */
function hallInstant(date: string, time: string): number {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const naive = Date.UTC(year, month - 1, day, hour, minute)
  // Two passes, so a date on the far side of a daylight-saving change still
  // lands on the right offset.
  const first = naive - zoneOffsetMinutes(naive) * 60_000
  return naive - zoneOffsetMinutes(first) * 60_000
}

/**
 * Start and end of every round under a plan.
 *
 * `day` is any instant on the tournament day; only its hall date is used.
 * Rounds run back to back, so each ends exactly as the next begins.
 */
export function planRoundTimes(plan: PlanKey, day: string, rounds: number): RoundTime[] {
  const date = hallDate(day)
  if (!date || rounds <= 0) return []
  const { firstStart, roundMinutes } = MATCH_DAY_PLANS[plan]
  const first = hallInstant(date, firstStart)
  return Array.from({ length: rounds }, (_, index) => {
    const start = first + index * roundMinutes * 60_000
    return {
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(start + roundMinutes * 60_000).toISOString(),
    }
  })
}

/**
 * Which plan the round-robin slots are on right now, or `null` when they
 * match neither (someone has edited times by hand).
 *
 * `starts` must be in running order.
 */
export function detectPlan(starts: readonly string[]): PlanKey | null {
  if (starts.length === 0) return null
  for (const key of PLAN_KEYS) {
    const expected = planRoundTimes(key, starts[0], starts.length)
    const matches =
      expected.length === starts.length &&
      expected.every((round, i) => new Date(round.startsAt).getTime() === new Date(starts[i]).getTime())
    if (matches) return key
  }
  return null
}

/**
 * The start time each round-robin match would have under a plan, keyed by
 * match id. Lets the paperwork for either plan be printed whichever plan the
 * live schedule is on.
 *
 * Rounds are read from the matches' current start times, in order; anything
 * without a time, or outside the round robin, is left out.
 */
export function planStartByMatch(
  plan: PlanKey,
  matches: readonly { id: string; stage: string; slotStartsAt: string | null }[],
): Map<string, string> {
  const roundRobin = matches.filter((m) => m.stage === 'elims' && m.slotStartsAt)
  const starts = [...new Set(roundRobin.map((m) => new Date(m.slotStartsAt as string).getTime()))].sort(
    (a, b) => a - b,
  )
  if (starts.length === 0) return new Map()
  const times = planRoundTimes(plan, new Date(starts[0]).toISOString(), starts.length)
  const roundOf = new Map(starts.map((start, index) => [start, index]))
  return new Map(
    roundRobin.map((m) => [
      m.id,
      times[roundOf.get(new Date(m.slotStartsAt as string).getTime()) as number].startsAt,
    ]),
  )
}

// ---------------------------------------------------------------------------
// Knockout program
// ---------------------------------------------------------------------------

export type KnockoutSlotKey = 'semi' | 'third_w' | 'third_m' | 'final_w' | 'final_m'

/**
 * The committee's knockout running order, in minutes after the semi-finals
 * start. The same on both plans: only the start moves. Semi-finals play on
 * four courts at once. Everything after is one match at a time on one court,
 * Women's before Men's.
 */
export const KNOCKOUT_PROGRAM: readonly { key: KnockoutSlotKey; label: string; offset: number; minutes: number }[] = [
  { key: 'semi', label: 'Semi-finals', offset: 0, minutes: 15 },
  { key: 'third_w', label: "Women's Battle for 3rd", offset: 15, minutes: 15 },
  { key: 'third_m', label: "Men's Battle for 3rd", offset: 30, minutes: 15 },
  { key: 'final_w', label: "Women's Championship", offset: 45, minutes: 30 },
  { key: 'final_m', label: "Men's Championship", offset: 75, minutes: 30 },
]

/**
 * Which part of the knockout program a time slot is, read from its name.
 * `null` for a round-robin slot or anything else.
 */
export function knockoutSlotKey(label: string | null | undefined): KnockoutSlotKey | null {
  if (!label) return null
  const womens = /women|ladies/i.test(label)
  const named = womens || /men/i.test(label)
  if (/semi/i.test(label)) return 'semi'
  if (/3rd|third/i.test(label)) return named ? (womens ? 'third_w' : 'third_m') : null
  if (/championship|final/i.test(label)) return named ? (womens ? 'final_w' : 'final_m') : null
  return null
}

/** Start and end of each knockout slot under a plan, keyed by slot. */
export function planKnockoutTimes(plan: PlanKey, day: string): Map<KnockoutSlotKey, RoundTime> {
  const date = hallDate(day)
  if (!date) return new Map()
  const first = hallInstant(date, MATCH_DAY_PLANS[plan].knockoutStart)
  return new Map(
    KNOCKOUT_PROGRAM.map((part) => [
      part.key,
      {
        startsAt: new Date(first + part.offset * 60_000).toISOString(),
        endsAt: new Date(first + (part.offset + part.minutes) * 60_000).toISOString(),
      },
    ]),
  )
}
