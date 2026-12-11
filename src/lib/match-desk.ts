/**
 * The front desk's view of the day: one round at a time.
 *
 * Result slips arrive in rounds, one per court, so the desk works a round
 * until every court is in and then moves on. Everything here is pure, so the
 * rules about which round is "current" and which slips are missing are tested
 * without a browser.
 */

import {
  isDecidedStatus,
  resolveResult,
  suggestWinner,
  summariseResult,
  validateResult,
  type AdminMatchRow,
  type MatchResultPatch,
  type ResultDraft,
} from './match-admin'
import { formatSlotTime } from './results-view'
import type { ScheduleSlot } from './schedule-admin'

export interface DeskRound {
  slotId: string
  /** 1-based position in the day. */
  number: number
  /** Clock time when known, otherwise the organiser's label. */
  time: string
  label: string
  /** What the desk calls it: "Round 7", or the slot's own name for the knockout. */
  title: string
  /** A few letters for the round strip: "R7", "Semis", "3rd", "Final". */
  short: string
  /** This round's matches in court order. */
  rows: AdminMatchRow[]
  /** Matches that still need a result. A cancelled match needs none. */
  outstanding: number
  /** Matches with a result in. */
  entered: number
}

/** A match the desk is done with: it has a result, or it was called off. */
export function isSettled(row: Pick<AdminMatchRow, 'status'>): boolean {
  return isDecidedStatus(row.status) || row.status === 'cancelled'
}

/** Every time slot that has at least one match, in day order. */
export function deskRounds(rows: readonly AdminMatchRow[], slots: readonly ScheduleSlot[]): DeskRound[] {
  const bySlot = new Map<string, AdminMatchRow[]>()
  for (const row of rows) {
    if (!row.slotId) continue
    const list = bySlot.get(row.slotId)
    if (list) list.push(row)
    else bySlot.set(row.slotId, [row])
  }
  return [...slots]
    .sort((a, b) => a.index - b.index)
    .filter((slot) => bySlot.has(slot.id))
    .map((slot, i) => {
      const inRound = [...(bySlot.get(slot.id) ?? [])].sort((a, b) =>
        (a.courtName ?? '￿').localeCompare(b.courtName ?? '￿', undefined, { numeric: true }),
      )
      return {
        slotId: slot.id,
        number: i + 1,
        time: formatSlotTime(slot.startsAt) ?? slot.label,
        label: slot.label,
        ...roundNames(inRound, slot.label, i + 1),
        rows: inRound,
        outstanding: inRound.filter((row) => !isSettled(row)).length,
        entered: inRound.filter((row) => isDecidedStatus(row.status)).length,
      }
    })
}

const KNOCKOUT_SHORT: Record<string, string> = { semi: 'Semis', third_place: '3rd', final: 'Final' }

/**
 * A round robin round is known by its number. A knockout round is known by
 * what it decides, so "Round 20" would send the desk hunting for the semis.
 */
function roundNames(rows: readonly AdminMatchRow[], slotLabel: string, number: number): { title: string; short: string } {
  const knockout = rows.find((row) => row.stage !== 'elims')
  if (!knockout) return { title: `Round ${number}`, short: `R${number}` }
  // A slot labelled with only its clock time is no name at all.
  const named = /[a-z]{3}/i.test(slotLabel) && !/^round robin/i.test(slotLabel) ? slotLabel.trim() : null
  const short = KNOCKOUT_SHORT[knockout.stage] ?? 'KO'
  return { title: named ?? (short === '3rd' ? 'Battle for 3rd' : short === 'Semis' ? 'Semi-finals' : short), short }
}

/** The round the desk should be on: the earliest one still waiting on a slip. */
export function currentRoundIndex(rounds: readonly DeskRound[]): number {
  const open = rounds.findIndex((round) => round.outstanding > 0)
  return open === -1 ? Math.max(rounds.length - 1, 0) : open
}

export interface MissingSlip {
  roundNumber: number
  roundTitle: string
  time: string
  slotId: string
  courtName: string
}

/**
 * Slips that look lost: a match with no result in a round that a later round
 * has already overtaken. The round in progress is never reported, because its
 * slips are simply still on their way.
 */
export function missingSlips(rounds: readonly DeskRound[]): MissingSlip[] {
  let lastStarted = -1
  rounds.forEach((round, i) => {
    if (round.entered > 0) lastStarted = i
  })
  return rounds.slice(0, Math.max(lastStarted, 0)).flatMap((round) =>
    round.rows
      .filter((row) => !isSettled(row))
      .map((row) => ({
        roundNumber: round.number,
        roundTitle: round.title,
        time: round.time,
        slotId: round.slotId,
        courtName: row.courtName ?? 'No court',
      })),
  )
}

export type QuickResult =
  | { ok: true; patch: MatchResultPatch; summary: string }
  /**
   * `short` is true when the only thing wrong is that nobody reached the
   * target. That is a real score under the hard stop rule, so the card offers
   * to save it as one.
   */
  | { ok: false; errors: string[]; short?: boolean }

/** Whole number from a score box, or null when it is empty or not a number. */
export function parseScore(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d{1,2}$/.test(trimmed)) return null
  return Number(trimmed)
}

/**
 * A played-to-the-end result typed straight into a court card.
 *
 * It goes through the same validation as the full result window, so the desk
 * view cannot save anything that window would refuse. The winner is the pair
 * with the higher score. A forfeit or a correction goes to the full window.
 *
 * `hardStop` saves a score where nobody reached the target: the committee's
 * rule stops every game at its time limit, whatever the score. It is a second,
 * deliberate press, so a mistyped 12 for 21 is still caught first.
 */
export function quickResult(
  row: AdminMatchRow,
  scoreAText: string,
  scoreBText: string,
  { hardStop = false }: { hardStop?: boolean } = {},
): QuickResult {
  const scoreA = parseScore(scoreAText)
  const scoreB = parseScore(scoreBText)
  if (scoreA === null || scoreB === null) {
    return { ok: false, errors: ['Type both scores as whole numbers.'] }
  }
  const draft: ResultDraft = {
    status: 'completed',
    scoreA,
    scoreB,
    winner: suggestWinner(scoreA, scoreB),
    offender: null,
    reason: '',
    stoppedEarly: hardStop,
  }
  const validation = validateResult(row, draft)
  if (!validation.ok) {
    const short = !hardStop && validateResult(row, { ...draft, stoppedEarly: true }).ok
    return {
      ok: false,
      short,
      errors: validation.errors.map((error) =>
        error.replace('Check the slip, or tick "stopped early" if the game ended on time.', 'Check the slip. If the hard stop ended it, press Hard stop.'),
      ),
    }
  }
  // A clamped score means the number typed is not the number that would be saved.
  const patch = resolveResult(row, draft)
  if (patch.score_a !== scoreA || patch.score_b !== scoreB) {
    return { ok: false, errors: ['That score is outside what this match can produce. Check the slip.'] }
  }
  const summary = summariseResult(row, patch)
  return { ok: true, patch, summary: hardStop ? `${summary} (hard stop)` : summary }
}
