'use client'

import { cn } from '@/lib/cn'
import { BaubleIcon, HollyIcon, SparkleIcon } from '@/components/icons'
import { humaniseConflictText, type AdminConflict, type ConflictTone } from '@/lib/schedule-admin'

/**
 * The always-visible conflict rail. Hard conflicts (a pair in two places, a
 * double-booked court, someone playing and officiating at once) are never
 * collapsed away — an admin re-jigging the schedule mid-tournament has to
 * see them without hunting.
 */

const toneClasses: Record<ConflictTone, string> = {
  danger: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
  warn: 'bg-[var(--color-warn-bg)] text-[var(--color-warn)]',
  info: 'bg-[var(--color-info-bg)] text-[var(--color-info)]',
}

const toneIcon: Record<ConflictTone, typeof HollyIcon> = {
  danger: BaubleIcon,
  warn: HollyIcon,
  info: SparkleIcon,
}

export function ConflictRail({
  conflicts,
  emptyMessage = 'Not a single clash. The schedule is as neat as a wrapped present. 🎁',
  onFocusMatch,
  names = {},
  slotLabels = {},
  max = 12,
}: {
  conflicts: AdminConflict[]
  emptyMessage?: string
  onFocusMatch?: (matchId: string) => void
  /** Team and player id → display name, for readable messages. */
  names?: Record<string, string>
  /** Slot index → clock label. */
  slotLabels?: Record<number, string>
  max?: number
}) {
  if (conflicts.length === 0) {
    return (
      <div className="rounded-[var(--radius-md)] bg-[var(--color-success-bg)] p-3.5 text-sm font-semibold text-[var(--color-success)]">
        <SparkleIcon size={16} className="mr-1.5 inline align-[-3px]" aria-hidden="true" />
        {emptyMessage}
      </div>
    )
  }

  // "No breather" is true of most pairs in a packed round robin. Listed in
  // full it buries the clashes that actually stop a match being played.
  const routine = conflicts.filter((c) => c.type === 'insufficient_rest')
  const urgent = conflicts.filter((c) => c.type !== 'insufficient_rest')
  const shown = urgent.slice(0, max)

  return (
    <ul className="flex flex-col gap-2" aria-live="polite">
      {shown.map((conflict) => {
        const Icon = toneIcon[conflict.tone]
        return (
          <li
            key={conflict.id}
            className={cn('rounded-[var(--radius-md)] p-3', toneClasses[conflict.tone])}
          >
            <p className="flex items-center gap-1.5 font-[family-name:var(--font-heading)] text-sm font-bold">
              <Icon size={15} aria-hidden="true" className="shrink-0" />
              {conflict.title}
            </p>
            <p className="mt-0.5 text-[0.8rem]">
              {humaniseConflictText(conflict.detail, names, slotLabels)}
            </p>
            {onFocusMatch && conflict.matchIds.length > 0 && (
              <button
                type="button"
                onClick={() => onFocusMatch(conflict.matchIds[0])}
                className="mt-1.5 text-xs font-bold underline underline-offset-2"
              >
                Show me the match →
              </button>
            )}
          </li>
        )
      })}
      {urgent.length > shown.length && (
        <li className="rounded-[var(--radius-md)] bg-white/70 p-2.5 text-center text-xs font-semibold text-[var(--color-ink-muted)]">
          + {urgent.length - shown.length} more of the same kind
        </li>
      )}
      {routine.length > 0 && (
        <li className={cn('rounded-[var(--radius-md)] p-3', toneClasses.warn)}>
          <details>
            <summary className="cursor-pointer font-[family-name:var(--font-heading)] text-sm font-bold">
              {routine.length} back-to-back game{routine.length === 1 ? '' : 's'} (a pair with no round off in between)
            </summary>
            <ul className="mt-1.5 flex flex-col gap-1 text-[0.8rem]">
              {routine.map((conflict) => (
                <li key={conflict.id}>{humaniseConflictText(conflict.detail, names, slotLabels)}</li>
              ))}
            </ul>
          </details>
        </li>
      )}
    </ul>
  )
}
