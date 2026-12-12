import { describe, expect, it } from 'vitest'
import { computeStandings } from '@/lib/draw'
import type { MatchRow } from '@/types'
import { toPlayed } from './data'

function row(patch: Partial<MatchRow>): MatchRow {
  return {
    team_a_id: 'a',
    team_b_id: 'b',
    score_a: 0,
    score_b: 0,
    status: 'completed',
    winner_team_id: null,
    forfeited_by_team_id: null,
    ...patch,
  } as MatchRow
}

describe('admin standings and the hard stop', () => {
  it('counts a game that the hard stop ended short of 21', () => {
    const played = toPlayed(row({ score_a: 17, score_b: 14, winner_team_id: 'a' }))
    expect(played?.winner).toBe('a')
    const table = computeStandings(['a', 'b'], [played!])
    expect(table.find((r) => r.teamId === 'a')).toMatchObject({ played: 1, wins: 1 })
    expect(table.find((r) => r.teamId === 'b')).toMatchObject({ played: 1, losses: 1 })
  })

  it('counts a retirement and still skips an unplayed match', () => {
    expect(toPlayed(row({ status: 'retired', score_a: 9, score_b: 4, winner_team_id: 'b' }))?.winner).toBe('b')
    expect(toPlayed(row({ status: 'scheduled' }))).toBeNull()
  })
})
