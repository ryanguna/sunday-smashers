import type { ReactNode } from 'react'
import {
  showsScore,
  statusLabel,
  teamDisplayName,
  type PublicMatch,
  type PublicMatchStatus,
  type PublicTeam,
} from '@/lib/public-data'
import { formatSlotTime } from '@/lib/results-view'
import { cn } from '@/lib/cn'
import { stageLabel } from './MatchCard'

/**
 * Shared building blocks for the public results pages: schedule, standings,
 * bracket and live.
 *
 * These pages are reference material that people scan on a phone beside a
 * court, so they use a plain reference-table layout: ruled panels, a header
 * band, tight rows and figures in tabular numerals. The festive decoration
 * stays on the landing and registration pages.
 */

export interface ResultsPageHeaderProps {
  title: string
  description?: ReactNode
  /** Short facts shown under the description, e.g. the time zone. */
  meta?: ReactNode
}

export function ResultsPageHeader({ title, description, meta }: ResultsPageHeaderProps) {
  return (
    <header className="border-b-2 border-[var(--color-ink)] pb-3">
      <h1 className="text-2xl font-bold text-[var(--color-plum)] sm:text-3xl">{title}</h1>
      {description && (
        <p className="mt-2 max-w-3xl text-sm text-[var(--color-ink-soft)]">{description}</p>
      )}
      {meta && <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{meta}</p>}
    </header>
  )
}

export interface PanelProps {
  title: ReactNode
  /** Heading id, so the surrounding `<section>` can point at it. */
  titleId?: string
  /** Right-aligned note in the header band, e.g. a match count. */
  aside?: ReactNode
  children: ReactNode
  className?: string
}

