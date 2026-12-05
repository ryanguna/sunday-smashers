import { describe, expect, it } from 'vitest'
import type { PublicMatch, PublicTeam } from './public-data'
import {
  buildCrosstable,
  buildScheduleGrid,
  currentSlotKey,
  formatSlotTime,
  groupMatchesBySlot,
  pairItinerary,
  pairsInSchedule,
  slotZoneLabel,
} from './results-view'

function team(id: string): PublicTeam {
  return { id, division: 'mens_doubles', name: `Pair ${id}`, seed: null, players: [] }
}

function match(overrides: Partial<PublicMatch>): PublicMatch {
  return {
    id: 'm',
    division: 'mens_doubles',
    stage: 'elims',
    court: 'Court 1',
    slotIndex: 0,
    slotLabel: 'Round robin 1',
    slotStartsAt: '2026-12-13T01:05:00Z',
    teamA: team('a'),
    teamB: team('b'),
    sourceA: null,
    sourceB: null,
    status: 'scheduled',
    resultDisputed: false,
    scoreA: 0,
    scoreB: 0,
    pointsToWin: 21,
    deuce: false,
    cap: null,
    forfeitedBy: null,
    winnerTeamId: null,
    duties: [],
    ...overrides,
  }
}

describe('formatSlotTime', () => {
  it('gives the Sydney clock time whatever zone the server runs in', () => {
    expect(formatSlotTime('2026-12-13T01:05:00Z')).toBe('12:05 pm')
    expect(formatSlotTime('2026-12-12T22:00:00Z')).toBe('9:00 am')
    expect(formatSlotTime('2026-12-12T13:30:00Z')).toBe('12:30 am')
  })

  it('returns null for a missing or unreadable time', () => {
    expect(formatSlotTime(null)).toBeNull()
    expect(formatSlotTime('not a date')).toBeNull()
  })
})

describe('slotZoneLabel', () => {
  it('names daylight time in December', () => {
    expect(slotZoneLabel('2026-12-13T01:05:00Z')).toBe('AEDT')
  })
})

describe('groupMatchesBySlot', () => {
  it('orders slots through the day and courts within a slot', () => {
    const groups = groupMatchesBySlot([
      match({ id: 'late-c2', slotIndex: 3, slotLabel: 'Round robin 4', court: 'Court 2', slotStartsAt: '2026-12-13T01:35:00Z' }),
      match({ id: 'early-c10', slotIndex: 0, court: 'Court 10' }),
      match({ id: 'early-c2', slotIndex: 0, court: 'Court 2' }),
      match({ id: 'late-c1', slotIndex: 3, slotLabel: 'Round robin 4', court: 'Court 1', slotStartsAt: '2026-12-13T01:35:00Z' }),
    ])
    expect(groups.map((g) => g.label)).toEqual(['Round robin 1', 'Round robin 4'])
    expect(groups[0].time).toBe('12:05 pm')
    expect(groups[0].matches.map((m) => m.id)).toEqual(['early-c2', 'early-c10'])
    expect(groups[1].matches.map((m) => m.id)).toEqual(['late-c1', 'late-c2'])
  })

  it('puts matches with no slot last', () => {
    const groups = groupMatchesBySlot([
      match({ id: 'tbc', slotIndex: null, slotLabel: null, slotStartsAt: null }),
      match({ id: 'timed', slotIndex: 5 }),
    ])
    expect(groups.map((g) => g.key)).toEqual(['slot-5', 'unscheduled'])
    expect(groups[1].time).toBeNull()
  })
})

describe('buildCrosstable', () => {
  const teams = [team('a'), team('b'), team('c')]

  it('shows each result from the row pair’s side', () => {
    const cells = buildCrosstable(teams, [
      match({ status: 'completed', scoreA: 21, scoreB: 15, winnerTeamId: 'a' }),
    ])
    expect(cells[0][1]).toEqual({ pointsFor: 21, pointsAgainst: 15, outcome: 'win' })
    expect(cells[1][0]).toEqual({ pointsFor: 15, pointsAgainst: 21, outcome: 'loss' })
    expect(cells[0][0]).toBeNull()
    expect(cells[0][2]).toBeNull()
  })

  it('leaves out matches that are not decided, and knockout matches', () => {
    const cells = buildCrosstable(teams, [
      match({ status: 'in_progress', scoreA: 10, scoreB: 3 }),
      match({ stage: 'semi', status: 'completed', scoreA: 21, scoreB: 3, winnerTeamId: 'a' }),
    ])
    expect(cells.flat().every((cell) => cell === null)).toBe(true)
  })

  it('marks a disputed result as under review on both sides', () => {
    const cells = buildCrosstable(teams, [
      match({ status: 'completed', scoreA: 21, scoreB: 19, winnerTeamId: 'a', resultDisputed: true }),
    ])
    expect(cells[0][1]?.outcome).toBe('review')
    expect(cells[1][0]?.outcome).toBe('review')
  })
})

