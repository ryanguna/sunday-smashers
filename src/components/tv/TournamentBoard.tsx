'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type {
  BoardCourt,
  BoardCourtMatch,
  BoardKnockout,
  BoardRecord,
  BoardResult,
  BoardStandings,
  TvBoard,
} from '@/lib/tv/board'
import { ShuttlecockIcon, SparkleIcon, TrophyIcon } from '@/components/icons'
import { cn } from '@/lib/cn'

const GOLD = 'text-[var(--color-brand-gold)]'
const DIM = 'text-frost/70'
const PANEL = 'rounded-[1vw] border border-white/10 bg-white/[0.06]'

/** How often the board asks the server for new results. */
const REFRESH_MS = 20_000
/** How long each scene stays up. */
const SCENE_MS = 15_000

export type SceneKey = 'standings' | 'results' | 'records' | 'knockout'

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
    <span className="font-[family-name:var(--font-heading)] text-[2.6vw] font-extrabold leading-none tabular-nums" suppressHydrationWarning>
      {text}
    </span>
  )
}

function PanelTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-[1vh] flex items-baseline justify-between gap-[1vw]">
      <h2
        className="font-[family-name:var(--font-heading)] text-[1.5vw] font-bold uppercase tracking-wide"
        style={{ color: 'var(--color-brand-gold)' }}
      >
        {children}
      </h2>
      {aside && <span className={cn('text-[1vw]', DIM)}>{aside}</span>}
    </div>
  )
}

function Fixture({ match }: { match: BoardCourtMatch }) {
  return (
    <>
      {match.teamA} <span className="font-normal text-frost/60">v</span> {match.teamB}
    </>
  )
}

function CourtRow({ court }: { court: BoardCourt }) {
  const { current, next } = court
  return (
    <li className="flex min-h-0 flex-1 items-center gap-[1vw] border-t border-white/10 py-[0.6vh] first:border-t-0">
      <span
        className={cn(
          'flex h-[4.2vw] w-[4.2vw] shrink-0 flex-col items-center justify-center rounded-[0.6vw] font-[family-name:var(--font-heading)] font-extrabold leading-none',
          current ? 'bg-[var(--color-brand-gold)] text-[var(--color-plum)]' : 'bg-white/10 text-frost/70'
        )}
      >
        <span className="text-[0.75vw] uppercase tracking-wide">Court</span>
        <span className="text-[2vw]">{court.court.replace(/^court\s*/i, '')}</span>
      </span>
      <div className="min-w-0 flex-1">
        {current ? (
          <>
            <p className="truncate text-[1.35vw] font-bold leading-tight">{current.teamA}</p>
            <p className="truncate text-[1.35vw] font-bold leading-tight">
              <span className="font-normal text-frost/60">v</span> {current.teamB}
            </p>
            <p className={cn('truncate text-[0.95vw] leading-snug', DIM)}>
              {current.inPlay ? (
                <span className="font-bold text-[var(--color-brand-pink)]">In play</span>
              ) : (
                (current.time ?? 'Time TBC')
              )}
              {current.divisionLabel && <> &middot; {current.divisionLabel}</>}
              {current.umpire && <> &middot; Umpire: {current.umpire}</>}
            </p>
            {next && (
              <p className="truncate text-[0.9vw] leading-snug text-frost/80">
                <span className={cn('font-bold uppercase tracking-wide', GOLD)}>Next</span>{' '}
                {next.time && <>{next.time} </>}
                <Fixture match={next} />
              </p>
            )}
          </>
        ) : (
          <p className={cn('text-[1.2vw]', DIM)}>No more matches on this court</p>
        )}
      </div>
    </li>
  )
}