/** A ruled box with a header band — the unit every results table sits in. */
export function Panel({ title, titleId, aside, children, className }: PanelProps) {
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'min-w-0 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white',
        className
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-[var(--color-brand-lilac)] bg-[var(--color-brand-lilac-light)] px-3 py-2">
        <h2 id={titleId} className="text-base font-bold text-[var(--color-plum)]">
          {title}
        </h2>
        {aside && <span className="text-xs font-semibold text-[var(--color-ink-soft)]">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

const STATUS_TONE: Record<PublicMatchStatus, string> = {
  scheduled: 'text-[var(--color-ink-muted)]',
  in_progress: 'bg-[var(--color-brand-pink-light)] text-[var(--color-brand-pink-dark)]',
  completed: 'text-[var(--color-ink-soft)]',
  retired: 'bg-[var(--color-warn-bg)] text-[var(--color-warn)]',
  walkover: 'bg-[var(--color-warn-bg)] text-[var(--color-warn)]',
  forfeited: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
}

export function StatusTag({ status, disputed }: { status: PublicMatchStatus; disputed?: boolean }) {
  return (
    <span
      className={cn(
        'inline-block rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide',
        disputed ? 'bg-[var(--color-warn-bg)] text-[var(--color-warn)]' : STATUS_TONE[status]
      )}
    >
      {disputed ? 'Under review' : statusLabel(status)}
    </span>
  )
}

function TeamCell({
  team,
  source,
  winner,
  forfeited,
  align,
}: {
  team: PublicTeam | null
  source: string | null
  winner: boolean
  forfeited: boolean
  align: 'left' | 'right'
}) {
  return (
    <div className={cn('min-w-0', align === 'right' ? 'text-right' : 'text-left')}>
      <p
        className={cn(
          'break-words text-sm leading-tight',
          winner ? 'font-bold text-[var(--color-plum)]' : 'font-semibold text-[var(--color-ink)]',
          !team && 'font-normal italic text-[var(--color-ink-muted)]'
        )}
      >
        {teamDisplayName(team, source)}
      </p>
      {team && team.players.length > 0 && (
        <p className="break-words text-[11px] leading-tight text-[var(--color-ink-muted)]">
          {team.players.map((p) => p.name).join(' / ')}
        </p>
      )}
      {forfeited && (
        <p className="text-[11px] font-semibold text-[var(--color-danger)]">Forfeited</p>
      )}
    </div>
  )
}

function ScoreCell({ match }: { match: PublicMatch }) {
  if (!showsScore(match.status)) {
    return (
      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
        vs
      </span>
    )
  }
  const aWon = match.winnerTeamId != null && match.winnerTeamId === match.teamA?.id
  const bWon = match.winnerTeamId != null && match.winnerTeamId === match.teamB?.id
  return (
    <span className="inline-flex items-baseline gap-1 rounded-[4px] border border-[var(--color-line)] bg-[var(--color-frost-100)] px-2 py-0.5 text-sm tabular-nums text-[var(--color-ink)]">
      <span className={cn(aWon && 'font-bold text-[var(--color-success)]')}>{match.scoreA}</span>
      <span aria-hidden="true" className="text-[var(--color-ink-muted)]">
        :
      </span>
      <span className="sr-only">to</span>
      <span className={cn(bWon && 'font-bold text-[var(--color-success)]')}>{match.scoreB}</span>
    </span>
  )
}

const DUTY_LABEL = {
  umpire_scorer: 'Umpire',
  scoresheet: 'Scoresheet',
  line_judge: 'Line judges',
} as const

/** "Umpire: A · Scoresheet: B · Line judges: C, D", skipping empty seats. */
function officialsLine(match: PublicMatch): string | null {
  const parts: string[] = []
  for (const role of ['umpire_scorer', 'scoresheet', 'line_judge'] as const) {
    const names = match.duties.filter((d) => d.role === role && d.playerName).map((d) => d.playerName)
    if (names.length > 0) parts.push(`${DUTY_LABEL[role]}: ${names.join(', ')}`)
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

export interface MatchTableProps {
  matches: readonly PublicMatch[]
  /**
   * What the first column says. A table already grouped by time leads with
   * the court; one grouped by court (or by division) leads with the time.
   */
  lead: 'court' | 'time' | 'court-and-time'
  /** Show the duty roster under each match. On by default. */
  showOfficials?: boolean
  /** Accessible name for the list. */
  label: string
}

function leadText(match: PublicMatch, lead: MatchTableProps['lead']): { main: string; sub: string } {
  const court = match.court ?? 'Court TBC'
  const time = formatSlotTime(match.slotStartsAt)
  const knockout = match.stage !== 'elims'
  // A slot's label is the organiser's own name for it ("Round robin 3"). When
  // there is no clock time to show, the label is the best "when" there is.
  const round = knockout ? stageLabel(match.stage) : match.slotLabel
  if (lead === 'court') return { main: court, sub: knockout ? stageLabel(match.stage) : '' }
  if (lead === 'time') {
    return time ? { main: time, sub: round ?? '' } : { main: round ?? 'Time TBC', sub: '' }
  }
  return { main: court, sub: [time, round].filter(Boolean).join(' \u00b7 ') }
}

/**
 * A ruled list of matches: lead column, pair, score, pair, status.
 *
 * It is a list laid out on a grid rather than a `<table>`, because on a phone
 * each match folds to two lines (where and when, then pair, score, pair) and a
 * real table cannot do that without scrolling sideways.
 */
export function MatchTable({ matches, lead, showOfficials = true, label }: MatchTableProps) {
  return (
    <ul aria-label={label} className="divide-y divide-[var(--color-line)]">
      {matches.map((match) => {
        const where = leadText(match, lead)
        const officials = showOfficials ? officialsLine(match) : null
        const isLive = match.status === 'in_progress'
        const aId = match.teamA?.id
        const bId = match.teamB?.id
        return (
          <li
            key={match.id}
            className={cn(
              'grid grid-cols-[1fr_auto_1fr] items-center gap-x-2 gap-y-1 border-l-4 border-l-transparent px-3 py-2 sm:grid-cols-[7.5rem_1fr_auto_1fr_6.5rem] sm:gap-x-3',
              isLive && 'border-l-[var(--color-brand-pink-dark)] bg-[var(--color-brand-pink-light)]/25'
            )}
          >
            <div className="col-span-2 row-start-1 min-w-0 sm:col-span-1 sm:col-start-1">
              <p className="text-xs font-bold text-[var(--color-plum)] sm:text-sm">{where.main}</p>
              {where.sub && (
                <p className="text-[11px] leading-tight text-[var(--color-ink-muted)]">{where.sub}</p>
              )}
            </div>
            <div className="col-start-3 row-start-1 justify-self-end sm:col-start-5">
              <StatusTag status={match.status} disputed={match.resultDisputed} />
            </div>
            <div className="col-start-1 row-start-2 sm:col-start-2 sm:row-start-1">
              <TeamCell
                team={match.teamA}
                source={match.sourceA}
                winner={match.winnerTeamId != null && match.winnerTeamId === aId}
                forfeited={match.forfeitedBy != null && match.forfeitedBy === aId}
                align="right"
              />
            </div>
            <div className="col-start-2 row-start-2 text-center sm:col-start-3 sm:row-start-1">
              <ScoreCell match={match} />
            </div>
            <div className="col-start-3 row-start-2 sm:col-start-4 sm:row-start-1">
              <TeamCell
                team={match.teamB}
                source={match.sourceB}
                winner={match.winnerTeamId != null && match.winnerTeamId === bId}
                forfeited={match.forfeitedBy != null && match.forfeitedBy === bId}
                align="left"
              />
            </div>
            {officials && (
              <p className="col-span-full row-start-3 text-center text-[11px] leading-snug text-[var(--color-ink-muted)] sm:col-span-3 sm:col-start-2 sm:row-start-2">
                {officials}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** A plain bordered notice for "nothing to show yet". */
export function EmptyNotice({ title, description }: { title: string; description?: string }) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white px-4 py-8 text-center">
      <p className="font-bold text-[var(--color-plum)]">{title}</p>
      {description && <p className="mt-1 text-sm text-[var(--color-ink-soft)]">{description}</p>}
    </div>
  )
}

/** Square segmented control used for the division filter and view switch. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  /** `null` when nothing is chosen yet. */
  value: T | null
  onChange: (value: T) => void
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white sm:inline-flex sm:w-auto sm:self-start"
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex-1 border-r border-[var(--color-brand-lilac)] px-2 py-1.5 text-[13px] font-semibold transition-colors last:border-r-0 sm:flex-none sm:px-3 sm:text-sm',
              selected
                ? 'bg-[var(--color-ink)] text-white'
                : 'text-[var(--color-ink-soft)] hover:bg-[var(--color-brand-lilac-light)]'
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
