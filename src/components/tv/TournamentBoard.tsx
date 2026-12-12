'use client'

import { Sponsors } from '@/components/Sponsors'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type {
  BoardCourt,
  BoardCourtMatch,
  BoardKnockout,
  BoardKnockoutMatch,
  BoardRecord,
  BoardResult,
  BoardStandings,
  TvBoard,
} from '@/lib/tv/board'
import { SparkleIcon, TrophyIcon } from '@/components/icons'
import { cn } from '@/lib/cn'
import { memeForTurn, TV_MEMES, type TvMeme } from '@/lib/tv/memes'

/**
 * Light theme. The hall is bright and the board is read from across the room,
 * so it is dark ink on white, with the brand's dark pink as the one accent.
 */
const ACCENT = 'text-[var(--color-brand-pink-dark)]'
const DIM = 'text-[var(--color-ink-muted)]'
const RULE = 'border-[var(--color-line)]'
const PANEL = 'rounded-[calc(1*var(--u))] border border-[var(--color-line)] bg-white shadow-[0_0.2vw_1vw_rgba(46,42,87,0.06)]'

/**
 * Every size on the board is a multiple of this unit instead of a raw `vw`.
 * It equals calc(1*var(--u)) on a 16:9 screen and shrinks with the height on anything
 * wider (an ultrawide monitor, or a browser that is not in full screen), so
 * text sized for the width can never outgrow a row sized for the height.
 */
const UNIT = 'min(1vw, 1.7778vh)'

/** How often the board asks the server for new results. */
const REFRESH_MS = 20_000
/** How long each scene stays up. */
const SCENE_MS = 15_000

export type SceneKey = 'standings' | 'results' | 'records' | 'knockout' | 'podium' | 'sponsors' | 'memes'

export interface TournamentBoardProps {
  board: TvBoard
  dateLabel: string
  /** Pin one scene instead of rotating (`/tv?scene=records`), for setup and testing. */
  fixedScene?: SceneKey | null
}

function Clock() {
  // Rendered only after mount: the server's clock is not the hall's clock.
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()
    const id = setInterval(tick, 10_000)
    return () => clearInterval(id)
  }, [])
  const text = now
    ? now.toLocaleTimeString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' })
    : ''
  return (
    <span className="font-[family-name:var(--font-heading)] text-[length:calc(2.6*var(--u))] font-extrabold leading-none tabular-nums" suppressHydrationWarning>
      {text}
    </span>
  )
}

function PanelTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-[1vh] flex items-baseline justify-between gap-[calc(1*var(--u))]">
      <h2
        className="font-[family-name:var(--font-heading)] text-[length:calc(1.5*var(--u))] font-bold uppercase tracking-wide"
        style={{ color: 'var(--color-brand-pink-dark)' }}
      >
        {children}
      </h2>
      {aside && <span className={cn('text-[length:calc(1*var(--u))]', DIM)}>{aside}</span>}
    </div>
  )
}

/**
 * "Winner of Semi-final 1" is too long for a bracket box or a court row on the
 * hall screen, so a placeholder is cut to "Winner SF1". Pair names pass through.
 */
function shortSource(name: string): string {
  return name.replace(/^(Winner|Loser) of (?:Semi-final |M)(\d)$/i, '$1 SF$2')
}

function Fixture({ match }: { match: BoardCourtMatch }) {
  return (
    <>
      {shortSource(match.teamA)} <span className="font-normal text-[var(--color-ink-muted)]">v</span> {shortSource(match.teamB)}
    </>
  )
}

/**
 * `large` is for the knockout, when only the courts still in use are listed:
 * with four rows or fewer there is room for bigger text.
 */
