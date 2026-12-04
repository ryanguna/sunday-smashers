/**
 * Pure view helpers for the public results pages (schedule, standings,
 * bracket, live). Kept free of React and Supabase so `./results-view.test.ts`
 * can cover them directly.
 */
import { isMatchDecided, type PublicMatch, type PublicTeam } from './public-data'
import { SYDNEY_TIME_ZONE } from './tournament'

/**
 * A slot's start as a clock time, "12:05 pm", in Sydney time.
 *
 * Built from numeric parts rather than `toLocaleTimeString`, because these
 * pages render on the server and hydrate in the browser: the two runtimes
 * disagree about the space before "pm" (plain vs narrow no-break), which is a
 * hydration mismatch on every row.
 */
export function formatSlotTime(iso: string | null | undefined): string | null {
  if (!iso) return null
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone: SYDNEY_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(parsed)
  const hour24 = Number(parts.find((p) => p.type === 'hour')?.value)
  const minute = parts.find((p) => p.type === 'minute')?.value
  if (!Number.isFinite(hour24) || !minute) return null
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return `${hour12}:${minute} ${hour24 < 12 ? 'am' : 'pm'}`
}

/** The short zone name in force at that instant, e.g. "AEDT". Server-side only. */
export function slotZoneLabel(iso: string | null | undefined): string | null {
  if (!iso) return null
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return null
  const part = new Intl.DateTimeFormat('en-AU', {
    timeZone: SYDNEY_TIME_ZONE,
    timeZoneName: 'short',
  })
    .formatToParts(parsed)
    .find((p) => p.type === 'timeZoneName')
  return part?.value ?? null
}

export interface SlotGroup {
  /** Stable key for React and heading ids. */
  key: string
  /** Clock time of the slot, or null when the match has no slot yet. */
  time: string | null
  /** The organiser's label for the slot, e.g. "Round robin 1". */
  label: string | null
  matches: PublicMatch[]
}

/** Groups matches by time slot in day order, each slot's matches sorted by court. */
export function groupMatchesBySlot(matches: readonly PublicMatch[]): SlotGroup[] {
  const bySlot = new Map<string, { order: number; group: SlotGroup }>()
  for (const match of matches) {
    const unscheduled = match.slotIndex == null && !match.slotStartsAt
    const key = unscheduled ? 'unscheduled' : `slot-${match.slotIndex ?? match.slotStartsAt}`
    let entry = bySlot.get(key)
    if (!entry) {
      entry = {
        order: unscheduled ? Number.POSITIVE_INFINITY : (match.slotIndex ?? 0),
        group: {
          key,
          time: formatSlotTime(match.slotStartsAt),
          label: match.slotLabel,
          matches: [],
        },
      }
      bySlot.set(key, entry)
    }
    entry.group.matches.push(match)
  }
  return [...bySlot.values()]
    .sort((a, b) => a.order - b.order)
    .map(({ group }) => ({
      ...group,
      matches: [...group.matches].sort((a, b) =>
        (a.court ?? '￿').localeCompare(b.court ?? '￿', undefined, { numeric: true }),
      ),
    }))
}

export type CrosstableOutcome = 'win' | 'loss' | 'review'

export interface CrosstableCell {
  /** Points scored by the row's pair. */
  pointsFor: number
  /** Points scored by the column's pair. */
  pointsAgainst: number
  outcome: CrosstableOutcome
}

/**
 * The round robin as a grid: `cells[row][column]` is the result of the row's
 * pair against the column's pair, from the row's side, or `null` when they
 * have not played yet (and on the diagonal).
 *
 * A disputed result is shown as `review` rather than a win or loss, matching
 * the standings table, which leaves it out until the scoresheet is settled.
 */
export function buildCrosstable(
  teams: readonly PublicTeam[],
  matches: readonly PublicMatch[],
): (CrosstableCell | null)[][] {
  const index = new Map(teams.map((team, i) => [team.id, i]))
  const cells: (CrosstableCell | null)[][] = teams.map(() => teams.map(() => null))

  for (const match of matches) {
    if (match.stage !== 'elims' || !isMatchDecided(match.status)) continue
    if (!match.teamA || !match.teamB) continue
    const a = index.get(match.teamA.id)
    const b = index.get(match.teamB.id)
    if (a == null || b == null) continue

    const aWon = match.winnerTeamId
      ? match.winnerTeamId === match.teamA.id
      : match.scoreA > match.scoreB
    cells[a][b] = {
      pointsFor: match.scoreA,
      pointsAgainst: match.scoreB,
      outcome: match.resultDisputed ? 'review' : aWon ? 'win' : 'loss',
    }
    cells[b][a] = {
      pointsFor: match.scoreB,
      pointsAgainst: match.scoreA,
      outcome: match.resultDisputed ? 'review' : aWon ? 'loss' : 'win',
    }
  }
  return cells
}
