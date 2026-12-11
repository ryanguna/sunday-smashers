'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'

import { cn } from '@/lib/cn'
import { MATCH_STATUS_LABELS, isDecidedStatus, type AdminMatchRow, type MatchResultPatch } from '@/lib/match-admin'
import { currentRoundIndex, deskRounds, missingSlips, parseScore, quickResult, type DeskRound } from '@/lib/match-desk'
import { STAGE_LABELS, type ScheduleSlot } from '@/lib/schedule-admin'
import { rulesText } from '@/lib/draw'

/**
 * The front desk's screen: one round, every court, no scrolling.
 *
 * Slips arrive a round at a time, so the screen shows a round at a time and
 * opens on the earliest one still waiting on a slip. A played-out score is
 * typed straight into the court's card. Anything unusual (a forfeit, a game
 * stopped early, a correction) goes to the full result window through More.
 */

export interface DeskSave {
  row: AdminMatchRow
  patch: MatchResultPatch
  summary: string
}

interface Props {
  rows: readonly AdminMatchRow[]
  slots: readonly ScheduleSlot[]
  /** Resolves true when the result was saved. */
  onQuickSave: (save: DeskSave) => Promise<boolean>
  onEditResult: (row: AdminMatchRow) => void
  onReschedule: (row: AdminMatchRow) => void
}

const scoreBox =
  'h-10 w-16 rounded-[var(--radius-sm)] border-2 border-[var(--color-brand-lilac)] bg-white text-center font-[family-name:var(--font-heading)] text-2xl font-extrabold tabular-nums text-[var(--color-plum)] focus:border-[var(--color-brand-pink-dark)] focus:outline-none'
const quietButton =
  'rounded-full border border-[var(--color-brand-lilac)] bg-white px-3 py-1.5 text-sm font-bold text-[var(--color-ink)] hover:bg-[var(--color-brand-lilac-light)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand-pink-dark)] disabled:opacity-50'

function roundState(round: DeskRound): 'done' | 'part' | 'todo' {
  if (round.outstanding === 0) return 'done'
  return round.entered > 0 ? 'part' : 'todo'
}

