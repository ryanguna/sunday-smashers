/**
 * The tournament board shown on the hall TV (`/tv`).
 *
 * Results reach the system from paper: the umpire fills in a slip and the
 * reception desk enters it. So the board is built only from recorded results
 * and the schedule, never from point-by-point scoring. Everything here is pure
 * and takes its data as arguments, so `./board.test.ts` covers it directly.
 */
import {
  isMatchDecided,
  type PublicBracket,
  type PublicDivisionStandings,
  type PublicMatch,
  type PublicTeam,
} from '@/lib/public-data'
import { detectPlan, planKnockoutTimes } from '@/lib/match-day-plan'
import { formatSlotTime } from '@/lib/results-view'

export interface BoardCourtMatch {
  id: string
  time: string | null
  round: string | null
  divisionLabel: string
  /** Set for knockout matches only, e.g. "Women's Doubles · Semi-final 1". */
  stageLabel: string | null
  teamA: string
  teamB: string
  umpire: string | null
  /** True when the match has been opened in the scoring console. */
  inPlay: boolean
}

export interface BoardCourt {
  court: string
  current: BoardCourtMatch | null
  next: BoardCourtMatch | null
  /** Matches on this court with no result yet, including `current`. */
  remaining: number
}

export interface BoardResult {
  id: string
  court: string | null
  divisionLabel: string
  winner: string
  loser: string
  winnerScore: number
  loserScore: number
  /** "Forfeit", "Walkover" or "Retired" when the match did not run its course. */
  note: string | null
}

export type FormResult = 'W' | 'L'

export interface BoardStandingRow {
  teamId: string
  rank: number
  name: string
  played: number
  wins: number
  losses: number
  pointDiff: number
  /** Most recent results, oldest first, at most five. */
  form: FormResult[]
  /** Current run of wins. Zero after a loss. */
  streak: number
  qualifying: boolean
}

export interface BoardStandings {
  division: string
  divisionLabel: string
  qualifyingPlaces: number
  rows: BoardStandingRow[]
}

export interface BoardRecord {
  key: 'unbeaten' | 'streak' | 'biggest_win' | 'closest' | 'top_scorers' | 'best_defence'
  title: string
  holder: string
  detail: string
}

export interface BoardKnockoutMatch {
  key: 'M1' | 'M2' | 'THIRD' | 'FINAL'
  label: string
  /** Where and when it is played, once it is on the schedule. */
  court: string | null
  time: string | null
  /** True when the match has been opened in the scoring console. */
  inPlay: boolean
  teamA: string
  teamB: string
  scoreA: number | null
  scoreB: number | null
  winner: 'A' | 'B' | null
}

export interface BoardKnockout {
  division: string
  divisionLabel: string
  /** False while the round robin is still running: the pairings are a projection. */
  confirmed: boolean
  matches: BoardKnockoutMatch[]
  champion: string | null
  /** Final placings, each known as soon as its match has a result. */
  placings: BoardPlacings
  /** The pair just outside the qualifying places, while it is still a projection. */
  firstOut: string | null
}

export interface BoardPlacings {
  champion: string | null
  runnerUp: string | null
  third: string | null
  fourth: string | null
}

const NO_PLACINGS: BoardPlacings = { champion: null, runnerUp: null, third: null, fourth: null }

export type BoardPhase = 'before' | 'round_robin' | 'knockout' | 'finished'

export interface TvBoard {
  phase: BoardPhase
  /** What is being played now, e.g. "Round robin 7". */
  roundLabel: string
  roundTime: string | null
  progress: { played: number; total: number }
  courts: BoardCourt[]
  /**
   * What to say in the court panel when no court has a match to show: while
   * the brackets are being published, and once the day is over. Null while
   * any court still has a match.
   */
  courtsNote: { title: string; detail: string } | null
  results: BoardResult[]
  standings: BoardStandings[]
  records: BoardRecord[]
  knockout: BoardKnockout[]
}

export interface BuildBoardInput {
  matches: readonly PublicMatch[]
  standings: readonly PublicDivisionStandings[]
  brackets: readonly PublicBracket[]
  /** How many recent results to keep. */
  resultLimit?: number
}

const NOTE: Partial<Record<PublicMatch['status'], string>> = {
  forfeited: 'Forfeit',
  walkover: 'Walkover',
  retired: 'Retired',
}

