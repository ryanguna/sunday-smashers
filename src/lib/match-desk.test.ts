import { describe, expect, it } from 'vitest'

import type { AdminMatchRow } from './match-admin'
import { currentRoundIndex, deskRounds, missingSlips, parseScore, quickResult } from './match-desk'
import type { ScheduleSlot } from './schedule-admin'

const slots: ScheduleSlot[] = [
  { id: 's1', index: 0, label: 'Round robin 1', startsAt: '2026-12-13T00:50:00Z' },
  { id: 's2', index: 1, label: 'Round robin 2', startsAt: '2026-12-13T01:00:00Z' },
  { id: 's3', index: 2, label: 'Round robin 3' },
]

function row(id: string, slotId: string | null, court: string, over: Partial<AdminMatchRow> = {}): AdminMatchRow {
  return {
    id,
    divisionId: 'd',
    divisionName: "Men's Doubles",
    stage: 'elims',
    round: 1,
    bracketKey: null,
    courtId: court,
    courtName: court,
    slotId,
    slotIndex: slots.findIndex((s) => s.id === slotId),
    slotLabel: null,
    teamA: { id: `${id}-a`, name: 'Pair A', players: [] },
    teamB: { id: `${id}-b`, name: 'Pair B', players: [] },
    scoreA: 0,
    scoreB: 0,
    status: 'scheduled',
    winnerTeamId: null,
    forfeitedByTeamId: null,
    forfeitReason: null,
    pointsToWin: 21,
    deuce: false,
    cap: null,
    scoresheetStatus: null,
    ...over,
  }
}

const done = { status: 'completed', scoreA: 21, scoreB: 9 } as const

describe('deskRounds', () => {
  it('groups by slot in day order, courts sorted, with the clock time when known', () => {
    const rounds = deskRounds([row('m3', 's2', 'Court 1'), row('m2', 's1', 'Court 10'), row('m1', 's1', 'Court 2')], slots)
    expect(rounds.map((r) => r.number)).toEqual([1, 2])
    expect(rounds[0].rows.map((r) => r.courtName)).toEqual(['Court 2', 'Court 10'])
    expect(rounds[0].time).toBe('11:50 am')
  })

  it('falls back to the label, and leaves out unplaced matches and empty slots', () => {
    const rounds = deskRounds([row('m1', 's3', 'Court 1'), row('m2', null, 'Court 1')], slots)
    expect(rounds).toHaveLength(1)
    expect(rounds[0].time).toBe('Round robin 3')
  })

  it('does not wait on a cancelled match', () => {
    const [round] = deskRounds([row('m1', 's1', 'Court 1', { status: 'cancelled' }), row('m2', 's1', 'Court 2', done)], slots)
    expect(round.outstanding).toBe(0)
    expect(round.entered).toBe(1)
  })
})

describe('currentRoundIndex', () => {
  it('is the earliest round still waiting on a slip', () => {
    const rounds = deskRounds([row('m1', 's1', 'Court 1', done), row('m2', 's2', 'Court 1'), row('m3', 's3', 'Court 1')], slots)
    expect(currentRoundIndex(rounds)).toBe(1)
  })

  it('stays on the last round once everything is in', () => {
    const rounds = deskRounds([row('m1', 's1', 'Court 1', done), row('m2', 's2', 'Court 1', done)], slots)
    expect(currentRoundIndex(rounds)).toBe(1)
  })
})

describe('missingSlips', () => {
  it('reports a blank match only once a later round has results', () => {
    const before = deskRounds([row('m1', 's1', 'Court 1', done), row('m2', 's1', 'Court 2'), row('m3', 's2', 'Court 1')], slots)
    expect(missingSlips(before)).toEqual([])

    const after = deskRounds([row('m1', 's1', 'Court 1', done), row('m2', 's1', 'Court 2'), row('m3', 's2', 'Court 1', done)], slots)
    expect(missingSlips(after)).toEqual([{ roundNumber: 1, roundTitle: 'Round 1', time: '11:50 am', slotId: 's1', courtName: 'Court 2' }])
  })
})

describe('parseScore', () => {
  it('accepts whole numbers only', () => {
    expect(parseScore(' 21 ')).toBe(21)
    expect(parseScore('')).toBeNull()
    expect(parseScore('2.5')).toBeNull()
    expect(parseScore('-3')).toBeNull()
  })
})

describe('quickResult', () => {
  const match = row('m1', 's1', 'Court 1')

  it('gives the win to the higher score', () => {
    const result = quickResult(match, '9', '21')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.patch).toMatchObject({ status: 'completed', score_a: 9, score_b: 21, winner_team_id: 'm1-b' })
    expect(result.summary).toContain('Pair B win 9–21')
  })

  it('refuses a missing score, a draw, a short game and an impossible one', () => {
    expect(quickResult(match, '21', '').ok).toBe(false)
    expect(quickResult(match, '21', '21').ok).toBe(false)
    const short = quickResult(match, '20', '18')
    expect(short.ok).toBe(false)
    if (!short.ok) {
      expect(short.short).toBe(true)
      expect(short.errors.join(' ')).toContain('press Hard stop')
    }
    const over = quickResult(match, '22', '20')
    expect(over.ok).toBe(false)
    if (!over.ok) expect(over.short).toBe(false)
  })

  it('saves a short score as a hard stop, but never a draw or an impossible score', () => {
    const stopped = quickResult(match, '17', '14', { hardStop: true })
    expect(stopped.ok).toBe(true)
    if (!stopped.ok) return
    expect(stopped.patch).toMatchObject({ status: 'completed', score_a: 17, score_b: 14, winner_team_id: 'm1-a' })
    expect(stopped.summary).toContain('(hard stop)')
    expect(quickResult(match, '15', '15', { hardStop: true }).ok).toBe(false)
    expect(quickResult(match, '22', '20', { hardStop: true }).ok).toBe(false)
  })

  it('refuses a match whose pairs are not decided yet', () => {
    const tbd = row('m9', 's1', 'Court 1', { teamA: { id: null, name: 'Winner of M1', players: [] } })
    expect(quickResult(tbd, '21', '9').ok).toBe(false)
  })
})

describe('knockout round names', () => {
  it('numbers round robin rounds and names knockout rounds', () => {
    const named: ScheduleSlot[] = [
      { id: 's1', index: 1, label: 'Round robin 1', startsAt: '2026-12-13T00:50:00Z' },
      { id: 's2', index: 2, label: 'Semi-finals', startsAt: '2026-12-13T04:45:00Z' },
      { id: 's3', index: 3, label: '4:00pm', startsAt: '2026-12-13T05:00:00Z' },
    ]
    const rounds = deskRounds(
      [row('m1', 's1', 'Court 1'), row('m2', 's2', 'Court 1', { stage: 'semi' }), row('m3', 's3', 'Court 1', { stage: 'third_place' })],
      named,
    )
    expect(rounds.map((r) => [r.title, r.short])).toEqual([
      ['Round 1', 'R1'],
      ['Semi-finals', 'Semis'],
      ['Battle for 3rd', '3rd'],
    ])
  })
})
