import { describe, expect, it } from 'vitest'
import { computeStandings, DEFAULT_ELIMS_RULES, DEFAULT_FINALS_RULES } from '@/lib/draw'
import type { PublicDivisionStandings, PublicMatch, PublicTeam } from '@/lib/public-data'
import { buildTvBoard } from './board'

const DIVISION = 'mens'

function team(id: string): PublicTeam {
  return { id, division: DIVISION, name: `Pair ${id.toUpperCase()}`, seed: null, players: [] }
}

const TEAMS = ['a', 'b', 'c', 'd', 'e'].map(team)
const byId = Object.fromEntries(TEAMS.map((t) => [t.id, t]))

let counter = 0
function match(a: string, b: string, slot: number, court: string, result?: [number, number], extra: Partial<PublicMatch> = {}): PublicMatch {
  counter += 1
  const decided = Boolean(result)
  return {
    id: `m${counter}`,
    division: DIVISION,
    stage: 'elims',
    court,
    slotIndex: slot,
    slotLabel: `Round robin ${slot + 1}`,
    slotStartsAt: new Date(Date.UTC(2026, 11, 13, 1, 5 + slot * 10)).toISOString(),
    teamA: byId[a],
    teamB: byId[b],
    sourceA: null,
    sourceB: null,
    status: decided ? 'completed' : 'scheduled',
    resultDisputed: false,
    scoreA: result?.[0] ?? 0,
    scoreB: result?.[1] ?? 0,
    pointsToWin: 21,
    deuce: false,
    cap: null,
    forfeitedBy: null,
    winnerTeamId: result ? (result[0] > result[1] ? a : b) : null,
    duties: [{ role: 'umpire_scorer', playerId: 'u', playerName: 'Uma Umpire', source: 'derived' }],
    ...extra,
  }
}

function standingsFor(matches: PublicMatch[]): PublicDivisionStandings[] {
  const rows = computeStandings(
    TEAMS.map((t) => t.id),
    matches
      .filter((m) => m.status !== 'scheduled' && m.status !== 'in_progress')
      .map((m) => ({ teamA: m.teamA!.id, teamB: m.teamB!.id, pointsA: m.scoreA, pointsB: m.scoreB, winner: m.winnerTeamId })),
    { pointsToWin: 21, deuce: false },
  )
  return [
    {
      division: {
        slug: DIVISION,
        name: "Men's Doubles",
        gender: 'men',
        elimsRules: DEFAULT_ELIMS_RULES,
        finalsRules: DEFAULT_FINALS_RULES,
        qualifyingPlaces: 4,
      },
      rows: rows.map((row) => ({ ...row, team: byId[row.teamId] })),
      disputedResults: 0,
    },
  ]
}

function board(matches: PublicMatch[]) {
  return buildTvBoard({ matches, standings: standingsFor(matches), brackets: [] })
}

