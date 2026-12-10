import { StatusTag } from '@/components/results'
import { showsScore, teamDisplayName, type PublicMatch } from '@/lib/public-data'
import {
  formatSlotTime,
  type ItineraryItem,
  type ScheduleGrid,
  type SchedulePair,
} from '@/lib/results-view'
import { cn } from '@/lib/cn'

function GridCell({ match, dimmed, highlighted }: { match: PublicMatch; dimmed: boolean; highlighted: boolean }) {
  const scored = showsScore(match.status)
  const live = match.status === 'in_progress'
  const row = (side: 'A' | 'B') => {
    const team = side === 'A' ? match.teamA : match.teamB
    const source = side === 'A' ? match.sourceA : match.sourceB
    const score = side === 'A' ? match.scoreA : match.scoreB
    const won = match.winnerTeamId != null && match.winnerTeamId === team?.id
    return (
      <span className="flex items-baseline justify-between gap-1">
        <span className={cn('min-w-0 break-words', won ? 'font-bold text-[var(--color-plum)]' : 'font-semibold', !team && 'font-normal italic')}>
          {teamDisplayName(team, source)}
        </span>
        {scored && (
          <span className={cn('shrink-0 tabular-nums', won ? 'font-bold text-[var(--color-success)]' : 'text-[var(--color-ink-soft)]')}>
            {score}
          </span>
        )}
      </span>
    )
  }
  return (
    <div
      className={cn(
        'flex flex-col gap-0.5 rounded-[4px] border-l-4 border-l-transparent px-1.5 py-1 text-xs leading-tight text-[var(--color-ink)]',
        live && 'border-l-[var(--color-brand-pink-dark)] bg-[var(--color-brand-pink-light)]/40',
        highlighted && 'bg-[var(--color-brand-gold-light)] outline outline-2 outline-[var(--color-brand-gold-dark)]',
        dimmed && 'opacity-40'
      )}
    >
      {row('A')}
      {row('B')}
      {live && <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-brand-pink-dark)]">In play</span>}
    </div>
  )
}

export interface ScheduleGridViewProps {
  grid: ScheduleGrid
  /** The slot being played, if the day has started. */
  currentKey: string | null
  /** When set, matches outside this set are dimmed and those inside are marked. */
  highlightIds: ReadonlySet<string> | null
}

