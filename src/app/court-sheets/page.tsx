import type { Metadata } from 'next'
import Link from 'next/link'
import { Fragment } from 'react'

import { PrintButton } from '@/components/scoresheet'
import { requireAdminOrDemo } from '@/lib/auth'
import {
  getDivisions,
  getSchedule,
  groupMatchesByCourt,
  teamDisplayName,
  type CourtGroup,
  type PublicMatch,
  type PublicTeam,
} from '@/lib/public-data'
import { formatSlotTime } from '@/lib/results-view'
import { formatTournamentDateLabel } from '@/lib/tournament'
import { loadPublicTournamentConfig } from '@/lib/tournament-config'
import { cn } from '@/lib/cn'
import { pairNameByPlayer, summariseOfficials } from '@/lib/court-sheets'
import { detectPlan, MATCH_DAY_PLANS, parsePlanKey, PLAN_KEYS, planStartByMatch, type PlanKey } from '@/lib/match-day-plan'

import { Sponsors } from '@/components/Sponsors'
import styles from './court-sheets.module.css'
import { knockoutRulesText, rulesText, type StageRules } from '@/lib/draw'

export const metadata: Metadata = {
  title: 'Court sheets',
  robots: { index: false, follow: false },
}

/** Signed-in organisers only, so never prerender. */
export const dynamic = 'force-dynamic'

type Show = 'all' | 'wall' | 'desk' | 'slips' | 'knockout'

const SHOW_OPTIONS: readonly { value: Show; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'wall', label: 'Wall copies' },
  { value: 'desk', label: 'Desk copies' },
  { value: 'slips', label: 'Result slips' },
  { value: 'knockout', label: 'Blank knockout slips' },
]

/** `sheets` is the old name for the one layout there used to be. */
function parseShow(value: string | undefined): Show {
  if (value === 'wall' || value === 'desk' || value === 'slips' || value === 'knockout') return value
  return value === 'sheets' ? 'desk' : 'all'
}

const STAGE_NAME: Record<PublicMatch['stage'], string> = {
  elims: 'Round robin',
  semi: 'Semi-final',
  third_place: 'Third place',
  final: 'Final',
}

function players(team: PublicTeam | null): string {
  return team ? team.players.map((p) => p.name).join(' / ') : ''
}

function rulesLabel(match: PublicMatch): string {
  return rulesText(match)
}

/**
 * How the paperwork is timed: the plan's label for the corner of every page,
 * and each match's start under it. Empty `starts` means "as the live
 * schedule has it".
 */
interface Timing {
  label: string | null
  starts: ReadonlyMap<string, string>
}

function when(match: PublicMatch, timing: Timing): string {
  return formatSlotTime(timing.starts.get(match.id) ?? match.slotStartsAt) ?? match.slotLabel ?? 'TBC'
}

function round(match: PublicMatch): string {
  return match.stage === 'elims' ? (match.slotLabel ?? STAGE_NAME.elims) : STAGE_NAME[match.stage]
}

function hrefFor(court: string | null, show: Show, plan: PlanKey | null): string {
  const params = new URLSearchParams()
  if (court) params.set('court', court)
  if (show !== 'all') params.set('show', show)
  if (plan) params.set('plan', plan)
  const query = params.toString()
  return query ? `/court-sheets?${query}` : '/court-sheets'
}

/** The officials cell: who is in the chair, who is on the lines. */
function OfficialsCell({ match, pairs }: { match: PublicMatch; pairs: ReadonlyMap<string, string> }) {
  const o = summariseOfficials(match, pairs)
  if (!o.umpire && !o.scoresheet && !o.lines) return <>Organiser to assign</>
  return (
    <>
      {o.umpireAndScoresheet ? (
        <>
          <span className="font-bold">Umpire and score:</span> {o.umpireAndScoresheet}
        </>
      ) : (
        <>
          {o.umpire && (
            <>
              <span className="font-bold">Umpire:</span> {o.umpire}
            </>
          )}
          {o.umpire && o.scoresheet && <br />}
          {o.scoresheet && (
            <>
              <span className="font-bold">Score:</span> {o.scoresheet}
            </>
          )}
        </>
      )}
      {o.lines && (
        <>
          <br />
          <span className="font-bold">Lines:</span> {o.lines}
        </>
      )}
    </>
  )
}

