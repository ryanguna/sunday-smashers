'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { Badge, Button } from '@/components/ui'
import { cn } from '@/lib/cn'
import { MATCH_DAY_PLANS, PLAN_KEYS, planRoundTimes, type PlanKey } from '@/lib/match-day-plan'
import { formatSlotTime } from '@/lib/results-view'
import { switchMatchDayPlanAction } from '@/app/admin/schedule/actions'

/**
 * The Plan A / Plan B switch.
 *
 * Two steps on purpose: choosing a plan only opens a confirmation, because
 * the change is live for every player's phone and the hall TV within seconds.
 * It is still cheap to undo, so the confirmation is one button, not a typed
 * phrase.
 */
export function MatchDayPlanCard({
  active,
  rounds,
  day,
  resultsRecorded,
}: {
  active: PlanKey | null
  rounds: number
  /** Any instant on the tournament day. */
  day: string
  resultsRecorded: number
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [choosing, setChoosing] = useState<PlanKey | null>(null)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  // The plan just chosen here. The server copy can lag a moment behind the
  // switch, and a card still marking the old plan as in use reads as a failure.
  const [switchedTo, setSwitchedTo] = useState<PlanKey | null>(null)
  const current = switchedTo ?? active

  function confirm(plan: PlanKey) {
    startTransition(async () => {
      const outcome = await switchMatchDayPlanAction(plan)
      setResult(outcome)
      setChoosing(null)
      if (outcome.ok) {
        setSwitchedTo(plan)
        router.refresh()
      }
    })
  }

  return (
    <section
      aria-labelledby="match-day-plan-heading"
      className="mb-5 rounded-[var(--radius-md)] border border-[var(--color-brand-lilac)] bg-white p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="match-day-plan-heading" className="text-lg font-bold text-[var(--color-plum)]">
          Match day plan
        </h2>
        <p className="text-sm text-[var(--color-ink-soft)]">
          Same line-up, courts, officials and scoring. Only the clock changes.
        </p>
      </div>

      {current === null && (
        <p className="mt-2 rounded-[var(--radius-sm)] bg-[var(--color-warn-bg)] px-3 py-2 text-sm text-[var(--color-warn)]">
          The round times match neither plan, so someone has edited them by hand. Choosing a plan below
          replaces those times.
        </p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {PLAN_KEYS.map((key) => {
          const plan = MATCH_DAY_PLANS[key]
          const times = planRoundTimes(key, day, rounds)
          const isActive = current === key
          return (
            <div
              key={key}
              className={cn(
                'flex flex-col gap-2 rounded-[var(--radius-md)] border p-3',
                isActive
                  ? 'border-[var(--color-success)] bg-[var(--color-success-bg)]'
                  : 'border-[var(--color-brand-lilac)] bg-[var(--color-frost-100)]',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-base font-extrabold text-[var(--color-ink)]">{plan.label}</p>
                {isActive && <Badge status="approved">In use now</Badge>}
              </div>
              <p className="text-sm text-[var(--color-ink-soft)]">{plan.blurb}</p>
              <dl className="grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">First game</dt>
                  <dd className="font-bold">{formatSlotTime(times[0]?.startsAt) ?? 'TBC'}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">Each round</dt>
                  <dd className="font-bold">{plan.roundMinutes} min</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">Last round ends</dt>
                  <dd className="font-bold">{formatSlotTime(times[times.length - 1]?.endsAt) ?? 'TBC'}</dd>
                </div>
              </dl>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {!isActive && (
                  <Button size="sm" onClick={() => setChoosing(key)} disabled={pending || choosing === key}>
                    Switch to {plan.label}
                  </Button>
                )}
                <a
                  href={`/court-sheets?plan=${key}`}
                  className="text-sm font-semibold text-[var(--color-brand-lilac-dark)] underline"
                >
                  Print {plan.label} paperwork
                </a>
              </div>
            </div>
          )
        })}
      </div>

      {choosing && (
        <div
          role="alertdialog"
          aria-labelledby="plan-confirm-heading"
          className="mt-3 rounded-[var(--radius-md)] bg-[var(--color-warn-bg)] p-3 text-sm text-[var(--color-plum)]"
        >
          <p id="plan-confirm-heading" className="font-bold">
            Move all {rounds} rounds to {MATCH_DAY_PLANS[choosing].label}?
          </p>
          <ul className="mt-1 list-disc pl-5">
            <li>The public schedule, the hall TV and court sheets change within about 30 seconds.</li>
            <li>Matches keep their court, officials and any result already entered.</li>
            <li>Paper already on the walls will show the old times.</li>
            {resultsRecorded > 0 && (
              <li>
                {resultsRecorded} {resultsRecorded === 1 ? 'result has' : 'results have'} already been entered,
                so play has started. Later rounds will show new times.
              </li>
            )}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" loading={pending} onClick={() => confirm(choosing)}>
              Yes, switch to {MATCH_DAY_PLANS[choosing].label}
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setChoosing(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {result && (
        <p
          role="status"
          className={cn(
            'mt-3 rounded-[var(--radius-sm)] px-3 py-2 text-sm',
            result.ok
              ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
              : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
          )}
        >
          {result.message}
        </p>
      )}
    </section>
  )
}