function StandingsScene({ standings }: { standings: readonly BoardStandings[] }) {
  return (
    <div className={cn('grid h-full gap-[1.5vw]', standings.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
      {standings.map((division) => (
        <div key={division.division} className="flex min-h-0 flex-col">
          <PanelTitle aside={`Top ${division.qualifyingPlaces} go through`}>{division.divisionLabel}</PanelTitle>
          <div className={cn('grid grid-cols-[1.8vw_minmax(0,1fr)_3.6vw_3vw_6.9vw] gap-x-[0.6vw] pb-[0.6vh] text-[0.85vw] uppercase tracking-wider', DIM)}>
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
                  'grid min-h-0 flex-1 grid-cols-[1.8vw_minmax(0,1fr)_3.6vw_3vw_6.9vw] items-center gap-x-[0.6vw] border-t border-white/10 text-[1.15vw]',
                  row.qualifying && 'bg-[var(--color-brand-gold)]/10',
                  // The line between the last pair through and the first pair out.
                  row.rank === division.qualifyingPlaces + 1 && 'border-t-2 border-dashed border-t-[var(--color-brand-gold)]/70'
                )}
              >
                <span className={cn('pl-[0.3vw] font-extrabold tabular-nums', row.qualifying ? GOLD : 'text-frost/70')}>
                  {row.rank}
                </span>
                <span className="flex min-w-0 items-center gap-[0.5vw]">
                  <span className="truncate font-semibold">{row.name}</span>
                  {row.streak >= 3 && (
                    <>
                      <SparkleIcon className="h-[1.1vw] w-[1.1vw] shrink-0 text-[var(--color-brand-pink)]" aria-hidden="true" />
                      <span className="sr-only">{row.streak} wins in a row</span>
                    </>
                  )}
                </span>
                <span className="text-center font-bold tabular-nums">
                  {row.wins}&ndash;{row.losses}
                </span>
                <span className="text-right tabular-nums">{row.pointDiff > 0 ? `+${row.pointDiff}` : row.pointDiff}</span>
                <span className="flex justify-end gap-[0.25vw] pr-[0.3vw]">
                  {row.form.map((result, i) => (
                    <span
                      key={i}
                      className={cn(
                        'flex h-[1.15vw] w-[1.15vw] items-center justify-center rounded-[0.25vw] text-[0.75vw] font-extrabold',
                        result === 'W'
                          ? 'bg-[var(--color-brand-mint)] text-[var(--color-plum)]'
                          : 'bg-white/15 text-frost/80'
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
      ))}
    </div>
  )
}

function ResultsScene({ results }: { results: readonly BoardResult[] }) {
  return (
    <div className="flex h-full flex-col">
      <PanelTitle aside="Newest first">Latest results</PanelTitle>
      <ol className="grid min-h-0 flex-1 grid-flow-col grid-cols-2 grid-rows-6 gap-x-[1.5vw]">
        {results.map((result) => (
          <li key={result.id} className="flex min-h-0 items-center gap-[1vw] border-t border-white/10">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.35vw] font-bold leading-tight">{result.winner}</span>
              <span className={cn('block truncate text-[1vw] leading-tight', DIM)}>
                beat {result.loser}
                {result.note && <> &middot; {result.note}</>}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-[family-name:var(--font-heading)] text-[1.7vw] font-extrabold leading-none tabular-nums">
                <span className="text-[var(--color-brand-mint)]">{result.winnerScore}</span>
                <span className="text-frost/60">&ndash;</span>
                {result.loserScore}
              </span>
              <span className={cn('block text-[0.8vw]', DIM)}>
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
      <ul className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-[1vw]">
        {records.map((record) => (
          <li key={record.key} className="flex min-h-0 flex-col justify-center rounded-[0.8vw] border border-white/10 bg-white/[0.06] px-[1.2vw] py-[1vh]">
            <span className={cn('text-[1vw] font-bold uppercase tracking-wider', GOLD)}>{record.title}</span>
            <span className="mt-[0.6vh] font-[family-name:var(--font-heading)] text-[1.9vw] font-extrabold leading-tight">
              {record.holder}
            </span>
            <span className="mt-[0.6vh] text-[1.15vw] text-frost/80">{record.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function KnockoutScene({ knockout }: { knockout: readonly BoardKnockout[] }) {
  const projected = knockout.some((k) => !k.confirmed)
  return (
    <div className="flex h-full flex-col">
      <PanelTitle aside={projected ? 'Changes as results come in' : undefined}>
        {projected ? 'Semi-finals if the round robin ended now' : 'Finals'}
      </PanelTitle>
      <div className={cn('grid min-h-0 flex-1 gap-[1.5vw]', knockout.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
        {knockout.map((division) => (
          <div key={division.division} className="flex min-h-0 flex-col gap-[1vh]">
            <p className="text-[1.3vw] font-bold">{division.divisionLabel}</p>
            {division.champion && (
              <p className="flex items-center gap-[0.6vw] rounded-[0.8vw] bg-[var(--color-brand-gold)] px-[1vw] py-[1vh] text-[1.5vw] font-extrabold text-[var(--color-plum)]">
                <TrophyIcon className="h-[1.8vw] w-[1.8vw]" /> Champions: {division.champion}
              </p>
            )}
            {division.matches.map((match) => (
              <div key={match.label} className="flex min-h-0 flex-1 flex-col justify-center rounded-[0.8vw] border border-white/10 bg-white/[0.06] px-[1vw]">
                <span className={cn('text-[0.9vw] font-bold uppercase tracking-wider', GOLD)}>{match.label}</span>
                {(['A', 'B'] as const).map((side) => {
                  const won = match.winner === side
                  const score = side === 'A' ? match.scoreA : match.scoreB
                  return (
                    <span key={side} className="flex items-baseline justify-between gap-[1vw] text-[1.45vw] leading-snug">
                      <span className={cn('truncate', won ? 'font-extrabold text-[var(--color-brand-mint)]' : 'font-semibold')}>
                        {side === 'A' ? match.teamA : match.teamB}
                      </span>
                      {score != null && <span className="font-extrabold tabular-nums">{score}</span>}
                    </span>
                  )
                })}
              </div>
            ))}
            {division.firstOut && (
              <p className={cn('text-[1vw]', DIM)}>First pair outside the places: {division.firstOut}</p>
            )}
          </div>
        ))}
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
    if (board.knockout.length > 0) list.push('knockout')
    if (board.records.length > 0) list.push('records')
    return list
  }, [board.results.length, board.knockout.length, board.records.length])

  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (fixedScene || scenes.length <= 1) return
    const id = setInterval(() => setIndex((i) => i + 1), SCENE_MS)
    return () => clearInterval(id)
  }, [fixedScene, scenes.length])
  const scene = fixedScene && scenes.includes(fixedScene) ? fixedScene : scenes[index % scenes.length]

  const { played, total } = board.progress
  const percent = total > 0 ? Math.round((played / total) * 100) : 0

  return (
    <main className="grid h-full w-full grid-rows-[auto_minmax(0,1fr)_auto] gap-[1.6vh] bg-gradient-to-br from-[#1c0f2e] via-[#2a1745] to-[#3a1f4d] px-[2vw] py-[2vh] text-frost">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-[2vw]">
        <div className="flex min-w-0 items-center gap-[1vw]">
          <ShuttlecockIcon className="h-[3.4vw] w-[3.4vw] shrink-0 text-[var(--color-brand-gold)]" />
          <div className="min-w-0">
            {/* Inline colour: globals.css has an unlayered `h1 { color }` that beats utilities. */}
            <h1
              className="truncate font-[family-name:var(--font-heading)] text-[2vw] font-extrabold leading-tight"
              style={{ color: 'var(--color-frost)' }}
            >
              Sunday Smashers
            </h1>
            <p className={cn('truncate text-[1vw]', DIM)}>Christmas Mini Tournament &middot; {dateLabel}</p>
          </div>
        </div>

        <div className="w-[30vw] text-center">
          <p className="font-[family-name:var(--font-heading)] text-[1.7vw] font-extrabold leading-tight">
            {board.roundLabel}
            {board.roundTime && <span className={cn('ml-[0.6vw] text-[1.2vw] font-semibold', DIM)}>{board.roundTime}</span>}
          </p>
          <div
            role="progressbar"
            aria-label="Matches played"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={played}
            className="mt-[0.6vh] h-[1vh] overflow-hidden rounded-full bg-white/15"
          >
            <div className="h-full rounded-full bg-[var(--color-brand-gold)]" style={{ width: `${percent}%` }} />
          </div>
          <p className={cn('mt-[0.4vh] text-[0.95vw]', DIM)}>
            {played} of {total} matches played
          </p>
        </div>

        <div className="text-right">
          <Clock />
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-[33%_minmax(0,1fr)] gap-[1.5vw]">
        <section aria-label="Courts" className={cn(PANEL, 'flex min-h-0 flex-col px-[1.2vw] py-[1.4vh]')}>
          <PanelTitle aside="From results handed in">On court</PanelTitle>
          {board.courts.length === 0 ? (
            <p className={cn('text-[1.2vw]', DIM)}>Courts appear here once the schedule is published.</p>
          ) : (
            <ul className="flex min-h-0 flex-1 flex-col">
              {board.courts.map((court) => (
                <CourtRow key={court.court} court={court} />
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Tournament statistics" className={cn(PANEL, 'min-h-0 px-[1.4vw] py-[1.4vh]')}>
          <div key={scene} className="animate-fade-in h-full">
            {scene === 'standings' && <StandingsScene standings={board.standings} />}
            {scene === 'results' && <ResultsScene results={board.results} />}
            {scene === 'records' && <RecordsScene records={board.records} />}
            {scene === 'knockout' && <KnockoutScene knockout={board.knockout} />}
          </div>
        </section>
      </div>

      <footer className="flex items-center gap-[2vw] text-[1.05vw]">
        <p className="min-w-0 flex-1 truncate text-frost/80">
          <span className={cn('font-bold uppercase tracking-wide', GOLD)}>Umpires</span> Collect your result slip before the
          match. Hand it to the reception desk straight after.
        </p>
        <p className={cn('flex shrink-0 items-center gap-[0.4vw]', DIM)}>
          <SparkleIcon className="h-[1vw] w-[1vw] text-[var(--color-brand-pink)]" aria-hidden="true" /> 3 or more wins in a row
        </p>
        <div className="flex shrink-0 gap-[0.4vw]" aria-hidden="true">
          {scenes.map((key) => (
            <span
              key={key}
              className={cn('h-[0.8vh] rounded-full', key === scene ? 'w-[2vw] bg-[var(--color-brand-gold)]' : 'w-[0.8vh] bg-white/25')}
            />
          ))}
        </div>
      </footer>
    </main>
  )
}
