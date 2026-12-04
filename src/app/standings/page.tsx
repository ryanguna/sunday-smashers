import type { Metadata } from 'next'
import { Tabs } from '@/components/ui'
import { EmptyNotice, Panel, ResultsPageHeader } from '@/components/results'
import {
  getSchedule,
  getStandings,
  tiebreakLabel,
  type PublicDivisionStandings,
  type PublicMatch,
  type PublicStandingRow,
} from '@/lib/public-data'
import { buildCrosstable } from '@/lib/results-view'
import { cn } from '@/lib/cn'
import { PageGate } from '@/components/PageGate'

export const metadata: Metadata = {
  title: 'Standings',
  description:
    'Live round-robin standings for the Sunday Smashers Christmas Mini Tournament — see who is on track for the semi-finals.',
}

export const dynamic = 'force-dynamic'

function pointDiffLabel(diff: number): string {
  if (diff > 0) return `+${diff}`
  return `${diff}`
}

const TH = 'px-2 py-2 text-xs font-bold uppercase tracking-wide text-[var(--color-ink-soft)]'
const TD = 'px-2 py-2 text-sm tabular-nums text-[var(--color-ink)]'

function StandingsTable({ rows, qualifyingSpots }: { rows: PublicStandingRow[]; qualifyingSpots: number }) {
  return (
    <table className="w-full border-collapse text-left">
      <thead className="border-b border-[var(--color-brand-lilac)] bg-[var(--color-frost-100)]">
        <tr>
          <th scope="col" className={cn(TH, 'w-10 text-center')}>
            <abbr title="Rank" className="no-underline">#</abbr>
          </th>
          <th scope="col" className={TH}>Pair</th>
          <th scope="col" className={cn(TH, 'text-center')}>
            <abbr title="Played" className="no-underline">P</abbr>
          </th>
          <th scope="col" className={cn(TH, 'text-center')}>
            <abbr title="Won" className="no-underline">W</abbr>
          </th>
          <th scope="col" className={cn(TH, 'text-center')}>
            <abbr title="Lost" className="no-underline">L</abbr>
          </th>
          <th scope="col" className={cn(TH, 'hidden text-center sm:table-cell')}>
            <abbr title="Points for" className="no-underline">PF</abbr>
          </th>
          <th scope="col" className={cn(TH, 'hidden text-center sm:table-cell')}>
            <abbr title="Points against" className="no-underline">PA</abbr>
          </th>
          <th scope="col" className={cn(TH, 'text-center')}>
            <abbr title="Point difference" className="no-underline">+/&minus;</abbr>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--color-line)]">
        {rows.map((row) => {
          const qualifying = row.rank <= qualifyingSpots
          return (
            <tr key={row.teamId} className={cn(qualifying && 'bg-[var(--color-success-bg)]/50')}>
              <td
                className={cn(
                  TD,
                  'border-l-4 text-center font-bold',
                  qualifying ? 'border-l-[var(--color-success)]' : 'border-l-transparent'
                )}
              >
                {row.rank}
              </td>
              <td className={cn(TD, 'min-w-0')}>
                <p className="break-words font-bold leading-tight text-[var(--color-plum)]">
                  {row.team.name}
                  {row.team.seed != null && (
                    <span className="ml-1.5 whitespace-nowrap text-[11px] font-semibold text-[var(--color-ink-muted)]">
                      Seed {row.team.seed}
                    </span>
                  )}
                </p>
                <p className="break-words text-[11px] leading-tight text-[var(--color-ink-muted)]">
                  {row.team.players.map((p) => p.name).join(' / ')}
                </p>
                {row.tiebreak !== 'wins' && (
                  <p className="mt-0.5 text-[11px] leading-tight text-[var(--color-ink-soft)]">
                    {tiebreakLabel(row.tiebreak)}
                  </p>
                )}
                {row.needsAdminDecision && (
                  <p className="mt-0.5 text-[11px] font-semibold leading-tight text-[var(--color-warn)]">
                    Tie not separated by the rules. Awaiting an organiser decision.
                  </p>
                )}
              </td>
              <td className={cn(TD, 'text-center')}>{row.played}</td>
              <td className={cn(TD, 'text-center font-semibold')}>{row.wins}</td>
              <td className={cn(TD, 'text-center')}>{row.losses}</td>
              <td className={cn(TD, 'hidden text-center sm:table-cell')}>{row.pointsFor}</td>
              <td className={cn(TD, 'hidden text-center sm:table-cell')}>{row.pointsAgainst}</td>
              <td
                className={cn(
                  TD,
                  'text-center font-semibold',
                  row.pointDiff > 0 && 'text-[var(--color-success)]',
                  row.pointDiff < 0 && 'text-[var(--color-danger)]'
                )}
              >
                {pointDiffLabel(row.pointDiff)}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

const OUTCOME_TONE = {
  win: 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
  loss: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
  review: 'bg-[var(--color-warn-bg)] text-[var(--color-warn)]',
} as const

const OUTCOME_WORD = { win: 'won', loss: 'lost', review: 'under review' } as const

/** The round robin as a grid: each row's results against every other pair. */
function Crosstable({ rows, matches }: { rows: PublicStandingRow[]; matches: readonly PublicMatch[] }) {
  const teams = rows.map((row) => row.team)
  const cells = buildCrosstable(teams, matches)

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[34rem] border-collapse text-center">
        <thead className="border-b border-[var(--color-brand-lilac)] bg-[var(--color-frost-100)]">
          <tr>
            <th scope="col" className={cn(TH, 'text-left')}>Pair</th>
            {rows.map((row) => (
              <th key={row.teamId} scope="col" className={cn(TH, 'w-12')}>
                <abbr title={row.team.name} className="no-underline">{row.rank}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-line)]">
          {rows.map((row, r) => (
            <tr key={row.teamId}>
              <th scope="row" className="whitespace-nowrap px-2 py-1.5 text-left text-sm font-semibold text-[var(--color-plum)]">
                <span className="mr-1.5 inline-block w-5 text-right tabular-nums text-[var(--color-ink-muted)]">
                  {row.rank}
                </span>
                {row.team.name}
              </th>
              {rows.map((opponent, c) => {
                if (r === c) {
                  return <td key={opponent.teamId} aria-hidden="true" className="bg-[var(--color-brand-lilac-light)]" />
                }
                const cell = cells[r][c]
                if (!cell) {
                  return (
                    <td key={opponent.teamId} className="border-l border-[var(--color-line)] px-1 py-1.5 text-xs text-[var(--color-ink-muted)]">
                      <span aria-hidden="true">&middot;</span>
                      <span className="sr-only">Not played</span>
                    </td>
                  )
                }
                return (
                  <td
                    key={opponent.teamId}
                    className={cn(
                      'border-l border-[var(--color-line)] px-1 py-1.5 text-xs font-semibold tabular-nums',
                      OUTCOME_TONE[cell.outcome]
                    )}
                  >
                    {cell.pointsFor}&ndash;{cell.pointsAgainst}
                    <span className="sr-only">
                      , {OUTCOME_WORD[cell.outcome]} against {opponent.team.name}
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function qualifyingSummary(standings: readonly PublicDivisionStandings[]): string {
  const base = 'Every pair plays every other pair once, and wins decide the ranking.'
  const spots = [...new Set(standings.map((s) => s.division.qualifyingPlaces))].sort((a, b) => a - b)
  if (spots.length === 0) return base
  // Divisions can be configured differently, so only name a single number
  // when every division agrees on it.
  if (spots.length > 1) return `${base} The top pairs in each division go through to the knockout.`
  return spots[0] === 2
    ? `${base} The top 2 in each division go straight through to the final.`
    : `${base} The top ${spots[0]} in each division go through to the semi-finals.`
}

function DivisionPanel({ standings, matches }: { standings: PublicDivisionStandings; matches: readonly PublicMatch[] }) {
  const spots = standings.division.qualifyingPlaces
  const disputed = standings.disputedResults
  const rules = standings.division.elimsRules
  const slug = standings.division.slug
  const divisionMatches = matches.filter((m) => m.division === slug)

  return (
    <div className="flex flex-col gap-4">
      {disputed > 0 && (
        <p
          role="status"
          className="rounded-[var(--radius-sm)] border border-[var(--color-warn)] bg-[var(--color-warn-bg)] px-3 py-2 text-sm text-[var(--color-plum)]"
        >
          {disputed === 1 ? 'One result is' : `${disputed} results are`} under review after a
          disagreement over the scoresheet, so {disputed === 1 ? 'it is' : 'they are'} not counted
          in the table until the tabulator settles {disputed === 1 ? 'it' : 'them'}.
        </p>
      )}

      <Panel
        titleId={`table-${slug}`}
        title="Table"
        aside={`First to ${rules.pointsToWin}${rules.deuce ? '' : ', no deuce'}`}
      >
        <StandingsTable rows={standings.rows} qualifyingSpots={spots} />
        <p className="flex items-center gap-2 border-t border-[var(--color-line)] px-3 py-2 text-xs text-[var(--color-ink-soft)]">
          <span className="h-3 w-3 shrink-0 border-l-4 border-l-[var(--color-success)] bg-[var(--color-success-bg)]" aria-hidden="true" />
          Top {spots} qualify for the {spots === 2 ? 'final' : 'semi-finals'}. Ranked by wins, with ties broken by head-to-head result.
        </p>
      </Panel>

      <Panel titleId={`results-${slug}`} title="Results grid" aside="Row pair's score first">
        <Crosstable rows={standings.rows} matches={divisionMatches} />
        <p className="border-t border-[var(--color-line)] px-3 py-2 text-xs text-[var(--color-ink-soft)]">
          Column numbers are the pairs in table order. Green is a win for the pair in that row, red a loss.
        </p>
      </Panel>
    </div>
  )
}

export default async function StandingsPage() {
  const [standings, matches] = await Promise.all([getStandings(), getSchedule()])

  return (
    <PageGate pageKey="standings">
      <main className="mx-auto max-w-5xl px-4 pt-10 pb-20 sm:px-6">
        <ResultsPageHeader title="Round-Robin Standings" description={qualifyingSummary(standings)} />

        <section aria-label="Division standings" className="mt-5">
          {standings.length === 0 ? (
            <EmptyNotice
              title="Standings are not published yet"
              description="Check back closer to tournament day."
            />
          ) : (
            <Tabs
              variant="line"
              items={standings.map((division) => ({
                id: division.division.slug,
                label: division.division.name,
                content: <DivisionPanel standings={division} matches={matches} />,
              }))}
            />
          )}
        </section>
      </main>
    </PageGate>
  )
}
