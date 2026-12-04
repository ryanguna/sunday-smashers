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

import styles from './court-sheets.module.css'

export const metadata: Metadata = {
  title: 'Court sheets',
  robots: { index: false, follow: false },
}

/** Signed-in organisers only, so never prerender. */
export const dynamic = 'force-dynamic'

type Show = 'all' | 'sheets' | 'slips'

const SHOW_OPTIONS: readonly { value: Show; label: string }[] = [
  { value: 'all', label: 'Sheets and slips' },
  { value: 'sheets', label: 'Court sheets only' },
  { value: 'slips', label: 'Result slips only' },
]

const STAGE_NAME: Record<PublicMatch['stage'], string> = {
  elims: 'Round robin',
  semi: 'Semi-final',
  third_place: 'Third place',
  final: 'Final',
}

function officials(match: PublicMatch, role: PublicMatch['duties'][number]['role']): string {
  return match.duties
    .filter((d) => d.role === role && d.playerName)
    .map((d) => d.playerName)
    .join(', ')
}

function players(team: PublicTeam | null): string {
  return team ? team.players.map((p) => p.name).join(' / ') : ''
}

function rulesLabel(match: PublicMatch): string {
  return `First to ${match.pointsToWin}${match.deuce ? '' : ', no deuce'}`
}

function when(match: PublicMatch): string {
  return formatSlotTime(match.slotStartsAt) ?? match.slotLabel ?? 'TBC'
}

function round(match: PublicMatch): string {
  return match.stage === 'elims' ? (match.slotLabel ?? STAGE_NAME.elims) : STAGE_NAME[match.stage]
}

function hrefFor(court: string | null, show: Show): string {
  const params = new URLSearchParams()
  if (court) params.set('court', court)
  if (show !== 'all') params.set('show', show)
  const query = params.toString()
  return query ? `/court-sheets?${query}` : '/court-sheets'
}

