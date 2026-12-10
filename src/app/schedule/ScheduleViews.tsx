import { StatusTag } from '@/components/results'
import { showsScore, teamDisplayName, type PublicMatch } from '@/lib/public-data'
import {
  formatSlotTime,
  groupMatchesBySlot,
  type ItineraryItem,
  type ScheduleGrid,
  type SchedulePair,
  type SlotGroup,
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
  /** Every match, so a round the pair sits out can be shown as a break. */
  matches: readonly PublicMatch[]
  divisionNames: Record<string, string>
  /** Include the matches each pair officiates, and their breaks, not just the ones they play. */
  showDuties: boolean
  gridClassName: string
  cardClassName: string
}

type PairRow =
  | { kind: 'play' | 'officiate'; key: string; time: string; item: ItineraryItem }
  | { kind: 'break'; key: string; time: string }

const TAG_BASE =
  'inline-block w-[3.9rem] rounded-full border px-1 py-0.5 text-center text-[10px] font-extrabold uppercase leading-none tracking-wider'
const TAG: Record<PairRow['kind'], { label: string; className: string }> = {
  play: { label: 'Play', className: 'border-[var(--color-brand-pink-dark)] bg-[var(--color-brand-pink-dark)] text-white' },
  officiate: { label: 'Duty', className: 'border-[var(--color-brand-lilac-dark)] bg-white text-[var(--color-brand-lilac-dark)]' },
  break: { label: 'Break', className: 'border-[var(--color-success)] bg-white text-[var(--color-success)]' },
}

/**
 * The tag for a duty row names the job, so the row needs no sentence:
 * "Sam: Umpire", "Jo: Scoresheet" is the chair; "Sam: Line judge" is lines.
 */
function dutyTag(duties: readonly string[]): string {
  const lines = duties.map((duty) => /line judge/i.test(duty))
  if (lines.length === 0) return 'Duty'
  if (lines.every(Boolean)) return 'Lines'
  if (lines.some(Boolean)) return 'Duty'
  return 'Umpire'
}

/**
 * One pair's day as rows in round order. A round of their division that falls
 * between their first and last entry, with nothing for them in it, is a break.
 */
function pairRows(items: readonly ItineraryItem[], rounds: readonly SlotGroup[], showDuties: boolean): PairRow[] {
  const byMatch = new Map(items.map((item) => [item.match.id, item]))
  const rows: PairRow[] = []
  let pendingBreaks: PairRow[] = []
  for (const round of rounds) {
    const time = round.time ?? round.label ?? 'TBC'
    const mine = round.matches.flatMap((match) => byMatch.get(match.id) ?? [])
    if (mine.length === 0) {
      // Held back until a later entry proves this is a gap, not the end of their day.
      if (rows.length > 0 && round.key !== 'unscheduled') pendingBreaks.push({ kind: 'break', key: round.key, time })
      continue
    }
    rows.push(...pendingBreaks)
    pendingBreaks = []
    for (const item of mine) rows.push({ kind: item.kind, key: item.match.id, time, item })
  }
  return showDuties ? rows : rows.filter((row) => row.kind === 'play')
}

/**
 * Every pair's day, one card each: the list to print and pin up, so a player
 * finds their own name and reads down.
 *
 * Each row starts with a tag that says what the pair is doing in that round.
 * Games are bold, duties are quiet, and breaks are spelt out, so the three can
 * be told apart at a glance and in black and white.
 */
