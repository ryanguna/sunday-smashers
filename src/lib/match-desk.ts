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
        rows: inRound,
        outstanding: inRound.filter((row) => !isSettled(row)).length,
        entered: inRound.filter((row) => isDecidedStatus(row.status)).length,
      }
    })
}

/** The round the desk should be on: the earliest one still waiting on a slip. */
export function currentRoundIndex(rounds: readonly DeskRound[]): number {
  const open = rounds.findIndex((round) => round.outstanding > 0)
  return open === -1 ? Math.max(rounds.length - 1, 0) : open
}

export interface MissingSlip {
  roundNumber: number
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
        time: round.time,
        slotId: round.slotId,
        courtName: row.courtName ?? 'No court',
      })),
  )
}

export type QuickResult =
  | { ok: true; patch: MatchResultPatch; summary: string }
  | { ok: false; errors: string[] }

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
 * with the higher score. Anything else (a forfeit, a game stopped early) is
 * sent to the full window instead.
 */
export function quickResult(row: AdminMatchRow, scoreAText: string, scoreBText: string): QuickResult {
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
    stoppedEarly: false,
  }
  const validation = validateResult(row, draft)
  if (!validation.ok) {
    return {
      ok: false,
      errors: validation.errors.map((error) =>
        error.replace('tick "stopped early" if the game ended on time', 'use More if the game was stopped early'),
      ),
    }
  }
  // A clamped score means the number typed is not the number that would be saved.
  const patch = resolveResult(row, draft)
  if (patch.score_a !== scoreA || patch.score_b !== scoreB) {
    return { ok: false, errors: ['That score is outside what this match can produce. Check the slip.'] }
  }
  return { ok: true, patch, summary: summariseResult(row, patch) }
}