function bySlot(a: PublicMatch, b: PublicMatch): number {
  const slot = (a.slotIndex ?? Number.MAX_SAFE_INTEGER) - (b.slotIndex ?? Number.MAX_SAFE_INTEGER)
  if (slot !== 0) return slot
  return (a.court ?? '').localeCompare(b.court ?? '', undefined, { numeric: true })
}

function name(team: PublicTeam | null, source: string | null): string {
  return team?.name ?? source ?? 'TBC'
}

function winnerSide(match: PublicMatch): 'A' | 'B' | null {
  if (!isMatchDecided(match.status)) return null
  if (match.winnerTeamId && match.teamA && match.winnerTeamId === match.teamA.id) return 'A'
  if (match.winnerTeamId && match.teamB && match.winnerTeamId === match.teamB.id) return 'B'
  if (match.scoreA === match.scoreB) return null
  return match.scoreA > match.scoreB ? 'A' : 'B'
}

const KNOCKOUT_LABEL: Record<NonNullable<PublicMatch['bracketKey']>, string> = {
  M1: 'Semi-final 1',
  M2: 'Semi-final 2',
  THIRD: 'Battle for 3rd',
  FINAL: 'Championship',
}

const STAGE_NAME: Partial<Record<PublicMatch['stage'], string>> = {
  semi: 'Semi-finals',
  third_place: 'Battle for 3rd',
  final: 'Championship',
}

/** "Women's Doubles · Semi-final 1" for a knockout match, null in the round robin. */
function knockoutStageLabel(match: PublicMatch, divisionLabels: Record<string, string>): string | null {
  if (match.stage === 'elims') return null
  const part = match.bracketKey ? KNOCKOUT_LABEL[match.bracketKey] : (STAGE_NAME[match.stage] ?? 'Knockout')
  return [divisionLabels[match.division], part].filter(Boolean).join(' · ')
}

function toCourtMatch(match: PublicMatch, divisionLabels: Record<string, string>): BoardCourtMatch {
  const umpire = match.duties.find((d) => d.role === 'umpire_scorer' && d.playerName)
  return {
    id: match.id,
    time: formatSlotTime(match.slotStartsAt),
    round: match.slotLabel,
    divisionLabel: divisionLabels[match.division] ?? '',
    stageLabel: knockoutStageLabel(match, divisionLabels),
    teamA: name(match.teamA, match.sourceA),
    teamB: name(match.teamB, match.sourceB),
    umpire: umpire?.playerName ?? null,
    inPlay: match.status === 'in_progress',
  }
}

function buildCourts(matches: readonly PublicMatch[], divisionLabels: Record<string, string>): BoardCourt[] {
  const byCourt = new Map<string, PublicMatch[]>()
  for (const match of matches) {
    if (!match.court) continue
    const list = byCourt.get(match.court)
    if (list) list.push(match)
    else byCourt.set(match.court, [match])
  }
  return [...byCourt.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([court, courtMatches]) => {
      const queue = courtMatches.filter((m) => !isMatchDecided(m.status)).sort(bySlot)
      // A match opened in the scoring console is the one on court, even if an
      // earlier slip has not reached the desk yet.
      const inPlay = queue.find((m) => m.status === 'in_progress')
      const current = inPlay ?? queue[0] ?? null
      const next = current ? (queue.find((m) => m !== current && bySlot(m, current) >= 0) ?? null) : null
      return {
        court,
        current: current ? toCourtMatch(current, divisionLabels) : null,
        next: next ? toCourtMatch(next, divisionLabels) : null,
        remaining: queue.length,
      }
    })
}

function buildResults(
  decided: readonly PublicMatch[],
  divisionLabels: Record<string, string>,
  limit: number,
): BoardResult[] {
  const results: BoardResult[] = []
  for (const match of [...decided].sort(bySlot).reverse()) {
    const side = winnerSide(match)
    if (!side) continue
    const a = name(match.teamA, match.sourceA)
    const b = name(match.teamB, match.sourceB)
    results.push({
      id: match.id,
      court: match.court,
      divisionLabel: divisionLabels[match.division] ?? '',
      winner: side === 'A' ? a : b,
      loser: side === 'A' ? b : a,
      winnerScore: side === 'A' ? match.scoreA : match.scoreB,
      loserScore: side === 'A' ? match.scoreB : match.scoreA,
      note: NOTE[match.status] ?? null,
    })
    if (results.length >= limit) break
  }
  return results
}

