'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { Badge, Button } from '@/components/ui'
import { cn } from '@/lib/cn'
import { MATCH_DAY_PLANS, PLAN_KEYS, planKnockoutTimes, planRoundTimes, type PlanKey } from '@/lib/match-day-plan'
import { formatSlotTime } from '@/lib/results-view'
import { PRACTICE_RESET_WORD, isTournamentDayOrLater, practiceResetAllowed } from '@/lib/practice-reset'
import { resetForPracticeAction, switchMatchDayPlanAction } from '@/app/admin/schedule/actions'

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

  // Start on the plan in use: defaulting to Plan A made it one click to reset
  // the day onto the wrong clock.
  const [resetPlan, setResetPlan] = useState<PlanKey>(active ?? 'A')
  const [resetWord, setResetWord] = useState('')
  const canReset = practiceResetAllowed(day)
  const onTheDay = isTournamentDayOrLater(day)

  function reset() {
    startTransition(async () => {
      const outcome = await resetForPracticeAction(resetPlan, resetWord)
      setResult(outcome)
      if (outcome.ok) {
        setResetWord('')
        setSwitchedTo(resetPlan)
        router.refresh()
      }
    })
  }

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
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">Semi-finals</dt>
                  <dd className="font-bold">{formatSlotTime(planKnockoutTimes(key, day).get('semi')?.startsAt) ?? 'TBC'}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">Last final ends</dt>
                  <dd className="font-bold">{formatSlotTime(planKnockoutTimes(key, day).get('final_m')?.endsAt) ?? 'TBC'}</dd>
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
            <li>The semi-finals, Battle for 3rd and Championships move with it.</li>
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

      <details className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-line)] px-3 py-2 text-sm">
        <summary className="cursor-pointer font-bold text-[var(--color-plum)]">Practice reset: start a rehearsal again</summary>
        {canReset ? (
          <div className="mt-2 flex flex-col gap-2">
            <p className="text-[var(--color-ink-soft)]">
              For rehearsals, and a last resort on the day. It clears every result, removes the knockout matches
              and the placings, and puts the round robin on the plan you pick. The line-up, courts, times and
              officials stay as they are. A match you moved by hand stays where you moved it. This cannot be undone.
            </p>
            {onTheDay && (
              <p className="font-bold text-[var(--color-danger,#b91c1c)]">
                It is tournament day. This wipes real results for every court. To fix one wrong result, use
                Correct on that match in Admin, Matches. Only reset if the director says so.
              </p>
            )}
            {resultsRecorded > 0 && (
              <p className="font-semibold text-[var(--color-warn)]">
                {resultsRecorded} round-robin {resultsRecorded === 1 ? 'result' : 'results'} will be cleared.
              </p>
            )}
            <fieldset className="flex flex-wrap items-center gap-3">
              <legend className="sr-only">Plan to reset to</legend>
              {PLAN_KEYS.map((key) => (
                <label key={key} className="flex items-center gap-1.5 font-semibold">
                  <input
                    type="radio"
                    name="practice-reset-plan"
                    checked={resetPlan === key}
                    onChange={() => setResetPlan(key)}
                  />
                  Reset to {MATCH_DAY_PLANS[key].label}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 font-semibold">
                Type {PRACTICE_RESET_WORD} to confirm
                <input
                  value={resetWord}
                  onChange={(e) => setResetWord(e.target.value)}
                  autoComplete="off"
                  className="w-40 rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white px-2 py-1.5 font-mono"
                />
              </label>
              <Button
                size="sm"
                variant="danger"
                loading={pending}
                disabled={pending || resetWord.trim() !== PRACTICE_RESET_WORD}
                onClick={reset}
              >
                Clear results and reset to {MATCH_DAY_PLANS[resetPlan].label}
              </Button>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-[var(--color-ink-soft)]">
            Not available: the round-robin times could not be read. Reload the page.
          </p>
        )}
      </details>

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