export function PairsView({ pairs, matches, divisionNames, showDuties, gridClassName, cardClassName }: PairsViewProps) {
  const roundsByDivision = new Map<string, SlotGroup[]>()
  const roundsFor = (division: string) => {
    let rounds = roundsByDivision.get(division)
    if (!rounds) {
      rounds = groupMatchesBySlot(matches.filter((match) => match.division === division))
      roundsByDivision.set(division, rounds)
    }
    return rounds
  }

  return (
    <div className="flex flex-col gap-3">
      {showDuties && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--color-ink-soft)]">
          <span className="flex items-center gap-1.5">
            <span className={cn(TAG_BASE, TAG.play.className)}>Play</span> your game
          </span>
          <span className="flex items-center gap-1.5">
            <span className={cn(TAG_BASE, TAG.officiate.className)}>Umpire</span>
            <span className={cn(TAG_BASE, TAG.officiate.className)}>Lines</span> you officiate that game
          </span>
          <span className="flex items-center gap-1.5">
            <span className={cn(TAG_BASE, TAG.break.className)}>Break</span> nothing on
          </span>
        </p>
      )}
      <div className={gridClassName}>
        {pairs.map(({ pair, items }) => {
          const rows = pairRows(items, roundsFor(pair.division), showDuties)
          const count = (kind: PairRow['kind']) => rows.filter((row) => row.kind === kind).length
          const summary = [
            `${count('play')} ${count('play') === 1 ? 'game' : 'games'}`,
            showDuties && `${count('officiate')} ${count('officiate') === 1 ? 'duty' : 'duties'}`,
            showDuties && `${count('break')} ${count('break') === 1 ? 'break' : 'breaks'}`,
          ].filter(Boolean)
          return (
            <section
              key={pair.id}
              aria-label={`${pair.name} schedule`}
              className={cn(
                'overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white',
                cardClassName,
              )}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-[var(--color-brand-lilac)] bg-[var(--color-brand-lilac-light)] px-3 py-2">
                <h2 className="text-lg font-extrabold leading-tight text-[var(--color-plum)]">{pair.name}</h2>
                <p className="text-xs font-semibold text-[var(--color-ink-soft)]">
                  {[divisionNames[pair.division], ...summary].filter(Boolean).join(' \u00b7 ')}
                </p>
              </div>
              <table className="w-full table-fixed border-collapse text-sm">
                <colgroup>
                  <col className="w-[4.6rem] sm:w-[5.2rem]" />
                  <col className="w-[4.6rem]" />
                  <col className="w-[3.9rem] sm:w-[4.4rem]" />
                  <col />
                </colgroup>
                <thead className="sr-only">
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">What</th>
                    <th scope="col">Court</th>
                    <th scope="col">Match</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const tag = TAG[row.kind]
                    const match = row.kind === 'break' ? null : row.item.match
                    return (
                      <tr key={row.key} className="border-b border-[var(--color-line)] align-baseline last:border-b-0">
                        <td
                          className={cn(
                            'whitespace-nowrap py-1.5 pl-3 pr-1 tabular-nums',
                            row.kind === 'play' ? 'font-extrabold text-[var(--color-plum)]' : 'text-[var(--color-ink-muted)]',
                          )}
                        >
                          {row.time}
                        </td>
                        <td className="px-1 py-1.5">
                          <span className={cn(TAG_BASE, tag.className)}>
                            {row.kind === 'officiate' ? dutyTag(row.item.duties) : tag.label}
                          </span>
                        </td>
                        {row.kind === 'break' || !match ? (
                          <td colSpan={2} className="px-2 py-1.5 text-[var(--color-ink-muted)]">
                            Rest
                          </td>
                        ) : (
                          <>
                            <td
                              className={cn(
                                'whitespace-nowrap px-1 py-1.5',
                                row.kind === 'play' ? 'font-extrabold text-[var(--color-plum)]' : 'text-[var(--color-ink-muted)]',
                              )}
                            >
                              {match.court ?? 'Court TBC'}
                            </td>
                            <td className="px-2 py-1.5 sm:truncate print:truncate">
                              {row.kind === 'play' ? (
                                <span className="text-[15px] font-bold text-[var(--color-ink)]">
                                  <span className="font-normal text-[var(--color-ink-muted)]">vs</span> {row.item.opponent}
                                  {showsScore(match.status) && (
                                    <span className="ml-2 text-sm font-normal tabular-nums text-[var(--color-ink-soft)]">
                                      {match.teamA?.id === pair.id
                                        ? `${match.scoreA}\u2013${match.scoreB}`
                                        : `${match.scoreB}\u2013${match.scoreA}`}
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-[13px] text-[var(--color-ink-muted)]">
                                  {teamDisplayName(match.teamA, match.sourceA)} v {teamDisplayName(match.teamB, match.sourceB)}
                                </span>
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>
          )
        })}
      </div>
    </div>
  )
}