describe('buildScheduleGrid', () => {
  it('lays matches out by slot and court, leaving gaps empty', () => {
    const grid = buildScheduleGrid([
      match({ id: 'r1c2', slotIndex: 0, court: 'Court 2' }),
      match({ id: 'r1c1', slotIndex: 0, court: 'Court 1', status: 'completed' }),
      match({ id: 'r2c2', slotIndex: 1, court: 'Court 2', slotLabel: 'Round robin 2', slotStartsAt: '2026-12-13T01:15:00Z' }),
    ])
    expect(grid.courts).toEqual(['Court 1', 'Court 2'])
    expect(grid.rows.map((r) => r.cells.map((c) => c.map((m) => m.id)))).toEqual([
      [['r1c1'], ['r1c2']],
      [[], ['r2c2']],
    ])
    expect(grid.rows.map((r) => r.time)).toEqual(['12:05 pm', '12:15 pm'])
    expect(grid.rows.map((r) => r.finished)).toEqual([false, false])
  })
})

describe('currentSlotKey', () => {
  it('is null before the first result, so nothing is hidden', () => {
    expect(currentSlotKey(groupMatchesBySlot([match({ slotIndex: 0 }), match({ slotIndex: 1 })]))).toBeNull()
  })

  it('is the first slot with a match still to finish', () => {
    const groups = groupMatchesBySlot([
      match({ id: 'a', slotIndex: 0, status: 'completed' }),
      match({ id: 'b', slotIndex: 1, status: 'completed' }),
      match({ id: 'c', slotIndex: 1 }),
      match({ id: 'd', slotIndex: 2 }),
    ])
    expect(currentSlotKey(groups)).toBe('slot-1')
  })

  it('is null once everything is finished', () => {
    expect(currentSlotKey(groupMatchesBySlot([match({ status: 'completed' })]))).toBeNull()
  })
})

describe('pairItinerary', () => {
  const a: PublicTeam = { ...team('a'), players: [{ id: 'p1', name: 'Ana' }, { id: 'p2', name: 'Ben' }] }
  const b = team('b')
  const c = team('c')
  const matches = [
    match({ id: 'duty', slotIndex: 2, teamA: b, teamB: c, duties: [
      { role: 'umpire_scorer', playerId: 'p1', playerName: 'Ana', source: 'derived' },
      { role: 'line_judge', playerId: 'zz', playerName: 'Zed', source: 'derived' },
      { role: 'scoresheet', playerId: 'p2', playerName: 'Ben', source: 'derived' },
    ] }),
    match({ id: 'play-won', slotIndex: 1, teamA: c, teamB: a, status: 'completed', scoreA: 10, scoreB: 21, winnerTeamId: 'a' }),
    match({ id: 'play-next', slotIndex: 3, teamA: a, teamB: b }),
    match({ id: 'other', slotIndex: 0, teamA: b, teamB: c }),
  ]

  it('lists what the pair plays and officiates, in time order', () => {
    const items = pairItinerary(matches, 'a')
    expect(items.map((i) => [i.match.id, i.kind])).toEqual([
      ['play-won', 'play'],
      ['duty', 'officiate'],
      ['play-next', 'play'],
    ])
    expect(items[0]).toMatchObject({ opponent: 'Pair c', won: true })
    expect(items[1].duties).toEqual(['Ana: Umpire', 'Ben: Scoresheet'])
    expect(items[2]).toMatchObject({ opponent: 'Pair b', won: null })
  })

  it('is empty for a pair that is not in the schedule', () => {
    expect(pairItinerary(matches, 'nobody')).toEqual([])
  })
})

describe('pairsInSchedule', () => {
  it('lists each pair once', () => {
    const pairs = pairsInSchedule([match({}), match({ teamA: team('b'), teamB: team('c') })])
    expect(pairs.map((p) => p.id)).toEqual(['a', 'b', 'c'])
  })
})
