import { describe, expect, it } from 'vitest'

import { pairNameByPlayer, summariseOfficials } from './court-sheets'
import type { PublicMatch } from './public-data'

type Duty = PublicMatch['duties'][number]

const duty = (role: Duty['role'], playerId: string, playerName: string): Duty => ({
  role,
  playerId,
  playerName,
  source: 'derived',
})

const pairs = new Map([
  ['p1', 'Tushant / Faiyaz'],
  ['p2', 'Tushant / Faiyaz'],
  ['p3', 'Kash / Akhil'],
  ['p4', 'Kash / Akhil'],
])

describe('court sheet officials', () => {
  it('names the pair when one pair umpires and keeps the scoresheet', () => {
    const summary = summariseOfficials(
      { duties: [duty('umpire_scorer', 'p1', 'Smasher'), duty('scoresheet', 'p2', 'Faiyaz Tousif')] },
      pairs,
    )
    expect(summary.umpireAndScoresheet).toBe('Tushant / Faiyaz')
    expect(summary.umpire).toBe('Smasher')
    expect(summary.scoresheet).toBe('Faiyaz Tousif')
  })

  it('names the pair on the lines when both judges share one', () => {
    const summary = summariseOfficials(
      { duties: [duty('line_judge', 'p3', 'Akki'), duty('line_judge', 'p4', 'Kash')] },
      pairs,
    )
    expect(summary.lines).toBe('Kash / Akhil')
  })

  it('falls back to each person when officials come from different pairs', () => {
    const summary = summariseOfficials(
      {
        duties: [
          duty('umpire_scorer', 'p1', 'Smasher'),
          duty('scoresheet', 'p3', 'Akki'),
          duty('line_judge', 'p2', 'Faiyaz Tousif'),
          duty('line_judge', 'p4', 'Kash'),
        ],
      },
      pairs,
    )
    expect(summary.umpireAndScoresheet).toBeNull()
    expect(summary.umpire).toBe('Tushant / Faiyaz')
    expect(summary.scoresheet).toBe('Kash / Akhil')
    expect(summary.lines).toBe('Faiyaz Tousif, Kash')
  })

  it('uses the person when they are not in any pair on the schedule', () => {
    const summary = summariseOfficials({ duties: [duty('umpire_scorer', 'helper', 'Rich')] }, pairs)
    expect(summary.umpire).toBe('Rich')
    expect(summary.umpireAndScoresheet).toBeNull()
  })

  it('leaves everything blank for a match with nobody assigned', () => {
    expect(summariseOfficials({ duties: [] }, pairs)).toEqual({
      umpire: '',
      scoresheet: '',
      lines: '',
      umpireAndScoresheet: null,
    })
  })

  it('reads each player\'s pair from the schedule', () => {
    const team = (name: string, ids: string[]) => ({
      id: name,
      division: 'mens_doubles',
      name,
      seed: null,
      players: ids.map((id) => ({ id, name: id })),
    })
    const matches = [
      { teamA: team('A / B', ['a', 'b']), teamB: null },
      { teamA: team('C / D', ['c', 'd']), teamB: team('A / B', ['a', 'b']) },
    ] as unknown as PublicMatch[]
    expect(Object.fromEntries(pairNameByPlayer(matches))).toEqual({
      a: 'A / B',
      b: 'A / B',
      c: 'C / D',
      d: 'C / D',
    })
  })
})
