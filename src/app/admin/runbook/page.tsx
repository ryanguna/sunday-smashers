import type { Metadata } from 'next'
import Image from 'next/image'

import { requireAdmin } from '@/lib/auth'
import { AdminPageHeader } from '@/components/admin/AdminUI'
import { MATCH_DAY_PLANS, PLAN_KEYS } from '@/lib/match-day-plan'
import { RUNBOOK_FLOWS, RUNBOOK_PROBLEMS, type RunbookText } from './content'

/** Signed-in only: never prerender. */
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Match day runbook',
  robots: { index: false, follow: false },
}

function Rich({ text }: { text: RunbookText }) {
  return (
    <>
      {text.map((part, i) =>
        typeof part === 'string' ? (
          part
        ) : 'b' in part ? (
          <strong key={i} className="font-bold text-ink">
            {part.b}
          </strong>
        ) : (
          <code key={i} className="rounded bg-[var(--color-brand-lilac-light)] px-1.5 py-0.5 text-[0.9em]">
            {part.c}
          </code>
        )
      )}
    </>
  )
}

/**
 * The match-day runbook: what each organiser presses, in pictures.
 *
 * It sits inside the admin console so it is one tap from the screens it
 * describes, and so players do not see the organiser steps.
 */
export default async function AdminRunbookPage() {
  await requireAdmin('/admin/runbook')

  return (
    <>
      <AdminPageHeader
        eyebrow="Tournament day"
        title="Match day runbook"
        description="Find your job and follow the numbers. Red circles on the pictures show what to press."
      />

      <nav aria-label="Jump to a job" className="mb-5 flex flex-wrap gap-2">
        {[...RUNBOOK_FLOWS.map((flow) => ({ id: flow.id, label: flow.title.split(':')[0] })), { id: 'help', label: 'Something went wrong' }].map(
          (link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              className="rounded-full bg-[var(--color-brand-pink-dark)] px-3.5 py-1.5 text-sm font-bold text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ink)]"
            >
              {link.label}
            </a>
          )
        )}
      </nav>

      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        {PLAN_KEYS.map((key) => {
          const plan = MATCH_DAY_PLANS[key]
          return (
            <div key={key} className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white p-4">
              <p className="font-[family-name:var(--font-heading)] text-lg font-extrabold">Plan {key}</p>
              <p className="text-sm text-[var(--color-ink-soft)]">
                First game {plan.firstStart} am. {plan.roundMinutes}-minute rounds.
              </p>
            </div>
          )
        })}
        <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white p-4">
          <p className="font-[family-name:var(--font-heading)] text-lg font-extrabold">Both plans</p>
          <p className="text-sm text-[var(--color-ink-soft)]">
            Same line-up, courts and officials. First to 21, no deuce. Melbourne time.
          </p>
        </div>
      </div>

      <p className="mb-6 rounded-[var(--radius-md)] bg-[var(--color-info-bg)] px-4 py-3 text-sm text-[var(--color-info)]">
        The pictures use sample pairs and sample scores to 15. On the day you will see your own pairs, and games are to 21.
      </p>

      {RUNBOOK_FLOWS.map((flow) => (
        <section key={flow.id} id={flow.id} className="mb-10 scroll-mt-24 border-t-4 border-[var(--color-brand-pink-dark)] pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="font-[family-name:var(--font-heading)] text-2xl font-extrabold">{flow.title}</h2>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-brand-pink-dark)]">{flow.who}</p>
          </div>
          {flow.intro && (
            <p className="mt-1 text-[var(--color-ink-soft)]">
              <Rich text={flow.intro} />
            </p>
          )}
          <ol className="mt-4 flex flex-col gap-4">
            {flow.steps.map((step, i) => (
              <li
                key={step.title}
                className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white p-4"
              >
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-brand-pink-dark)] font-[family-name:var(--font-heading)] text-xl font-extrabold text-white"
                >
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="mt-1.5 font-[family-name:var(--font-heading)] text-lg font-bold">
                    <span className="sr-only">Step {i + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-1 max-w-[62ch] text-[var(--color-ink-soft)]">
                    <Rich text={step.text} />
                  </p>
                  {step.image && (
                    <a
                      href={step.image.src}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 block overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-white"
                    >
                      <Image
                        src={step.image.src}
                        alt={step.image.alt}
                        width={step.image.width}
                        height={step.image.height}
                        sizes="(min-width: 1024px) 720px, 90vw"
                        className="mx-auto h-auto max-h-[32rem] w-auto max-w-full"
                      />
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}

      <p className="mb-10 rounded-[var(--radius-md)] bg-[var(--color-danger-bg)] px-4 py-3 text-[var(--color-danger)]">
        <strong>One rule for everyone:</strong> never press Generate preview or Publish on the round-robin Draw page on
        the day. It replaces all 110 fixtures.
      </p>

      <section id="help" className="scroll-mt-24 border-t-4 border-[var(--color-brand-pink-dark)] pt-4">
        <h2 className="font-[family-name:var(--font-heading)] text-2xl font-extrabold">Something went wrong</h2>
        <div className="mt-4 overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-[var(--color-brand-lilac-light)] text-xs uppercase tracking-wider">
              <tr>
                <th scope="col" className="px-3 py-2">Problem</th>
                <th scope="col" className="px-3 py-2">What to do</th>
                <th scope="col" className="px-3 py-2">Who</th>
              </tr>
            </thead>
            <tbody>
              {RUNBOOK_PROBLEMS.map(([problem, action, who]) => (
                <tr key={problem} className="border-t border-[var(--color-line)] align-top">
                  <th scope="row" className="px-3 py-2 font-bold">{problem}</th>
                  <td className="px-3 py-2 text-[var(--color-ink-soft)]">{action}</td>
                  <td className="px-3 py-2 text-[var(--color-ink-soft)]">{who}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
