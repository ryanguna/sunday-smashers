/**
 * Wording for the printed court paperwork.
 *
 * Officials are stored one person at a time, under whatever display name the
 * player chose for themselves. On paper that reads badly: the sheet lists a
 * pair as "Tushant / Faiyaz" and then asks "Smasher" to umpire. Players look
 * for their pair, so wherever everyone on a duty comes from one pair the
 * paperwork names the pair instead.
 */

import type { PublicMatch } from './public-data'

type Duty = PublicMatch['duties'][number]

/** Which pair each player belongs to, read from the teams on the schedule. */
export function pairNameByPlayer(matches: readonly PublicMatch[]): Map<string, string> {
  const byPlayer = new Map<string, string>()
  for (const match of matches) {
    for (const team of [match.teamA, match.teamB]) {
      if (!team) continue
      for (const player of team.players) {
        if (player.id) byPlayer.set(player.id, team.name)
      }
    }
  }
  return byPlayer
}

/**
 * One name for a group of officials: their pair when they all share one,
 * otherwise each person's own name.
 */
function nameGroup(duties: readonly Duty[], pairs: ReadonlyMap<string, string>): string {
  const named = duties.filter((duty) => duty.playerName)
  if (named.length === 0) return ''
  const teams = new Set(named.map((duty) => pairs.get(duty.playerId) ?? null))
  const [only] = teams
  if (teams.size === 1 && only) return only
  return named.map((duty) => duty.playerName).join(', ')
}

export interface OfficialsSummary {
  /** Who umpires. Blank when nobody is assigned. */
  umpire: string
  /** Who keeps the scoresheet. Blank when nobody is assigned. */
  scoresheet: string
  /** The line judges. Blank when the match has none. */
  lines: string
  /**
   * Set when one pair covers both the umpire's chair and the scoresheet,
   * which is how the roster is normally built. Lets the sheet say it once.
   */
  umpireAndScoresheet: string | null
}

/** Who officiates a match, worded for paper. */
export function summariseOfficials(
  match: Pick<PublicMatch, 'duties'>,
  pairs: ReadonlyMap<string, string>,
): OfficialsSummary {
  const of = (role: Duty['role']) => match.duties.filter((duty) => duty.role === role)
  const chair = of('umpire_scorer')
  const sheet = of('scoresheet')
  const umpire = nameGroup(chair, pairs)
  const scoresheet = nameGroup(sheet, pairs)
  const sharedPair = chair.length > 0 && sheet.length > 0 ? (pairs.get(chair[0].playerId) ?? null) : null
  const samePair =
    sharedPair !== null && [...chair, ...sheet].every((duty) => pairs.get(duty.playerId) === sharedPair)

  return {
    umpire: samePair ? chair.map((d) => d.playerName).join(', ') : umpire,
    scoresheet: samePair ? sheet.map((d) => d.playerName).join(', ') : scoresheet,
    lines: nameGroup(of('line_judge'), pairs),
    umpireAndScoresheet: samePair ? sharedPair : null,
  }
}