function CourtCard({
  row,
  onQuickSave,
  onEditResult,
  onReschedule,
}: {
  row: AdminMatchRow
  onQuickSave: Props['onQuickSave']
  onEditResult: Props['onEditResult']
  onReschedule: Props['onReschedule']
}) {
  const [scoreA, setScoreA] = useState('')
  const [scoreB, setScoreB] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  // Saved, but the page has not caught up yet. Keep the typed score on the
  // card until it does: a card that goes blank reads as "not saved".
  const [justSaved, setJustSaved] = useState(false)

  const decided = isDecidedStatus(row.status)
  const cancelled = row.status === 'cancelled'
  const ready = Boolean(row.teamA.id && row.teamB.id)
  const bothTyped = parseScore(scoreA) !== null && parseScore(scoreB) !== null
  const preview = bothTyped ? quickResult(row, scoreA, scoreB) : null

  async function save(hardStop: boolean) {
    const result = quickResult(row, scoreA, scoreB, { hardStop })
    if (!result.ok) {
      setErrors(result.errors)
      return
    }
    setErrors([])
    setSaving(true)
    const saved = await onQuickSave({ row, patch: result.patch, summary: result.summary })
    setSaving(false)
    if (saved) setJustSaved(true)
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    void save(false)
  }
  // Nobody reached the target, and nothing else is wrong with the score.
  const short = preview !== null && !preview.ok && preview.short === true
  const settling = justSaved && !decided

  const sides = [
    { key: 'a' as const, team: row.teamA, score: row.scoreA, value: scoreA, set: setScoreA },
    { key: 'b' as const, team: row.teamB, score: row.scoreB, value: scoreB, set: setScoreB },
  ]

  return (
    <form
      onSubmit={submit}
      aria-label={`${row.courtName ?? 'No court'}: ${row.teamA.name} v ${row.teamB.name}`}
      className={cn(
        'flex min-w-0 flex-col rounded-[var(--radius-md)] border-2 bg-white px-3 py-2.5',
        decided || settling ? 'border-[var(--color-success)]' : cancelled ? 'border-[var(--color-line)]' : 'border-[var(--color-brand-lilac)]',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-[family-name:var(--font-heading)] text-xl font-extrabold text-[var(--color-plum)]">
          {row.courtName ?? 'No court'}
        </h3>
        <span className="truncate text-xs font-semibold text-[var(--color-ink-muted)]">
          {row.divisionName}
          {row.stage !== 'elims' && <strong className="text-[var(--color-plum)]"> · {STAGE_LABELS[row.stage]}</strong>}
        </span>
      </div>

      <div className="mt-1.5 flex flex-col gap-1.5">
        {sides.map((side) => {
          const won = decided && row.winnerTeamId !== null && row.winnerTeamId === side.team.id
          return (
            <div key={side.key} className="flex items-center justify-between gap-2">
              <label
                htmlFor={`desk-${row.id}-${side.key}`}
                className={cn('min-w-0 flex-1 truncate text-lg leading-tight', won ? 'font-extrabold text-[var(--color-success)]' : 'font-semibold text-[var(--color-ink)]')}
              >
                {side.team.name}
              </label>
              {decided ? (
                <span
                  className={cn(
                    'w-16 text-center font-[family-name:var(--font-heading)] text-2xl font-extrabold tabular-nums',
                    won ? 'text-[var(--color-success)]' : 'text-[var(--color-ink-muted)]',
                  )}
                >
                  {side.score}
                </span>
              ) : (
                <input
                  id={`desk-${row.id}-${side.key}`}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={2}
                  autoComplete="off"
                  disabled={!ready || cancelled || saving || settling}
                  value={side.value}
                  onChange={(e) => {
                    side.set(e.target.value.replace(/\D/g, ''))
                    setErrors([])
                  }}
                  className={cn(scoreBox, 'disabled:bg-[var(--color-frost)] disabled:opacity-60')}
                />
              )}
            </div>
          )
        })}
      </div>

      <div className="mt-1.5 min-h-[2.5rem] text-[13px] leading-snug" aria-live="polite">
        {errors.length > 0 ? (
          <p className="font-semibold text-[var(--color-danger)]">{errors.join(' ')}</p>
        ) : settling ? (
          <p className="font-semibold text-[var(--color-success)]">Saved.</p>
        ) : decided ? (
          <p className="font-semibold text-[var(--color-success)]">
            Result in{row.status !== 'completed' ? ` · ${MATCH_STATUS_LABELS[row.status]}` : ''}
          </p>
        ) : cancelled ? (
          <p className="text-[var(--color-ink-muted)]">Cancelled. No result needed.</p>
        ) : !ready ? (
          <p className="text-[var(--color-ink-muted)]">Pairs not decided yet.</p>
        ) : preview?.ok ? (
          <p className="font-semibold text-[var(--color-ink)]">{preview.summary}</p>
        ) : preview ? (
          <p className="text-[var(--color-warn)]">{preview.errors.join(' ')}</p>
        ) : (
          <p className="text-[var(--color-ink-muted)]">{rulesText(row)}.</p>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {!decided && !cancelled && !settling && (
          <button
            type="submit"
            disabled={!ready || saving || !bothTyped}
            className="rounded-full bg-[var(--color-brand-pink-dark)] px-5 py-1.5 text-sm font-extrabold text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-plum)] disabled:opacity-40"
          >
            {saving ? 'Saving' : 'Save'}
          </button>
        )}
        {short && !decided && !cancelled && !settling && (
          // The hard stop rule ends a game at its time limit, so a short
          // score is common. One deliberate press saves it from the card.
          <button
            type="button"
            disabled={saving}
            onClick={() => void save(true)}
            className="rounded-full border-2 border-[var(--color-warn)] bg-white px-4 py-1.5 text-sm font-extrabold text-[var(--color-warn)] hover:bg-[var(--color-frost)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-plum)] disabled:opacity-40"
          >
            Hard stop
          </button>
        )}
        <button type="button" className={quietButton} onClick={() => onEditResult(row)}>
          {decided ? 'Correct' : 'More'}
        </button>
        <button type="button" className={cn(quietButton, 'ml-auto border-transparent')} onClick={() => onReschedule(row)}>
          Move
        </button>
      </div>
    </form>
  )
}

export function MatchesDeskView({ rows, slots, onQuickSave, onEditResult, onReschedule }: Props) {
  const rounds = useMemo(() => deskRounds(rows, slots), [rows, slots])
  const current = currentRoundIndex(rounds)
  // Follows the current round until the desk picks one by hand.
  const [picked, setPicked] = useState<string | null>(null)
  const pickedIndex = picked ? rounds.findIndex((round) => round.slotId === picked) : -1
  const index = pickedIndex === -1 ? current : pickedIndex
  const round = rounds[index]
  const missing = useMemo(() => missingSlips(rounds), [rounds])
  // The strip is wider than the screen once the knockout is added, so keep
  // the round being worked on in view.
  const selectedRef = useRef<HTMLButtonElement>(null)
  const selectedSlot = round?.slotId
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [selectedSlot])
  const unplaced = rows.filter((row) => !row.slotId).length

  if (!round) {
    return (
      <p className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white p-4 text-[var(--color-ink-soft)]">
        No match has a court and time yet. Place the matches in Admin, Schedule, then come back here.
      </p>
    )
  }

  const go = (i: number) => setPicked(i === current ? null : rounds[i].slotId)

  return (
    <div className="flex flex-col gap-3">
      {missing.length > 0 && (
        <div role="alert" className="rounded-[var(--radius-md)] bg-[var(--color-warn-bg)] px-4 py-2.5 text-sm text-[var(--color-warn)]">
          <strong>
            {missing.length === 1 ? '1 slip is missing' : `${missing.length} slips are missing`} from earlier rounds:
          </strong>{' '}
          {missing.map((slip, i) => (
            <span key={`${slip.slotId}-${slip.courtName}`}>
              {i > 0 && ', '}
              <button type="button" className="font-bold underline" onClick={() => setPicked(slip.slotId)}>
                {slip.roundTitle} {slip.courtName}
              </button>
            </span>
          ))}
        </div>
      )}

      <nav aria-label="Rounds" className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white p-1.5">
        <ol className="flex gap-1">
          {rounds.map((r, i) => {
            const state = roundState(r)
            const selected = i === index
            return (
              <li key={r.slotId} className="min-w-[3.4rem] flex-1">
                <button
                  ref={selected ? selectedRef : undefined}
                  type="button"
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => go(i)}
                  title={`${r.label}: ${r.entered} of ${r.entered + r.outstanding} results in`}
                  className={cn(
                    'flex w-full flex-col items-center rounded-[var(--radius-sm)] border-2 px-0.5 py-1 leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand-pink-dark)]',
                    state === 'done' && 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
                    state === 'part' && 'bg-[var(--color-warn-bg)] text-[var(--color-warn)]',
                    state === 'todo' && 'bg-[var(--color-frost)] text-[var(--color-ink-soft)]',
                    selected ? 'border-[var(--color-plum)]' : 'border-transparent',
                  )}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wide">
                    {i === current && r.outstanding > 0 ? 'Now' : r.short}
                  </span>
                  <span className="whitespace-nowrap text-xs font-extrabold tabular-nums">{r.time.replace(/\s?[ap]m$/i, '')}</span>
                  <span className="text-[11px] font-semibold tabular-nums">
                    {state === 'done' ? 'All in' : `${r.entered}/${r.entered + r.outstanding}`}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="font-[family-name:var(--font-heading)] text-2xl font-extrabold text-[var(--color-plum)]">
            {round.title} · {round.time}
          </h2>
          <p className="text-sm font-semibold text-[var(--color-ink-soft)]">
            {round.outstanding === 0
              ? 'All results in'
              : `${round.entered} of ${round.entered + round.outstanding} in, ${round.outstanding} to come`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={quietButton} disabled={index === 0} onClick={() => go(index - 1)}>
            Previous
          </button>
          <button type="button" className={quietButton} disabled={index === rounds.length - 1} onClick={() => go(index + 1)}>
            Next
          </button>
          {index !== current && (
            <button type="button" className={cn(quietButton, 'border-[var(--color-plum)]')} onClick={() => setPicked(null)}>
              Go to current round
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {round.rows.map((row) => (
          <CourtCard key={`${row.id}-${row.status}`} row={row} onQuickSave={onQuickSave} onEditResult={onEditResult} onReschedule={onReschedule} />
        ))}
      </div>

      {unplaced > 0 && (
        <p className="text-sm text-[var(--color-ink-muted)]">
          {unplaced === 1 ? '1 match has' : `${unplaced} matches have`} no court and time yet, so {unplaced === 1 ? 'it is' : 'they are'} only in All matches.
        </p>
      )}
    </div>
  )
}