/**
 * One page per court, every match on it in order.
 *
 * The wall copy is the "where do I play" poster: no score boxes, bigger type.
 * The desk copy stays with the organiser keying results in, who writes each
 * score down and ticks it off, so a missing slip shows as a blank row.
 */
function CourtSheet({
  group,
  copy,
  timing,
  pairs,
  divisionNames,
  dateLabel,
}: {
  group: CourtGroup
  copy: 'wall' | 'desk'
  timing: Timing
  pairs: ReadonlyMap<string, string>
  divisionNames: Record<string, string>
  dateLabel: string
}) {
  const desk = copy === 'desk'
  const widths = desk ? [4, 12, 20, 7, 7, 20, 23, 7] : [5, 14, 27, 27, 27]
  return (
    <section
      className={cn(styles.sheet, !desk && styles.wall)}
      aria-label={`${group.court} ${desk ? 'desk copy' : 'wall copy'}`}
    >
      <div className="mb-2 flex items-end justify-between gap-3">
        <div>
          <h2 className={cn('font-extrabold leading-none', desk ? 'text-2xl' : 'text-4xl')} style={{ color: 'inherit' }}>
            {group.court}
          </h2>
          <p className={styles.small}>
            Sunday Smashers Christmas Mini Tournament &middot; {dateLabel} &middot; {group.matches.length} matches
          </p>
          {timing.label && <p className={styles.planTag}>{timing.label}</p>}
        </div>
        <p className={cn(styles.small, 'text-right')}>
          {desk ? (
            <>
              Desk copy. Stays with the organiser.
              <br />
              Write each score as you key it in, then tick Done.
            </>
          ) : (
            <>
              Find your pair, be courtside five minutes early.
              <br />
              Officials: check the last column for your duty.
            </>
          )}
        </p>
      </div>
      <table className={styles.table}>
        <colgroup>
          {widths.map((width, i) => (
            <col key={i} style={{ width: `${width}%` }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Time</th>
            <th scope="col">Pair A</th>
            {desk && <th scope="col">Score A</th>}
            {desk && <th scope="col">Score B</th>}
            <th scope="col">Pair B</th>
            <th scope="col">Officials</th>
            {desk && <th scope="col">Done</th>}
          </tr>
        </thead>
        <tbody>
          {group.matches.map((match, i) => (
            <tr key={match.id}>
              <td className="text-center font-bold">{i + 1}</td>
              <td>
                <span className="font-bold">{when(match, timing)}</span>
                <br />
                <span className={styles.small}>{divisionNames[match.division] ?? ''}</span>
              </td>
              <td>
                <span className="font-bold">{teamDisplayName(match.teamA, match.sourceA)}</span>
                {desk && (
                  <>
                    <br />
                    <span className={styles.small}>{players(match.teamA)}</span>
                  </>
                )}
              </td>
              {desk && <td className={styles.scoreBox} />}
              {desk && <td className={styles.scoreBox} />}
              <td>
                <span className="font-bold">{teamDisplayName(match.teamB, match.sourceB)}</span>
                {desk && (
                  <>
                    <br />
                    <span className={styles.small}>{players(match.teamB)}</span>
                  </>
                )}
              </td>
              <td className={styles.officials}>
                <OfficialsCell match={match} pairs={pairs} />
              </td>
              {desk && (
                <td className="text-center">
                  <span className={styles.tick} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {/* The sponsors share the footnote's line. A wall copy's 19 rows fill
          the page, so a strip of its own would push the last row onto a
          second sheet. */}
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className={styles.small}>
          {group.matches[0] ? rulesLabel(group.matches[0]) : ''}. A pair that is late or does not show forfeits.
        </p>
        <Sponsors variant="print" logoHeightMm={6} className="shrink-0" />
      </div>
    </section>
  )
}

/** One slip per match, for the umpire to fill in and hand to reception. */
function ResultSlip({
  match,
  number,
  total,
  timing,
  pairs,
  divisionNames,
}: {
  match: PublicMatch
  number: number
  total: number
  timing: Timing
  pairs: ReadonlyMap<string, string>
  divisionNames: Record<string, string>
}) {
  const o = summariseOfficials(match, pairs)
  return (
    <div className={styles.slip}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-base font-extrabold">
          {match.court ?? 'Court TBC'} &middot; {when(match, timing)}
        </p>
        <p className={styles.small}>
          {timing.label && <span className="font-bold">{timing.label} &middot; </span>}
          Match {number} of {total}
        </p>
      </div>
      <p className={styles.small}>
        {divisionNames[match.division] ?? ''} &middot; {round(match)} &middot; {rulesLabel(match)}
      </p>

      <table className="mt-2 w-full border-collapse">
        <thead className="sr-only">
          <tr>
            <th scope="col">Winner</th>
            <th scope="col">Pair</th>
            <th scope="col">Score</th>
          </tr>
        </thead>
        <tbody>
          {(['A', 'B'] as const).map((side) => {
            const team = side === 'A' ? match.teamA : match.teamB
            const source = side === 'A' ? match.sourceA : match.sourceB
            return (
              <tr key={side}>
                <td className="w-6 py-1 align-middle">
                  <span className={styles.tick} />
                </td>
                <td className="py-1 align-middle">
                  <span className="font-bold">{teamDisplayName(team, source)}</span>
                  <br />
                  <span className={styles.small}>{players(team)}</span>
                </td>
                <td className="w-14 py-1 text-right align-middle">
                  <span className={styles.slipScore} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className={styles.small}>
        Tick the winner. Write each pair&rsquo;s final score in its box.
        {match.stage === 'elims' && <> At a hard stop, write the score as it stands.</>}
      </p>

      <p className={cn(styles.small, 'mt-1.5')}>
        {o.umpireAndScoresheet ? (
          <>Umpire and score: {o.umpireAndScoresheet}</>
        ) : (
          <>
            Umpire: {o.umpire || '________________'} &middot; Score: {o.scoresheet || '________________'}
          </>
        )}
        {o.lines && <> &middot; Lines: {o.lines}</>}
      </p>
      <p className={cn(styles.small, 'mt-1 font-bold')}>Hand this slip to the reception desk straight after the match.</p>
    </div>
  )
}

/**
 * The rules printed on the blank slips: a semi-final's if one is published,
 * otherwise the round robin's, which the knockout shares unless Settings
 * says otherwise.
 */
function knockoutRules(matches: readonly PublicMatch[]): StageRules {
  const sample = matches.find((m) => m.stage === 'semi' || m.stage === 'third_place') ?? matches.find((m) => m.stage === 'elims')
  return sample ? { pointsToWin: sample.pointsToWin, deuce: sample.deuce, cap: sample.cap ?? undefined } : { pointsToWin: 21, deuce: false }
}

const KNOCKOUT_SLIPS = ['Semi-final 1', 'Semi-final 2', 'Battle for 3rd', 'Championship'] as const

/**
 * Knockout slips with the pairs left blank, four per division.
 *
 * Who plays the knockout is only known once the round robin ends, and there
 * may be no printer at the hall. These print ahead of the day and are filled
 * in by hand.
 */
function BlankKnockoutSlips({ divisions, rules }: { divisions: readonly string[]; rules: StageRules }) {
  const slips = divisions.flatMap((division) => KNOCKOUT_SLIPS.map((stage) => ({ division, stage })))
  const pages: (typeof slips)[] = []
  for (let i = 0; i < slips.length; i += 8) pages.push(slips.slice(i, i + 8))
  return (
    <>
      {pages.map((page, p) => (
        <section key={p} className={styles.slipPage} aria-label={`Blank knockout result slips, page ${p + 1}`}>
          <div className={styles.slipGrid}>
            {page.map((slip) => (
              <div key={`${slip.division}-${slip.stage}`} className={styles.slip}>
                <p className="text-base font-extrabold">
                  {slip.division} &middot; {slip.stage}
                </p>
                <p className={cn(styles.small, 'mt-1')}>Court: ________ &middot; Time: ________ &middot;{' '}
                  {knockoutRulesText(slip.stage === 'Championship' ? 'final' : 'semi', rules)}
                </p>
                <table className="mt-2 w-full border-collapse">
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">Winner</th>
                      <th scope="col">Pair</th>
                      <th scope="col">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['A', 'B'] as const).map((side) => (
                      <tr key={side}>
                        <td className="w-6 py-2 align-middle">
                          <span className={styles.tick} />
                        </td>
                        <td className="py-2 align-bottom">
                          <span className="block border-b border-black">&nbsp;</span>
                        </td>
                        <td className="w-14 py-2 text-right align-middle">
                          <span className={styles.slipScore} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className={styles.small}>
                  Write both pairs&rsquo; names. Tick the winner. Write each pair&rsquo;s final score in its box.
                </p>
                <p className={cn(styles.small, 'mt-1.5')}>Umpire: ________________________</p>
                <p className={cn(styles.small, 'mt-1 font-bold')}>
                  Hand this slip to the reception desk straight after the match.
                </p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

/** Slips for one court, eight to a page (two columns of four). */
function CourtSlips({
  group,
  timing,
  pairs,
  divisionNames,
}: {
  group: CourtGroup
  timing: Timing
  pairs: ReadonlyMap<string, string>
  divisionNames: Record<string, string>
}) {
  const pages: PublicMatch[][] = []
  for (let i = 0; i < group.matches.length; i += 8) pages.push(group.matches.slice(i, i + 8))
  return (
    <>
      {pages.map((page, p) => (
        <section key={p} className={styles.slipPage} aria-label={`${group.court} result slips, page ${p + 1}`}>
          <div className={styles.slipGrid}>
            {page.map((match, i) => (
              <ResultSlip
                key={match.id}
                match={match}
                number={p * 8 + i + 1}
                total={group.matches.length}
                timing={timing}
                pairs={pairs}
                divisionNames={divisionNames}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

export default async function CourtSheetsPage({
  searchParams,
}: {
  searchParams: Promise<{ court?: string; show?: string; plan?: string }>
}) {
  await requireAdminOrDemo('/court-sheets')
  const params = await searchParams
  const show = parseShow(params.show)
  const plan = parsePlanKey(params.plan)

  const [matches, divisions, { dates }] = await Promise.all([
    getSchedule(),
    getDivisions(),
    loadPublicTournamentConfig(),
  ])
  const divisionNames = Object.fromEntries(divisions.map((d) => [d.slug, d.name]))
  const allGroups = groupMatchesByCourt(matches.filter((m) => m.court))
  const pairs = pairNameByPlayer(matches)

  // Which plan the live schedule is on, read from the round-robin start times.
  const liveStarts = [
    ...new Set(matches.filter((m) => m.stage === 'elims' && m.slotStartsAt).map((m) => m.slotStartsAt as string)),
  ].sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
  const livePlan = detectPlan(liveStarts)
  const timing: Timing = plan
    ? { label: MATCH_DAY_PLANS[plan].label, starts: planStartByMatch(plan, matches) }
    : { label: livePlan ? MATCH_DAY_PLANS[livePlan].label : null, starts: new Map() }
  const selected = params.court && allGroups.some((g) => g.court === params.court) ? params.court : null
  const groups = selected ? allGroups.filter((g) => g.court === selected) : allGroups
  const dateLabel = formatTournamentDateLabel(dates.tournamentDate)
  const unassigned = groups.reduce(
    (count, g) => count + g.matches.filter((m) => !m.duties.some((d) => d.role === 'umpire_scorer' && d.playerName)).length,
    0,
  )

  const pill = (active: boolean) =>
    cn(
      'rounded-[var(--radius-sm)] border px-2.5 py-1 text-sm font-semibold',
      active
        ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
        : 'border-[var(--color-brand-lilac)] bg-white text-[var(--color-ink-soft)] hover:bg-[var(--color-brand-lilac-light)]'
    )

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 print:max-w-none print:px-0 print:py-0">
      <div
        data-print-hide
        className="mb-5 flex flex-col gap-3 rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[var(--color-plum)]">Court sheets</h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--color-ink-soft)]">
              For each court: a wall copy for players to find their games, a desk copy for the organiser
              keying in results, and a result slip for each match. Press Print, then choose &ldquo;Save as
              PDF&rdquo; as the printer to get a PDF. Prints on A4 portrait.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PrintButton label="Print or save as PDF" />
            <Link href="/admin/duty-roster" className="text-sm font-semibold text-[var(--color-brand-lilac-dark)] underline">
              Duty roster
            </Link>
          </div>
        </div>
        <nav aria-label="Courts" className="flex flex-wrap gap-1.5">
          <Link href={hrefFor(null, show, plan)} className={pill(selected === null)} aria-current={selected === null ? 'page' : undefined}>
            All courts
          </Link>
          {allGroups.map((g) => (
            <Link
              key={g.court}
              href={hrefFor(g.court, show, plan)}
              className={pill(selected === g.court)}
              aria-current={selected === g.court ? 'page' : undefined}
            >
              {g.court}
            </Link>
          ))}
        </nav>
        <nav aria-label="What to print" className="flex flex-wrap gap-1.5">
          {SHOW_OPTIONS.map((option) => (
            <Link
              key={option.value}
              href={hrefFor(selected, option.value, plan)}
              className={pill(show === option.value)}
              aria-current={show === option.value ? 'page' : undefined}
            >
              {option.label}
            </Link>
          ))}
        </nav>
        {liveStarts.length > 0 && (
          <nav aria-label="Which plan's times" className="flex flex-wrap items-center gap-1.5">
            <Link href={hrefFor(selected, show, null)} className={pill(plan === null)} aria-current={plan === null ? 'page' : undefined}>
              Live times{livePlan ? ` (${MATCH_DAY_PLANS[livePlan].label})` : ''}
            </Link>
            {PLAN_KEYS.map((key) => (
              <Link
                key={key}
                href={hrefFor(selected, show, key)}
                className={pill(plan === key)}
                aria-current={plan === key ? 'page' : undefined}
              >
                {MATCH_DAY_PLANS[key].label} times
              </Link>
            ))}
            <span className="text-sm text-[var(--color-ink-soft)]">
              Print both plans ahead of the day. Each page is marked with its plan.
            </span>
          </nav>
        )}
        {plan && plan !== livePlan && (
          <p className="rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-[var(--color-frost-100)] px-3 py-2 text-sm text-[var(--color-plum)]">
            Showing {MATCH_DAY_PLANS[plan].label} times for printing. The live schedule is
            {livePlan ? ` on ${MATCH_DAY_PLANS[livePlan].label}` : ' on times that match neither plan'} and has not
            been changed.
          </p>
        )}
        {unassigned > 0 && (
          <p className="rounded-[var(--radius-sm)] border border-[var(--color-warn)] bg-[var(--color-warn-bg)] px-3 py-2 text-sm text-[var(--color-plum)]">
            {unassigned === 1 ? '1 match has' : `${unassigned} matches have`} no umpire on the roster. Those print with
            a blank line to fill in by hand. Assign someone on the duty roster first if you want the name printed.
          </p>
        )}
      </div>

      {show === 'knockout' ? (
        <div className={styles.doc}>
          <BlankKnockoutSlips
            divisions={divisions.map((d) => d.name)}
            rules={knockoutRules(matches)}
          />
        </div>
      ) : groups.length === 0 ? (
        <p className="rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white px-4 py-8 text-center text-sm text-[var(--color-ink-soft)]">
          No matches are on a court yet. Build the schedule first, then come back to print.
        </p>
      ) : (
        <div className={styles.doc}>
          {groups.map((group) => (
            <Fragment key={group.court}>
              {(show === 'all' || show === 'wall') && (
                <CourtSheet group={group} copy="wall" timing={timing} pairs={pairs} divisionNames={divisionNames} dateLabel={dateLabel} />
              )}
              {(show === 'all' || show === 'desk') && (
                <CourtSheet group={group} copy="desk" timing={timing} pairs={pairs} divisionNames={divisionNames} dateLabel={dateLabel} />
              )}
              {(show === 'all' || show === 'slips') && (
                <CourtSlips group={group} timing={timing} pairs={pairs} divisionNames={divisionNames} />
              )}
            </Fragment>
          ))}
        </div>
      )}
    </main>
  )
}