/** Each pair's round-robin results in the order they were played. */
function formByTeam(decidedElims: readonly PublicMatch[]): Map<string, FormResult[]> {
  const form = new Map<string, FormResult[]>()
  for (const match of [...decidedElims].sort(bySlot)) {
    if (match.resultDisputed) continue
    const side = winnerSide(match)
    if (!side || !match.teamA || !match.teamB) continue
    const push = (teamId: string, result: FormResult) => {
      const list = form.get(teamId)
      if (list) list.push(result)
      else form.set(teamId, [result])
    }
    push(match.teamA.id, side === 'A' ? 'W' : 'L')
    push(match.teamB.id, side === 'B' ? 'W' : 'L')
  }
  return form
}

function currentStreak(form: readonly FormResult[]): number {
  let streak = 0
  for (let i = form.length - 1; i >= 0 && form[i] === 'W'; i--) streak++
  return streak
}

function buildStandings(
  standings: readonly PublicDivisionStandings[],
  form: Map<string, FormResult[]>,
): BoardStandings[] {
  return standings.map((division) => ({
    division: division.division.slug,
    divisionLabel: division.division.name,
    qualifyingPlaces: division.division.qualifyingPlaces,
    rows: division.rows.map((row) => {
      const results = form.get(row.teamId) ?? []
      return {
        teamId: row.teamId,
        rank: row.rank,
        name: row.team.name,
        played: row.played,
        wins: row.wins,
        losses: row.losses,
        pointDiff: row.pointDiff,
        form: results.slice(-5),
        streak: currentStreak(results),
        qualifying: row.rank <= division.division.qualifyingPlaces,
      }
    }),
  }))
}