describe('buildTvBoard', () => {
  it('before any result: nothing played, first matches on court, no records', () => {
    const result = board([match('a', 'b', 0, 'Court 1'), match('c', 'd', 1, 'Court 1'), match('a', 'c', 0, 'Court 2')])
    expect(result.phase).toBe('before')
    expect(result.progress).toEqual({ played: 0, total: 3 })
    expect(result.roundLabel).toBe('Round robin 1')
    expect(result.roundTime).toBe('12:05 pm')
    expect(result.records).toEqual([])
    expect(result.results).toEqual([])
    expect(result.knockout).toEqual([])
    expect(result.courts.map((c) => c.court)).toEqual(['Court 1', 'Court 2'])
    expect(result.courts[0].current).toMatchObject({ teamA: 'Pair A', teamB: 'Pair B', umpire: 'Uma Umpire' })
    expect(result.courts[0].next).toMatchObject({ teamA: 'Pair C', teamB: 'Pair D', time: '12:15 pm' })
    expect(result.courts[1].next).toBeNull()
  })

  it('moves each court on to its first match without a result', () => {
    const result = board([
      match('a', 'b', 0, 'Court 1', [21, 10]),
      match('c', 'd', 1, 'Court 1'),
      match('a', 'e', 2, 'Court 1'),
    ])
    expect(result.phase).toBe('round_robin')
    expect(result.roundLabel).toBe('Round robin 2')
    expect(result.courts[0].current).toMatchObject({ teamA: 'Pair C', teamB: 'Pair D' })
    expect(result.courts[0].next).toMatchObject({ teamA: 'Pair A', teamB: 'Pair E' })
    expect(result.courts[0].remaining).toBe(2)
  })

  it('treats a match opened in the scoring console as the one on court', () => {
    const result = board([
      match('a', 'b', 0, 'Court 1'),
      match('c', 'd', 1, 'Court 1', undefined, { status: 'in_progress' }),
      match('a', 'e', 2, 'Court 1'),
    ])
    expect(result.courts[0].current).toMatchObject({ teamA: 'Pair C', inPlay: true })
    expect(result.courts[0].next).toMatchObject({ teamA: 'Pair A', teamB: 'Pair E' })
  })

  it('lists the newest results first, from the winner’s side', () => {
    const result = board([
      match('a', 'b', 0, 'Court 1', [21, 10]),
      match('c', 'd', 1, 'Court 1', [15, 21]),
      match('a', 'e', 2, 'Court 1'),
    ])
    expect(result.results.map((r) => `${r.winner} ${r.winnerScore}-${r.loserScore} ${r.loser}`)).toEqual([
      'Pair D 21-15 Pair C',
      'Pair A 21-10 Pair B',
    ])
  })

  it('gives each pair its form and current streak', () => {
    const result = board([
      match('a', 'b', 0, 'Court 1', [21, 10]),
      match('a', 'c', 1, 'Court 1', [21, 12]),
      match('a', 'd', 2, 'Court 1', [21, 14]),
      match('b', 'c', 3, 'Court 1', [21, 19]),
      match('a', 'e', 4, 'Court 1'),
    ])
    const rows = result.standings[0].rows
    const a = rows.find((r) => r.teamId === 'a')!
    const b = rows.find((r) => r.teamId === 'b')!
    expect(a).toMatchObject({ rank: 1, form: ['W', 'W', 'W'], streak: 3, qualifying: true })
    expect(b).toMatchObject({ form: ['L', 'W'], streak: 1 })
    expect(rows.find((r) => r.rank === 5)?.qualifying).toBe(false)
  })

  it('awards records only from matches played to a finish', () => {
    const result = board([
      match('a', 'b', 0, 'Court 1', [21, 3]),
      match('a', 'c', 1, 'Court 1', [21, 12]),
      match('a', 'd', 2, 'Court 1', [21, 14]),
      match('b', 'c', 3, 'Court 1', [21, 20]),
      match('d', 'e', 4, 'Court 1', [21, 0], { status: 'walkover' }),
    ])
    const record = (key: string) => result.records.find((r) => r.key === key)
    expect(record('streak')).toMatchObject({ holder: 'Pair A', detail: '3 wins in a row' })
    expect(record('biggest_win')).toMatchObject({ holder: 'Pair A', detail: '21–3 against Pair B' })
    expect(record('closest')).toMatchObject({ holder: 'Pair B beat Pair C', detail: '21–20' })
    expect(record('unbeaten')?.holder).toContain('Pair A')
    expect(record('top_scorers')).toMatchObject({ holder: 'Pair A' })
  })

  it('projects the semi-finals from the table while the round robin runs', () => {
    const result = board([
      match('a', 'b', 0, 'Court 1', [21, 3]),
      match('c', 'd', 1, 'Court 1', [21, 12]),
      match('a', 'e', 2, 'Court 1'),
    ])
    const [projection] = result.knockout
    const rank = (n: number) => result.standings[0].rows.find((r) => r.rank === n)!.name
    expect(projection.confirmed).toBe(false)
    expect(projection.matches).toEqual([
      { label: 'Semi-final 1', teamA: rank(1), teamB: rank(4), scoreA: null, scoreB: null, winner: null },
      { label: 'Semi-final 2', teamA: rank(2), teamB: rank(3), scoreA: null, scoreB: null, winner: null },
    ])
    expect(projection.firstOut).toBe(rank(5))
  })

  it('says the round robin is complete once every match has a result', () => {
    const result = board([match('a', 'b', 0, 'Court 1', [21, 3]), match('c', 'd', 1, 'Court 1', [21, 12])])
    expect(result.phase).toBe('knockout')
    expect(result.roundLabel).toBe('Round robin complete')
    expect(result.courts[0].current).toBeNull()
    expect(result.progress).toEqual({ played: 2, total: 2 })
  })
})