function CourtRow({ court, large = false }: { court: BoardCourt; large?: boolean }) {
  const { current, next } = court
  const nameSize = large ? 'text-[length:calc(1.6*var(--u))]' : 'text-[length:calc(1.3*var(--u))]'
  const metaSize = large ? 'text-[length:calc(1.05*var(--u))]' : 'text-[length:calc(0.9*var(--u))]'
  return (
    <li className={cn('flex min-h-0 flex-1 items-center gap-[calc(1*var(--u))] overflow-hidden border-t py-[0.5vh] first:border-t-0', RULE)}>
      <span
        className={cn(
          'flex h-[calc(3.8*var(--u))] w-[calc(3.8*var(--u))] shrink-0 flex-col items-center justify-center rounded-[calc(0.6*var(--u))] font-[family-name:var(--font-heading)] font-extrabold leading-none',
          current
            ? 'bg-[var(--color-brand-pink-dark)] text-white'
            : 'bg-[var(--color-brand-lilac-light)] text-[var(--color-ink-muted)]'
        )}
      >
        <span className="text-[length:calc(0.7*var(--u))] uppercase tracking-wide">Court</span>
        <span className="text-[length:calc(1.9*var(--u))]">{court.court.replace(/^court\s*/i, '')}</span>
      </span>
      <div className="min-w-0 flex-1">
        {current ? (
          <>
            {/* Three short lines, each on one row and cut with an ellipsis
                rather than wrapped, so a long pair name can never push into
                the court below. */}
            <p className={cn('truncate font-bold leading-[1.2]', nameSize)}>{shortSource(current.teamA)}</p>
            <p className={cn('truncate font-bold leading-[1.2]', nameSize)}>
              <span className={cn('font-normal', DIM)}>v</span> {shortSource(current.teamB)}
            </p>
            <p className={cn('truncate leading-[1.35]', metaSize, DIM)}>
              {current.stageLabel && (
                <>
                  <span className={cn('font-bold', ACCENT)}>{current.stageLabel}</span> &middot;{' '}
                </>
              )}
              {current.inPlay ? (
                <span className="font-bold text-[var(--color-success)]">In play</span>
              ) : (
                (current.time ?? 'Time TBC')
              )}
              {current.umpire && <> &middot; Umpire: {current.umpire}</>}
            </p>
            {next && (
              // With room to spare in the knockout, the next match may take two
              // lines: its stage name alone nearly fills one.
              <p className={cn('leading-[1.35] text-[var(--color-ink-soft)]', large ? 'line-clamp-2' : 'truncate', metaSize)}>
                <span className={cn('font-bold uppercase tracking-wide', ACCENT)}>Next</span>{' '}
                {next.time && <>{next.time} </>}
                {next.stageLabel && <>{next.stageLabel} &middot; </>}
                <Fixture match={next} />
              </p>
            )}
          </>
        ) : (
          <p className={cn('text-[length:calc(1.2*var(--u))]', DIM)}>No more matches on this court</p>
        )}
      </div>
    </li>
  )
}