function listNames(names: readonly string[], max = 3): string {
  if (names.length <= max) return names.join(', ')
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`
}

function buildRecords(
  decidedElims: readonly PublicMatch[],
  standings: readonly BoardStandings[],
  source: readonly PublicDivisionStandings[],
): BoardRecord[] {
  const records: BoardRecord[] = []
  const rows = standings.flatMap((division) => division.rows)

  const unbeaten = rows.filter((row) => row.played >= 2 && row.losses === 0)
  if (unbeaten.length > 0) {
    const most = Math.max(...unbeaten.map((row) => row.wins))
    records.push({
      key: 'unbeaten',
      title: 'Still unbeaten',
      holder: listNames(unbeaten.map((row) => row.name)),
      detail: unbeaten.length === 1 ? `${most} wins from ${most}` : `${unbeaten.length} pairs yet to lose`,
    })
  }

  const longest = Math.max(0, ...rows.map((row) => row.streak))
  if (longest >= 3) {
    const onStreak = rows.filter((row) => row.streak === longest)
    records.push({
      key: 'streak',
      title: 'Hottest streak',
      holder: listNames(onStreak.map((row) => row.name)),
      detail: `${longest} wins in a row`,
    })
  }

  // Only matches played to a finish: a forfeit or walkover carries a made-up score.
  const played = decidedElims.filter((m) => m.status === 'completed' && !m.resultDisputed && winnerSide(m))
  const margin = (m: PublicMatch) => Math.abs(m.scoreA - m.scoreB)
  const describe = (m: PublicMatch) => {
    const side = winnerSide(m)
    const a = name(m.teamA, m.sourceA)
    const b = name(m.teamB, m.sourceB)
    const high = Math.max(m.scoreA, m.scoreB)
    const low = Math.min(m.scoreA, m.scoreB)
    return { winner: side === 'A' ? a : b, loser: side === 'A' ? b : a, score: `${high}–${low}` }
  }
  if (played.length > 0) {
    const biggest = played.reduce((best, m) => (margin(m) > margin(best) ? m : best))
    const big = describe(biggest)
    records.push({
      key: 'biggest_win',
      title: 'Biggest win',
      holder: big.winner,
      detail: `${big.score} against ${big.loser}`,
    })
    const closest = played.reduce((best, m) => (margin(m) < margin(best) ? m : best))
    if (closest !== biggest) {
      const close = describe(closest)
      records.push({
        key: 'closest',
        title: 'Closest match',
        holder: `${close.winner} beat ${close.loser}`,
        detail: close.score,
      })
    }
  }

  const scored = source.flatMap((division) => division.rows).filter((row) => row.played >= 1)
  if (scored.length > 0) {
    const top = scored.reduce((best, row) => (row.pointsFor > best.pointsFor ? row : best))
    records.push({
      key: 'top_scorers',
      title: 'Most points scored',
      holder: top.team.name,
      detail: `${top.pointsFor} points in ${top.played} ${top.played === 1 ? 'match' : 'matches'}`,
    })
    const defenders = scored.filter((row) => row.played >= 2)
    if (defenders.length > 0) {
      const perMatch = (row: (typeof scored)[number]) => row.pointsAgainst / row.played
      const best = defenders.reduce((a, row) => (perMatch(row) < perMatch(a) ? row : a))
      records.push({
        key: 'best_defence',
        title: 'Tightest defence',
        holder: best.team.name,
        detail: `${perMatch(best).toFixed(1)} points conceded per match`,
      })
    }
  }

  return records
}

function buildKnockout(
  standings: readonly BoardStandings[],
  brackets: readonly PublicBracket[],
  roundRobinDone: Record<string, boolean>,
): BoardKnockout[] {
  return standings.flatMap((division): BoardKnockout[] => {
    const bracket = brackets.find((b) => b.division.slug === division.division)
    const confirmed = roundRobinDone[division.division] === true

    if (confirmed && bracket) {
      const order = ['M1', 'M2', 'FINAL', 'THIRD'] as const
      const matches = order.flatMap((key): BoardKnockoutMatch[] => {
        const fixture = bracket.fixtures.find((f) => f.key === key)
        if (!fixture) return []
        const match = fixture.match
        const decided = match ? isMatchDecided(match.status) : false
        return [
          {
            key,
            label: fixture.label,
            court: match?.court ?? null,
            time: match ? formatSlotTime(match.slotStartsAt) : null,
            inPlay: match?.status === 'in_progress',
            teamA: fixture.teamA?.name ?? fixture.sourceA,
            teamB: fixture.teamB?.name ?? fixture.sourceB,
            scoreA: match && decided ? match.scoreA : null,
            scoreB: match && decided ? match.scoreB : null,
            winner: match ? winnerSide(match) : null,
          },
        ]
      })
      return [
        {
          division: division.division,
          divisionLabel: division.divisionLabel,
          confirmed: true,
          matches,
          champion: bracket.placings.champion?.name ?? null,
          placings: {
            champion: bracket.placings.champion?.name ?? null,
            runnerUp: bracket.placings.runnerUp?.name ?? null,
            third: bracket.placings.third?.name ?? null,
            fourth: bracket.placings.fourth?.name ?? null,
          },
          firstOut: null,
        },
      ]
    }

    // Round robin still running: project the knockout from the table as it stands.
    const played = division.rows.some((row) => row.played > 0)
    const at = (rank: number) => division.rows.find((row) => row.rank === rank)?.name
    const places = division.qualifyingPlaces
    if (!played || division.rows.length < places) return []
    const blank = { court: null, time: null, inPlay: false, scoreA: null, scoreB: null, winner: null }
    const pair = (key: BoardKnockoutMatch['key'], a: number, b: number): BoardKnockoutMatch[] => {
      const teamA = at(a)
      const teamB = at(b)
      if (!teamA || !teamB) return []
      return [{ key, label: KNOCKOUT_LABEL[key], teamA, teamB, ...blank }]
    }
    const semis = places === 4 ? [...pair('M1', 1, 4), ...pair('M2', 2, 3)] : []
    const matches: BoardKnockoutMatch[] =
      places === 2
        ? pair('FINAL', 1, 2)
        : semis.length === 2
          ? [
              ...semis,
              // The rest of the bracket, so the screen shows the whole path
              // to the title even before a semi-final is played.
              { key: 'FINAL', label: KNOCKOUT_LABEL.FINAL, teamA: 'Winner of Semi-final 1', teamB: 'Winner of Semi-final 2', ...blank },
              { key: 'THIRD', label: KNOCKOUT_LABEL.THIRD, teamA: 'Loser of Semi-final 1', teamB: 'Loser of Semi-final 2', ...blank },
            ]
          : []
    if (matches.length === 0) return []
    return [
      {
        division: division.division,
        divisionLabel: division.divisionLabel,
        confirmed: false,
        matches,
        champion: null,
        placings: NO_PLACINGS,
        firstOut: at(places + 1) ?? null,
      },
    ]
  })
}

/**
 * When the semi-finals start under the plan the round robin is on. Worked out
 * from the round-robin times, because the knockout matches do not exist until
 * the brackets are published. Null when the times match neither plan.
 */
function semiFinalTime(elims: readonly PublicMatch[]): string | null {
  const starts = [...new Set(elims.map((m) => m.slotStartsAt).filter((s): s is string => Boolean(s)))].sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime(),
  )
  const plan = detectPlan(starts)
  if (!plan) return null
  const semi = planKnockoutTimes(plan, starts[0]).get('semi')
  return semi ? formatSlotTime(semi.startsAt) : null
}

function buildCourtsNote(
  phase: BoardPhase,
  courts: readonly BoardCourt[],
  matches: readonly PublicMatch[],
  elims: readonly PublicMatch[],
): TvBoard['courtsNote'] {
  if (phase !== 'knockout' && phase !== 'finished') return null
  if (courts.some((court) => court.current)) return null
  if (phase === 'finished') {
    return { title: 'All matches are finished', detail: 'Thank you for playing. Please stay for the awarding.' }
  }
  const knockoutMatches = matches.filter((m) => m.stage !== 'elims')
  const waiting = knockoutMatches.filter((m) => !isMatchDecided(m.status))
  if (waiting.length > 0) {
    // Published, but not yet given a court.
    return { title: 'The knockout draw is out', detail: 'Courts are being allocated. Listen for your call.' }
  }
  const time = knockoutMatches.length === 0 ? semiFinalTime(elims) : null
  return {
    title: 'Round robin complete',
    detail: time
      ? `Semi-finals start at ${time}. The top 4 pairs in each division, please stay close.`
      : 'The semi-finals are next. The top 4 pairs in each division, please stay close.',
  }
}

export function buildTvBoard({ matches, standings, brackets, resultLimit = 12 }: BuildBoardInput): TvBoard {
  const divisionLabels: Record<string, string> = {}
  for (const division of standings) divisionLabels[division.division.slug] = division.division.name

  const decided = matches.filter((m) => isMatchDecided(m.status))
  const elims = matches.filter((m) => m.stage === 'elims')
  const decidedElims = elims.filter((m) => isMatchDecided(m.status))
  const undecided = matches.filter((m) => !isMatchDecided(m.status)).sort(bySlot)

  const roundRobinDone: Record<string, boolean> = {}
  for (const division of standings) {
    const own = elims.filter((m) => m.division === division.division.slug)
    roundRobinDone[division.division.slug] = own.length > 0 && own.every((m) => isMatchDecided(m.status))
  }
  const allRoundRobinDone = elims.length > 0 && decidedElims.length === elims.length

  const boardStandings = buildStandings(standings, formByTeam(decidedElims))
  const knockout = buildKnockout(boardStandings, brackets, roundRobinDone)
  const everyChampionKnown = knockout.length > 0 && knockout.every((k) => k.champion)

  let phase: BoardPhase
  if (decided.length === 0) phase = 'before'
  else if (!allRoundRobinDone) phase = 'round_robin'
  else if (everyChampionKnown) phase = 'finished'
  else phase = 'knockout'

  const upcoming = undecided[0] ?? null
  const roundLabel =
    phase === 'finished'
      ? 'Tournament complete'
      : upcoming
        ? upcoming.stage === 'elims'
          ? (upcoming.slotLabel ?? 'Round robin')
          : // Name the stage that is actually on. This used to say "Finals"
            // for every knockout match, semi-finals included.
            (STAGE_NAME[upcoming.stage] ?? 'Knockout')
        : allRoundRobinDone
          ? 'Round robin complete'
          : 'Schedule to come'

  const courts = buildCourts(matches, divisionLabels)
  const courtsNote = buildCourtsNote(phase, courts, matches, elims)

  return {
    phase,
    roundLabel,
    roundTime: phase === 'finished' || !upcoming ? null : formatSlotTime(upcoming.slotStartsAt),
    progress: { played: decided.length, total: matches.length },
    courts,
    courtsNote,
    results: buildResults(decided, divisionLabels, resultLimit),
    standings: boardStandings,
    records: buildRecords(decidedElims, boardStandings, standings),
    knockout,
  }
}