/** The whole day at a glance: times down the side, courts across the top. */
export function ScheduleGridView({ grid, currentKey, highlightIds }: ScheduleGridViewProps) {
  return (
    // `relative` keeps visually hidden text inside this scroller instead of
    // stretching the page sideways on a phone.
    <div className="relative overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white">
      <table className="w-full min-w-[46rem] table-fixed border-collapse">
        <caption className="sr-only">Match timetable by time slot and court</caption>
        <thead className="border-b border-[var(--color-brand-lilac)] bg-[var(--color-brand-lilac-light)]">
          <tr>
            <th scope="col" className="w-24 px-2 py-2 text-left text-xs font-bold uppercase tracking-wide text-[var(--color-ink-soft)]">
              Time
            </th>
            {grid.courts.map((court) => (
              <th key={court} scope="col" className="px-2 py-2 text-left text-sm font-bold text-[var(--color-plum)]">
                {court}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-line)]">
          {grid.rows.map((row) => {
            const current = row.key === currentKey
            return (
              <tr key={row.key} className={cn(current && 'bg-[var(--color-brand-mint-light)]/60')}>
                <th
                  scope="row"
                  className={cn(
                    'border-l-4 px-2 py-1.5 text-left align-top',
                    current ? 'border-l-[var(--color-success)]' : 'border-l-transparent'
                  )}
                >
                  <span className="block text-sm font-bold tabular-nums text-[var(--color-plum)]">
                    {row.time ?? row.label ?? 'TBC'}
                  </span>
                  {row.time && row.label && (
                    <span className="block text-[11px] font-normal leading-tight text-[var(--color-ink-muted)]">{row.label}</span>
                  )}
                  {current && (
                    <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide text-[var(--color-success)]">
                      Now
                    </span>
                  )}
                </th>
                {row.cells.map((cell, i) => (
                  <td key={grid.courts[i]} className="border-l border-[var(--color-line)] p-1 align-top">
                    {cell.length === 0 ? (
                      <span className="sr-only">No match</span>
                    ) : (
                      cell.map((match) => (
                        <GridCell
                          key={match.id}
                          match={match}
                          dimmed={highlightIds != null && !highlightIds.has(match.id)}
                          highlighted={highlightIds != null && highlightIds.has(match.id)}
                        />
                      ))
                    )}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export interface MyDayViewProps {
  pair: SchedulePair | null
  items: readonly ItineraryItem[]
}

function summary(items: readonly ItineraryItem[]): string {
  const plays = items.filter((i) => i.kind === 'play').length
  const duties = items.length - plays
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const next = items.find((i) => i.match.status === 'scheduled' || i.match.status === 'in_progress')
  const parts = [`${count(plays, 'match', 'matches')} to play, ${count(duties, 'match', 'matches')} to officiate.`]
  if (next) {
    const when = formatSlotTime(next.match.slotStartsAt) ?? next.match.slotLabel
    parts.push(
      `Next: ${next.kind === 'play' ? 'play' : 'officiate'}${when ? ` at ${when}` : ''}${next.match.court ? ` on ${next.match.court}` : ''}.`,
    )
  }
  return parts.join(' ')
}

/** One pair's day in time order: what they play and what they officiate. */
export function MyDayView({ pair, items }: MyDayViewProps) {
  if (!pair) {
    return (
      <p className="rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white px-4 py-8 text-center text-sm text-[var(--color-ink-soft)]">
        Choose your pair above to see when you play and when you officiate.
      </p>
    )
  }
  return (
    <section
      aria-labelledby="my-day-title"
      className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white"
    >
      <div className="border-b border-[var(--color-brand-lilac)] bg-[var(--color-brand-lilac-light)] px-3 py-2">
        <h2 id="my-day-title" className="text-base font-bold text-[var(--color-plum)]">
          {pair.name}
          {pair.players && (
            <span className="ml-2 text-xs font-semibold text-[var(--color-ink-soft)]">{pair.players}</span>
          )}
        </h2>
        <p className="text-xs text-[var(--color-ink-soft)]">{summary(items)}</p>
      </div>
      <ol className="divide-y divide-[var(--color-line)]">
        {items.map((item) => {
          const { match } = item
          const play = item.kind === 'play'
          const time = formatSlotTime(match.slotStartsAt) ?? match.slotLabel ?? 'TBC'
          const a = teamDisplayName(match.teamA, match.sourceA)
          const b = teamDisplayName(match.teamB, match.sourceB)
          return (
            <li
              key={match.id}
              className={cn(
                'grid grid-cols-[4.5rem_1fr_auto] items-center gap-x-3 gap-y-0.5 border-l-4 px-3 py-2',
                play ? 'border-l-[var(--color-brand-lilac-dark)]' : 'border-l-[var(--color-brand-gold-dark)] bg-[var(--color-brand-gold-light)]/40'
              )}
            >
              <div>
                <p className="text-sm font-bold tabular-nums text-[var(--color-plum)]">{time}</p>
                <p className="text-[11px] leading-tight text-[var(--color-ink-muted)]">{match.court ?? 'Court TBC'}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-ink-soft)]">
                  {play ? 'Play' : 'Officiate'}
                </p>
                {play ? (
                  <p className="break-words text-sm font-semibold text-[var(--color-ink)]">
                    v {item.opponent}
                    {showsScore(match.status) && (
                      <span className="ml-2 font-normal tabular-nums text-[var(--color-ink-soft)]">
                        {match.teamA?.id === pair.id ? `${match.scoreA}–${match.scoreB}` : `${match.scoreB}–${match.scoreA}`}
                      </span>
                    )}
                  </p>
                ) : (
                  <>
                    <p className="break-words text-sm font-semibold text-[var(--color-ink)]">{item.duties.join(' · ')}</p>
                    <p className="break-words text-[11px] leading-tight text-[var(--color-ink-muted)]">
                      {a} v {b}
                    </p>
                  </>
                )}
              </div>
              <div className="justify-self-end">
                {play && item.won != null ? (
                  <span
                    className={cn(
                      'inline-block rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide',
                      item.won
                        ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
                        : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                    )}
                  >
                    {item.won ? 'Won' : 'Lost'}
                  </span>
                ) : (
                  <StatusTag status={match.status} disputed={match.resultDisputed} />
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export interface PairsViewProps {
  pairs: readonly { pair: SchedulePair; items: readonly ItineraryItem[] }[]
  divisionNames: Record<string, string>
  /** Include the matches each pair officiates, not just the ones they play. */
  showDuties: boolean
  gridClassName: string
  cardClassName: string
}

/**
 * Every pair's day, one card each: the list to print and pin up, so a player
 * finds their own name and reads down.
 */
export function PairsView({ pairs, divisionNames, showDuties, gridClassName, cardClassName }: PairsViewProps) {
  return (
    <div className={gridClassName}>
      {pairs.map(({ pair, items }) => {
        const rows = showDuties ? items : items.filter((item) => item.kind === 'play')
        const plays = items.filter((item) => item.kind === 'play').length
        const duties = items.length - plays
        return (
          <section
            key={pair.id}
            aria-label={`${pair.name} schedule`}
            className={cn(
              'overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white',
              cardClassName,
            )}
          >
            <div className="border-b border-[var(--color-brand-lilac)] bg-[var(--color-brand-lilac-light)] px-3 py-1.5">
              <h2 className="text-base font-bold leading-tight text-[var(--color-plum)]">{pair.name}</h2>
              <p className="text-[11px] leading-tight text-[var(--color-ink-soft)]">
                {[divisionNames[pair.division], pair.players].filter(Boolean).join(' \u00b7 ')}
              </p>
              <p className="text-[11px] leading-tight text-[var(--color-ink-soft)]">
                {plays} to play{showDuties ? `, ${duties} to officiate` : ''}
              </p>
            </div>
            <table className="w-full border-collapse text-sm">
              <thead className="sr-only">
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Court</th>
                  <th scope="col">What</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => {
                  const { match } = item
                  const play = item.kind === 'play'
                  return (
                    <tr
                      key={match.id}
                      className={cn(
                        'border-b border-[var(--color-line)] last:border-b-0',
                        !play && 'bg-[var(--color-brand-gold-light)]/40',
                      )}
                    >
                      <td className="w-[4.6rem] whitespace-nowrap px-3 py-1 font-bold tabular-nums text-[var(--color-plum)]">
                        {formatSlotTime(match.slotStartsAt) ?? match.slotLabel ?? 'TBC'}
                      </td>
                      <td className="w-[4.4rem] whitespace-nowrap px-1 py-1 text-[var(--color-ink-soft)]">
                        {match.court ?? 'Court TBC'}
                      </td>
                      <td className="px-2 py-1">
                        {play ? (
                          <span className="font-semibold text-[var(--color-ink)]">
                            v {item.opponent}
                            {showsScore(match.status) && (
                              <span className="ml-2 font-normal tabular-nums text-[var(--color-ink-soft)]">
                                {match.teamA?.id === pair.id
                                  ? `${match.scoreA}\u2013${match.scoreB}`
                                  : `${match.scoreB}\u2013${match.scoreA}`}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-[var(--color-ink-soft)]">
                            <span className="font-bold">Officiate:</span>{' '}
                            {teamDisplayName(match.teamA, match.sourceA)} v {teamDisplayName(match.teamB, match.sourceB)}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        )
      })}
    </div>
  )
}