function StandingsScene({ standings }: { standings: readonly BoardStandings[] }) {
  return (
    <div className={cn('grid h-full gap-[calc(1.5*var(--u))]', standings.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
      {standings.map((division) => {
        // Before the first result the order is only the seeding, so shading
        // four pairs green would tell the hall they are already through.
        const started = division.rows.some((row) => row.played > 0)
        return (
        <div key={division.division} className="flex min-h-0 flex-col">
          <PanelTitle aside={`Top ${division.qualifyingPlaces} go through`}>{division.divisionLabel}</PanelTitle>
          <div className={cn('grid grid-cols-[calc(1.8*var(--u))_minmax(0,1fr)_calc(3.6*var(--u))_calc(3*var(--u))_calc(6.9*var(--u))] gap-x-[calc(0.6*var(--u))] pb-[0.6vh] text-[length:calc(0.85*var(--u))] uppercase tracking-wider', DIM)}>
            <span>#</span>
            <span>Pair</span>
            <span className="text-center">W&ndash;L</span>
            <span className="text-right">+/&minus;</span>
            <span className="text-right">Last 5</span>
          </div>
          <ol className="flex min-h-0 flex-1 flex-col">
            {division.rows.map((row) => (
              <li
                key={row.teamId}
                className={cn(
                  'grid min-h-0 flex-1 grid-cols-[calc(1.8*var(--u))_minmax(0,1fr)_calc(3.6*var(--u))_calc(3*var(--u))_calc(6.9*var(--u))] items-center gap-x-[calc(0.6*var(--u))] border-t border-[var(--color-line)] text-[length:calc(1.15*var(--u))]',
                  // Green for the pairs going through: the colour people read as "in".
                  started && row.qualifying && 'bg-[var(--color-success-bg)]',
                  // The line between the last pair through and the first pair out.
                  started && row.rank === division.qualifyingPlaces + 1 && 'border-t-2 border-dashed border-t-[var(--color-success)]'
                )}
              >
                <span className={cn('pl-[calc(0.3*var(--u))] font-extrabold tabular-nums', started && row.qualifying ? 'text-[var(--color-success)]' : DIM)}>
                  {row.rank}
                </span>
                <span className="flex min-w-0 items-center gap-[calc(0.5*var(--u))]">
                  <span className="truncate font-semibold">{row.name}</span>
                  {row.streak >= 3 && (
                    <>
                      <SparkleIcon className="h-[calc(1.1*var(--u))] w-[calc(1.1*var(--u))] shrink-0 text-[var(--color-brand-pink-dark)]" aria-hidden="true" />
                      <span className="sr-only">{row.streak} wins in a row</span>
                    </>
                  )}
                </span>
                <span className="text-center font-bold tabular-nums">
                  {row.wins}&ndash;{row.losses}
                </span>
                <span className="text-right tabular-nums">{row.pointDiff > 0 ? `+${row.pointDiff}` : row.pointDiff}</span>
                <span className="flex justify-end gap-[calc(0.25*var(--u))] pr-[calc(0.3*var(--u))]">
                  {row.form.map((result, i) => (
                    <span
                      key={i}
                      className={cn(
                        'flex h-[calc(1.15*var(--u))] w-[calc(1.15*var(--u))] items-center justify-center rounded-[calc(0.25*var(--u))] text-[length:calc(0.75*var(--u))] font-extrabold',
                        result === 'W'
                          ? // Solid green: a pale mint chip disappears on a green row.
                            'bg-[var(--color-success)] text-white'
                          : 'bg-[var(--color-brand-lilac-light)] text-[var(--color-ink-muted)]'
                      )}
                    >
                      {result}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ol>
        </div>
        )
      })}
    </div>
  )
}

function ResultsScene({ results }: { results: readonly BoardResult[] }) {
  return (
    <div className="flex h-full flex-col">
      <PanelTitle aside="Newest first">Latest results</PanelTitle>
      <ol className="grid min-h-0 flex-1 grid-flow-col grid-cols-2 grid-rows-6 gap-x-[calc(1.5*var(--u))]">
        {results.map((result) => (
          <li key={result.id} className="flex min-h-0 items-center gap-[calc(1*var(--u))] border-t border-[var(--color-line)]">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[length:calc(1.35*var(--u))] font-bold leading-tight">{result.winner}</span>
              <span className={cn('block truncate text-[length:calc(1*var(--u))] leading-tight', DIM)}>
                beat {result.loser}
                {result.note && <> &middot; {result.note}</>}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-[family-name:var(--font-heading)] text-[length:calc(1.7*var(--u))] font-extrabold leading-none tabular-nums">
                <span className="text-[var(--color-success)]">{result.winnerScore}</span>
                <span className="text-[var(--color-ink-muted)]">&ndash;</span>
                {result.loserScore}
              </span>
              <span className={cn('block text-[length:calc(0.8*var(--u))]', DIM)}>
                {[result.court, result.divisionLabel].filter(Boolean).join(' · ')}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function RecordsScene({ records }: { records: readonly BoardRecord[] }) {
  return (
    <div className="flex h-full flex-col">
      <PanelTitle aside="From results so far">Tournament records</PanelTitle>
      <ul className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-[calc(1*var(--u))]">
        {records.map((record) => (
          <li key={record.key} className="flex min-h-0 flex-col justify-center rounded-[calc(0.8*var(--u))] border border-[var(--color-line)] bg-[var(--color-frost)] px-[calc(1.2*var(--u))] py-[1vh]">
            <span className={cn('text-[length:calc(1*var(--u))] font-bold uppercase tracking-wider', ACCENT)}>{record.title}</span>
            <span className="mt-[0.6vh] font-[family-name:var(--font-heading)] text-[length:calc(1.9*var(--u))] font-extrabold leading-tight">
              {record.holder}
            </span>
            <span className="mt-[0.6vh] text-[length:calc(1.15*var(--u))] text-[var(--color-ink-soft)]">{record.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function BracketMatch({ match, final = false }: { match: BoardKnockoutMatch; final?: boolean }) {
  const where = [match.court, match.time].filter(Boolean).join(' · ')
  return (
    <div
      className={cn(
        'flex w-full flex-col justify-center rounded-[calc(0.8*var(--u))] border bg-[var(--color-frost)] px-[calc(0.7*var(--u))] py-[0.8vh]',
        final ? 'border-[calc(0.18*var(--u))] border-[var(--color-brand-gold)]' : 'border-[var(--color-line)]',
        match.inPlay && 'border-[var(--color-success)]',
      )}
    >
      {/* Label and place on separate lines: side by side they clipped each
          other in the narrow Championship box. */}
      <span className={cn('flex items-center gap-[calc(0.4*var(--u))] text-[length:calc(0.9*var(--u))] font-bold uppercase leading-tight tracking-wider', ACCENT)}>
        {final && <TrophyIcon className="h-[calc(1.1*var(--u))] w-[calc(1.1*var(--u))] shrink-0" aria-hidden="true" />}
        <span className="truncate">{match.label}</span>
      </span>
      {(match.inPlay || where) && (
        <span className={cn('truncate text-[length:calc(0.8*var(--u))] leading-tight', match.inPlay ? 'font-bold text-[var(--color-success)]' : DIM)}>
          {match.inPlay ? `In play${match.court ? ` · ${match.court}` : ''}` : where}
        </span>
      )}
      {(['A', 'B'] as const).map((side) => {
        const won = match.winner === side
        const lost = match.winner !== null && !won
        const score = side === 'A' ? match.scoreA : match.scoreB
        return (
          <span key={side} className="flex items-baseline justify-between gap-[calc(0.8*var(--u))] text-[length:calc(1.2*var(--u))] leading-snug">
            <span className={cn('truncate', won ? 'font-extrabold text-[var(--color-success)]' : lost ? cn('font-semibold', DIM) : 'font-semibold')}>
              {shortSource(side === 'A' ? match.teamA : match.teamB)}
            </span>
            {score != null && <span className="font-extrabold tabular-nums">{score}</span>}
          </span>
        )
      })}
    </div>
  )
}

/**
 * The knockout as a bracket: semi-finals on the left feeding the Championship
 * on the right, with the Battle for 3rd underneath. The same picture as the
 * public bracket page, sized for the hall screen.
 */
function KnockoutScene({ knockout }: { knockout: readonly BoardKnockout[] }) {
  const projected = knockout.some((k) => !k.confirmed)
  const line = 'border-[var(--color-brand-lilac)]'
  return (
    <div className="flex h-full flex-col">
      <PanelTitle aside={projected ? 'Changes as results come in' : 'Semi-finals, Battle for 3rd and Championship'}>
        {projected ? 'Knockout if the round robin ended now' : 'Knockout bracket'}
      </PanelTitle>
      <div className={cn('grid min-h-0 flex-1 gap-[calc(1.5*var(--u))]', knockout.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
        {knockout.map((division) => {
          const find = (key: BoardKnockoutMatch['key']) => division.matches.find((m) => m.key === key)
          const semis = [find('M1'), find('M2')].filter((m): m is BoardKnockoutMatch => Boolean(m))
          const final = find('FINAL')
          const third = find('THIRD')
          return (
            <div key={division.division} className="flex min-h-0 flex-col gap-[1vh]">
              <p className="text-[length:calc(1.3*var(--u))] font-bold">{division.divisionLabel}</p>
              {division.champion && (
                <p className="flex items-center gap-[calc(0.6*var(--u))] rounded-[calc(0.8*var(--u))] bg-[var(--color-brand-gold)] px-[calc(1*var(--u))] py-[1vh] text-[length:calc(1.5*var(--u))] font-extrabold text-[var(--color-plum)]">
                  <TrophyIcon className="h-[calc(1.8*var(--u))] w-[calc(1.8*var(--u))]" /> Champions: {division.champion}
                </p>
              )}
              {semis.length === 2 && final ? (
                <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_calc(0.7*var(--u))_calc(0.7*var(--u))_minmax(0,1fr)]">
                  <div className="grid min-h-0 grid-rows-2">
                    {semis.map((match) => (
                      <div key={match.key} className="flex min-h-0 items-center">
                        <BracketMatch match={match} />
                      </div>
                    ))}
                  </div>
                  {/* The arms run from the middle of each semi-final and meet
                      at the Championship. */}
                  <div className="grid grid-rows-4" aria-hidden="true">
                    <span />
                    <span className={cn('row-span-2 rounded-r-[calc(0.5*var(--u))] border-y-[calc(0.15*var(--u))] border-r-[calc(0.15*var(--u))]', line)} />
                    <span />
                  </div>
                  <div className="flex items-center" aria-hidden="true">
                    <span className={cn('w-full border-t-[calc(0.15*var(--u))]', line)} />
                  </div>
                  <div className="flex min-h-0 items-center">
                    <BracketMatch match={final} final />
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col justify-center gap-[1vh]">
                  {[...semis, ...(final ? [final] : [])].map((match) => (
                    <BracketMatch key={match.key} match={match} final={match.key === 'FINAL'} />
                  ))}
                </div>
              )}
              {third && (
                <div className="shrink-0">
                  <BracketMatch match={third} />
                </div>
              )}
              {division.firstOut && (
                <p className={cn('shrink-0 text-[length:calc(1*var(--u))]', DIM)}>First pair outside the places: {division.firstOut}</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const PODIUM_PLACES = [
  { key: 'runnerUp', title: 'Runner-up', place: '2', height: 'h-[62%]' },
  { key: 'champion', title: 'Champions', place: '1', height: 'h-[82%]' },
  { key: 'third', title: 'Third place', place: '3', height: 'h-[46%]' },
] as const

/**
 * The final placings as a podium, one per division. It joins the loop when the
 * first Championship has a result and leads it once both are known, so it is
 * the backdrop for the awarding.
 */
function PodiumScene({ knockout }: { knockout: readonly BoardKnockout[] }) {
  return (
    <div className="flex h-full flex-col">
      <PanelTitle aside="Congratulations to every pair">Final placings</PanelTitle>
      <div className={cn('grid min-h-0 flex-1 gap-[calc(1.5*var(--u))]', knockout.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
        {knockout.map((division) => (
          <div key={division.division} className="flex min-h-0 flex-col gap-[1vh]">
            <p className="text-[length:calc(1.3*var(--u))] font-bold">{division.divisionLabel}</p>
            <ol className="grid min-h-0 flex-1 grid-cols-3 items-end gap-[calc(0.6*var(--u))]">
              {PODIUM_PLACES.map((spot) => {
                const pair = division.placings[spot.key]
                const first = spot.key === 'champion'
                return (
                  <li key={spot.key} className="flex h-full min-h-0 flex-col justify-end">
                    <p
                      className={cn(
                        'px-[calc(0.3*var(--u))] pb-[0.8vh] text-center font-[family-name:var(--font-heading)] font-extrabold leading-tight',
                        first ? 'text-[length:calc(1.7*var(--u))]' : 'text-[length:calc(1.35*var(--u))]',
                        !pair && DIM,
                      )}
                    >
                      {pair ?? 'To be decided'}
                    </p>
                    <div
                      className={cn(
                        'flex flex-col items-center justify-start gap-[0.6vh] rounded-t-[calc(0.8*var(--u))] pt-[1.4vh]',
                        spot.height,
                        first
                          ? 'bg-[var(--color-brand-gold)] text-[var(--color-plum)]'
                          : 'bg-[var(--color-brand-lilac-light)] text-[var(--color-ink)]',
                      )}
                    >
                      {first && <TrophyIcon className="h-[calc(2.4*var(--u))] w-[calc(2.4*var(--u))]" aria-hidden="true" />}
                      <span className="font-[family-name:var(--font-heading)] text-[length:calc(3*var(--u))] font-extrabold leading-none">
                        {spot.place}
                      </span>
                      <span className="text-[length:calc(1*var(--u))] font-bold uppercase tracking-wider">{spot.title}</span>
                    </div>
                  </li>
                )
              })}
            </ol>
            <p className={cn('shrink-0 text-[length:calc(1.1*var(--u))]', DIM)}>
              Fourth place: <span className="font-bold text-[var(--color-ink)]">{division.placings.fourth ?? 'To be decided'}</span>
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

function SponsorsScene() {
  return (
    <div className="flex h-full flex-col">
      <PanelTitle aside="Thank you for making today possible">Proudly supported by</PanelTitle>
      <div className="min-h-0 flex-1">
        <Sponsors variant="tv" />
      </div>
    </div>
  )
}

/**
 * A bit of fun between the serious slides: one meme, as large as the panel
 * allows. The next one is fetched quietly so it is ready for its turn.
 */
function MemeScene({ meme, next }: { meme: TvMeme; next: TvMeme | null }) {
  return (
    <div className="flex h-full flex-col">
      <PanelTitle aside="Just for laughs">Meme break</PanelTitle>
      <div className="relative min-h-0 flex-1">
        {/* Plain <img>: the files are already sized for the screen, and the TV
            must not wait on the image optimiser between slides. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={meme.src}
          alt=""
          width={meme.width}
          height={meme.height}
          className="absolute inset-0 m-auto h-full w-full rounded-[calc(0.8*var(--u))] object-contain"
        />
        {next && next.src !== meme.src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={next.src} alt="" aria-hidden="true" className="hidden" />
        )}
      </div>
    </div>
  )
}

/**
 * The hall TV: what is on each court, and a rotating panel of standings,
 * results, records and the knockout picture.
 *
 * It runs unattended, so it refreshes itself. `router.refresh()` re-runs the
 * server page and swaps in the new board without losing the clock or the
 * current scene.
 */
export function TournamentBoard({ board, dateLabel, fixedScene = null }: TournamentBoardProps) {
  const router = useRouter()
  useEffect(() => {
    const id = setInterval(() => router.refresh(), REFRESH_MS)
    return () => clearInterval(id)
  }, [router])

  // Only scenes with something to show. Standings is always there.
  const scenes = useMemo<SceneKey[]>(() => {
    const list: SceneKey[] = ['standings']
    if (board.results.length > 0) list.push('results')
    if (board.knockout.length > 0) {
      // Once the round robin is over the bracket is the news, so it leads.
      if (board.phase === 'knockout' || board.phase === 'finished') list.unshift('knockout')
      else list.push('knockout')
    }
    if (board.records.length > 0) list.push('records')
    // The podium joins when the first Championship has a result, and leads
    // once the day is over.
    if (board.knockout.some((division) => division.champion)) {
      if (board.phase === 'finished') list.unshift('podium')
      else list.push('podium')
    }
    // Always in the rotation, so the sponsors are on the hall screen all day.
    list.push('sponsors')
    // A meme straight after the sponsors, one per turn of the loop.
    if (TV_MEMES.length > 0) list.push('memes')
    return list
  }, [board.results.length, board.knockout, board.records.length, board.phase])

  const [index, setIndex] = useState(0)
  useEffect(() => {
    // A pinned scene never changes, except the meme slide, which moves on to
    // the next meme at the same pace.
    if ((fixedScene && fixedScene !== 'memes') || scenes.length <= 1) return
    const id = setInterval(() => setIndex((i) => i + 1), SCENE_MS)
    return () => clearInterval(id)
  }, [fixedScene, scenes.length])
  const pinned = fixedScene && scenes.includes(fixedScene) ? fixedScene : null
  const scene = pinned ?? scenes[index % scenes.length]
  // One meme per appearance of the slide: count the full loops so far. When
  // the slide is pinned, every tick is an appearance.
  const memeTurn = pinned === 'memes' ? index : Math.floor(index / scenes.length)
  const meme = memeForTurn(memeTurn)

  const { played, total } = board.progress

  // In the knockout most courts have finished for the day. Six rows of "No
  // more matches" bury the ones still in use, so only those are listed.
  const knockoutPhase = board.phase === 'knockout' || board.phase === 'finished'
  const courts = knockoutPhase ? board.courts.filter((court) => court.current) : board.courts
  const largeCourts = knockoutPhase && courts.length <= 4
  const percent = total > 0 ? Math.round((played / total) * 100) : 0

  return (
    <main className="grid h-full w-full grid-rows-[auto_minmax(0,1fr)_auto] gap-[1.6vh] bg-gradient-to-br from-[#fff5fa] via-white to-[#f3eefe] px-[calc(2*var(--u))] py-[2vh] text-[var(--color-ink)]"
      style={{ ['--u' as string]: UNIT }}
    >
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-[calc(2*var(--u))]">
        <div className="flex min-w-0 items-center gap-[calc(1*var(--u))]">
          {/* The real wordmark. It is the page's heading, so the name is
              carried by the h1 and the picture stays decorative. */}
          <Image
            src="/brand/logo-secondary.png"
            alt=""
            width={369}
            height={167}
            priority
            className="h-[calc(5*var(--u))] w-auto shrink-0"
          />
          <div className="min-w-0">
            <h1 className="sr-only">Sunday Smashers</h1>
            <p className="truncate font-[family-name:var(--font-heading)] text-[length:calc(1.25*var(--u))] font-bold leading-tight">
              Christmas Mini Tournament
            </p>
            <p className={cn('truncate text-[length:calc(1*var(--u))]', DIM)}>{dateLabel}</p>
          </div>
        </div>

        <div className="w-[calc(30*var(--u))] text-center">
          <p className="font-[family-name:var(--font-heading)] text-[length:calc(1.7*var(--u))] font-extrabold leading-tight">
            {board.roundLabel}
            {board.roundTime && <span className={cn('ml-[calc(0.6*var(--u))] text-[length:calc(1.2*var(--u))] font-semibold', DIM)}>{board.roundTime}</span>}
          </p>
          <div
            role="progressbar"
            aria-label="Matches played"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={played}
            className="mt-[0.6vh] h-[1vh] overflow-hidden rounded-full bg-[var(--color-brand-lilac-light)]"
          >
            <div className="h-full rounded-full bg-[var(--color-brand-pink-dark)]" style={{ width: `${percent}%` }} />
          </div>
          <p className={cn('mt-[0.4vh] text-[length:calc(0.95*var(--u))]', DIM)}>
            {played} of {total} matches played
          </p>
        </div>

        <div className="text-right">
          <Clock />
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-[33%_minmax(0,1fr)] gap-[calc(1.5*var(--u))]">
        <section aria-label="Courts" className={cn(PANEL, 'flex min-h-0 flex-col px-[calc(1.2*var(--u))] py-[1.4vh]')}>
          <PanelTitle aside="From results handed in">On court</PanelTitle>
          {board.courtsNote ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[1.2vh] text-center">
              <p className="font-[family-name:var(--font-heading)] text-[length:calc(2*var(--u))] font-extrabold leading-tight">
                {board.courtsNote.title}
              </p>
              <p className="text-[length:calc(1.3*var(--u))] leading-snug text-[var(--color-ink-soft)]">{board.courtsNote.detail}</p>
            </div>
          ) : board.courts.length === 0 ? (
            <p className={cn('text-[length:calc(1.2*var(--u))]', DIM)}>Courts appear here once the schedule is published.</p>
          ) : (
            <>
              <ul className={cn('flex min-h-0 flex-col', largeCourts ? 'max-h-full' : 'flex-1')} style={largeCourts ? { flexBasis: `${courts.length * 22}%` } : undefined}>
                {courts.map((court) => (
                  <CourtRow key={court.court} court={court} large={largeCourts} />
                ))}
              </ul>
              {knockoutPhase && courts.length < board.courts.length && (
                <p className={cn('mt-auto pt-[1vh] text-[length:calc(0.95*var(--u))]', DIM)}>
                  The other courts have finished for the day.
                </p>
              )}
            </>
          )}
        </section>

        <section aria-label="Tournament statistics" className={cn(PANEL, 'min-h-0 px-[calc(1.4*var(--u))] py-[1.4vh]')}>
          <div key={scene} className="animate-fade-in h-full">
            {scene === 'standings' && <StandingsScene standings={board.standings} />}
            {scene === 'results' && <ResultsScene results={board.results} />}
            {scene === 'records' && <RecordsScene records={board.records} />}
            {scene === 'knockout' && <KnockoutScene knockout={board.knockout} />}
            {scene === 'podium' && <PodiumScene knockout={board.knockout} />}
            {scene === 'sponsors' && <SponsorsScene />}
            {scene === 'memes' && meme && <MemeScene meme={meme} next={memeForTurn(memeTurn + 1)} />}
          </div>
        </section>
      </div>

      <footer className="flex items-center gap-[calc(2*var(--u))] text-[length:calc(1.05*var(--u))]">
        <p className="min-w-0 flex-1 truncate text-[var(--color-ink-soft)]">
          {/* Kept short: the sponsor strip shares this row. */}
          <span className={cn('font-bold uppercase tracking-wide', ACCENT)}>Umpires</span> Collect your slip before the match. Hand it to
          the desk after.
        </p>
        <p className={cn('flex shrink-0 items-center gap-[calc(0.4*var(--u))]', DIM)}>
          <SparkleIcon className="h-[calc(1*var(--u))] w-[calc(1*var(--u))] text-[var(--color-brand-pink-dark)]" aria-hidden="true" /> 3 or more wins in a row
        </p>
        {/* On screen all day, whatever slide is up. The sponsors slide still
            takes its turn in the loop. */}
        <Sponsors variant="strip" className="shrink-0" />
        <div className="flex shrink-0 gap-[calc(0.4*var(--u))]" aria-hidden="true">
          {scenes.map((key) => (
            <span
              key={key}
              className={cn('h-[0.8vh] rounded-full', key === scene ? 'w-[calc(2*var(--u))] bg-[var(--color-brand-pink-dark)]' : 'w-[0.8vh] bg-[var(--color-brand-lilac)]')}
            />
          ))}
        </div>
      </footer>
    </main>
  )
}