/** One page per court: every match on it, in order, with boxes for the result. */
function CourtSheet({
  group,
  divisionNames,
  dateLabel,
}: {
  group: CourtGroup
  divisionNames: Record<string, string>
  dateLabel: string
}) {
  return (
    <section className={styles.sheet} aria-label={`${group.court} running sheet`}>
      <div className="mb-2 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold leading-none" style={{ color: 'inherit' }}>
            {group.court}
          </h2>
          <p className={styles.small}>
            Sunday Smashers Christmas Mini Tournament &middot; {dateLabel} &middot; {group.matches.length} matches
          </p>
        </div>
        <p className={cn(styles.small, 'text-right')}>
          Running sheet. Stays at the court.
          <br />
          Write each result here and on the match slip.
        </p>
      </div>
      <table className={styles.table}>
        <colgroup>
          <col style={{ width: '4%' }} />
          <col style={{ width: '13%' }} />
          <col style={{ width: '21%' }} />
          <col style={{ width: '7%' }} />
          <col style={{ width: '7%' }} />
          <col style={{ width: '21%' }} />
          <col style={{ width: '20%' }} />
          <col style={{ width: '7%' }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Time</th>
            <th scope="col">Pair A</th>
            <th scope="col">Score A</th>
            <th scope="col">Score B</th>
            <th scope="col">Pair B</th>
            <th scope="col">Officials</th>
            <th scope="col">Umpire initials</th>
          </tr>
        </thead>
        <tbody>
          {group.matches.map((match, i) => {
            const umpire = officials(match, 'umpire_scorer')
            const sheet = officials(match, 'scoresheet')
            const lines = officials(match, 'line_judge')
            return (
              <tr key={match.id}>
                <td className="text-center font-bold">{i + 1}</td>
                <td>
                  <span className="font-bold">{when(match)}</span>
                  <br />
                  <span className={styles.small}>{divisionNames[match.division] ?? ''}</span>
                </td>
                <td>
                  <span className="font-bold">{teamDisplayName(match.teamA, match.sourceA)}</span>
                  <br />
                  <span className={styles.small}>{players(match.teamA)}</span>
                </td>
                <td className={styles.scoreBox} />
                <td className={styles.scoreBox} />
                <td>
                  <span className="font-bold">{teamDisplayName(match.teamB, match.sourceB)}</span>
                  <br />
                  <span className={styles.small}>{players(match.teamB)}</span>
                </td>
                <td className={styles.small}>
                  {umpire || sheet || lines ? (
                    [umpire && `U: ${umpire}`, sheet && `S: ${sheet}`, lines && `L: ${lines}`]
                      .filter(Boolean)
                      .join(' \u00b7 ')
                  ) : (
                    'Organiser to assign'
                  )}
                </td>
                <td />
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className={cn(styles.small, 'mt-1')}>
        U = umpire, S = scoresheet, L = line judges. {group.matches[0] ? rulesLabel(group.matches[0]) : ''}. A pair
        that is late or does not show forfeits.
      </p>
    </section>
  )
}

/** One slip per match, for the umpire to fill in and hand to reception. */
function ResultSlip({
  match,
  number,
  total,
  divisionNames,
}: {
  match: PublicMatch
  number: number
  total: number
  divisionNames: Record<string, string>
}) {
  const umpire = officials(match, 'umpire_scorer')
  const sheet = officials(match, 'scoresheet')
  const lines = officials(match, 'line_judge')
  return (
    <div className={styles.slip}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-base font-extrabold">
          {match.court ?? 'Court TBC'} &middot; {when(match)}
        </p>
        <p className={styles.small}>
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
      <p className={styles.small}>Tick the winner. Write each pair&rsquo;s final score in its box.</p>

      <p className={cn(styles.small, 'mt-1.5')}>
        Umpire: {umpire || '________________'} &middot; Scoresheet: {sheet || '________________'}
        {lines && <> &middot; Lines: {lines}</>}
      </p>
      <p className="mt-2">
        Umpire signature <span className={styles.rule} />
      </p>
      <p className={cn(styles.small, 'mt-1 font-bold')}>Hand this slip to the reception desk straight after the match.</p>
    </div>
  )
}

/** Slips for one court, eight to a page (two columns of four). */
function CourtSlips({ group, divisionNames }: { group: CourtGroup; divisionNames: Record<string, string> }) {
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
  searchParams: Promise<{ court?: string; show?: string }>
}) {
  await requireAdminOrDemo('/court-sheets')
  const params = await searchParams
  const show: Show = params.show === 'sheets' || params.show === 'slips' ? params.show : 'all'

  const [matches, divisions, { dates }] = await Promise.all([
    getSchedule(),
    getDivisions(),
    loadPublicTournamentConfig(),
  ])
  const divisionNames = Object.fromEntries(divisions.map((d) => [d.slug, d.name]))
  const allGroups = groupMatchesByCourt(matches.filter((m) => m.court))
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
              A running sheet for each court, and a result slip for each match. Press Print, then choose
              &ldquo;Save as PDF&rdquo; as the printer to get a PDF. Prints on A4 portrait.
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
          <Link href={hrefFor(null, show)} className={pill(selected === null)} aria-current={selected === null ? 'page' : undefined}>
            All courts
          </Link>
          {allGroups.map((g) => (
            <Link
              key={g.court}
              href={hrefFor(g.court, show)}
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
              href={hrefFor(selected, option.value)}
              className={pill(show === option.value)}
              aria-current={show === option.value ? 'page' : undefined}
            >
              {option.label}
            </Link>
          ))}
        </nav>
        {unassigned > 0 && (
          <p className="rounded-[var(--radius-sm)] border border-[var(--color-warn)] bg-[var(--color-warn-bg)] px-3 py-2 text-sm text-[var(--color-plum)]">
            {unassigned === 1 ? '1 match has' : `${unassigned} matches have`} no umpire on the roster. Those print with
            a blank line to fill in by hand. Assign someone on the duty roster first if you want the name printed.
          </p>
        )}
      </div>

      {groups.length === 0 ? (
        <p className="rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white px-4 py-8 text-center text-sm text-[var(--color-ink-soft)]">
          No matches are on a court yet. Build the schedule first, then come back to print.
        </p>
      ) : (
        <div className={styles.doc}>
          {groups.map((group) => (
            <Fragment key={group.court}>
              {show !== 'slips' && <CourtSheet group={group} divisionNames={divisionNames} dateLabel={dateLabel} />}
              {show !== 'sheets' && <CourtSlips group={group} divisionNames={divisionNames} />}
            </Fragment>
          ))}
        </div>
      )}
    </main>
  )
}
