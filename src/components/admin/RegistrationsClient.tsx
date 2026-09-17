'use client'

import { useMemo, useState, useTransition } from 'react'
import {
  Badge,
  Button,
  EmptyState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  useToast,
} from '@/components/ui'
import { GiftIcon, ShuttlecockIcon, SnowflakeIcon } from '@/components/icons'
import { cn } from '@/lib/cn'
import {
  csvFilename,
  derivePaymentStatus,
  filterRegistrations,
  formatAdminDate,
  formatCents,
  initials,
  PAYMENT_STATUS_LABELS,
  planBulkTransition,
  REGISTRATION_STATUS_CHEER,
  REGISTRATION_STATUS_ACTION_LABELS,
  REGISTRATION_STATUS_LABELS,
  REGISTRATION_STATUSES,
  toRegistrationsCsv,
  type AdminDivision,
  type AdminRegistration,
  type PaidFilter,
  type RegistrationFilters,
} from '@/lib/admin'
import type { BadgeStatus } from '@/components/ui'
import type { RegistrationStatus } from '@/lib/supabase/types'
import { deleteRegistrationsAction, updateRegistrationStatusAction } from './actions'
import { DeleteConfirmDialog } from './DeleteConfirmDialog'
import { planRegistrationDeletion } from '@/lib/admin-delete'
import { AdminFilterBar } from './AdminFilterBar'

/**
 * The registrations workbench: search, filter, review (individually or in
 * bulk) and export. Admin-only contact details live behind a per-row
 * "Details" disclosure so the dense table stays scannable and the PII isn't
 * splashed across a projector at the venue.
 */

const STATUS_BADGE: Record<RegistrationStatus, BadgeStatus> = {
  pending: 'pending',
  approved: 'approved',
  waitlisted: 'info',
  rejected: 'forfeit',
}

const PAID_FILTER_OPTIONS: { value: PaidFilter; label: string }[] = [
  { value: 'all', label: 'Any payment' },
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'outstanding', label: 'Owes money' },
]

const ACTION_TONES = {
  approve: {
    className:
      'bg-[var(--color-success-bg)] text-[var(--color-success)] hover:bg-[var(--color-success)] hover:text-white',
    glyph: (
      <path
        d="M5 12.5l4.5 4.5L19 7"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  waitlist: {
    className:
      'bg-[var(--color-warn-bg)] text-[var(--color-warn)] hover:bg-[var(--color-warn)] hover:text-white',
    glyph: (
      <>
        <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2.2" />
        <path d="M12 8v4.5l3 1.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </>
    ),
  },
  reject: {
    className:
      'bg-[var(--color-danger-bg)] text-[var(--color-danger)] hover:bg-[var(--color-danger)] hover:text-white',
    glyph: (
      <path
        d="M7 7l10 10M17 7L7 17"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    ),
  },
  undo: {
    className:
      'bg-[var(--color-brand-sky-light)] text-[var(--color-brand-sky-dark)] hover:bg-[var(--color-brand-sky-dark)] hover:text-white',
    glyph: (
      <>
        <path
          d="M4 10h6M4 10V4"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4.6 13.2a7.5 7.5 0 105.4-8.9"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </>
    ),
  },
  details: {
    className:
      'bg-[var(--color-brand-lilac-light)] text-[var(--color-brand-lilac-dark)] hover:bg-[var(--color-brand-lilac-dark)] hover:text-white',
    glyph: (
      <>
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
        <path
          d="M12 11v5.5M12 7.6v.6"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </>
    ),
  },
} as const

/**
 * Compact per-row review control. Icon-only (with an accessible name and a
 * native tooltip) so a dense 50-row table stays one line per player, on a
 * phone as well as a laptop.
 */
function ActionButton({
  label,
  tone,
  disabled,
  expanded,
  onClick,
}: {
  label: string
  tone: keyof typeof ACTION_TONES
  disabled?: boolean
  expanded?: boolean
  onClick: () => void
}) {
  const config = ACTION_TONES[tone]
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-35 disabled:hover:bg-inherit disabled:hover:text-inherit',
        config.className,
      )}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {config.glyph}
      </svg>
    </button>
  )
}

function downloadCsv(rows: readonly AdminRegistration[]) {
  const csv = toRegistrationsCsv(rows)
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = csvFilename('registrations', new Date().toISOString())
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function RegistrationsClient({
  registrations,
  divisions,
  initialFilters,
}: {
  registrations: AdminRegistration[]
  divisions: AdminDivision[]
  initialFilters?: Partial<RegistrationFilters>
}) {
  const [filters, setFilters] = useState<RegistrationFilters>({
    search: '',
    divisionId: 'all',
    status: 'all',
    paid: 'all',
    freeAgentsOnly: false,
    ...initialFilters,
  })
  const [selected, setSelected] = useState<string[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  // The rows a delete is pending confirmation for. Held separately from
  // `selected` so a per-row delete does not disturb a bulk selection.
  const [deleting, setDeleting] = useState<AdminRegistration[]>([])
  const [pending, startTransition] = useTransition()
  const { toast } = useToast()

  const visible = useMemo(
    () => filterRegistrations(registrations, filters),
    [registrations, filters],
  )
  const selectedRows = useMemo(
    () => visible.filter((row) => selected.includes(row.id)),
    [visible, selected],
  )
  const allVisibleSelected = visible.length > 0 && visible.every((row) => selected.includes(row.id))

  function toggleRow(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((rowId) => rowId !== id) : [...current, id],
    )
  }

  function toggleAll() {
    setSelected(allVisibleSelected ? [] : visible.map((row) => row.id))
  }

  function applyStatus(rows: AdminRegistration[], next: RegistrationStatus) {
    const { eligible, skipped } = planBulkTransition(rows, next)
    if (eligible.length === 0) {
      toast({
        variant: 'warning',
        title: 'Nothing to change',
        description: `Already ${REGISTRATION_STATUS_LABELS[next].toLowerCase()}.`,
      })
      return
    }
    startTransition(async () => {
      const result = await updateRegistrationStatusAction(
        eligible.map((row) => row.id),
        next,
      )
      toast({
        variant: result.ok ? 'success' : result.demo ? 'default' : 'danger',
        title: result.ok
          ? `${REGISTRATION_STATUS_LABELS[next]} — ${eligible.length} player${eligible.length === 1 ? '' : 's'}`
          : 'Not saved',
        description:
          result.message +
          (skipped.length > 0 ? ` (${skipped.length} skipped — already there.)` : ''),
      })
      if (result.ok) setSelected([])
    })
  }

  function confirmDelete() {
    const rows = deleting
    startTransition(async () => {
      const result = await deleteRegistrationsAction(rows.map((row) => row.id))
      toast({
        variant: result.ok ? 'success' : result.demo ? 'default' : 'danger',
        title: result.ok ? 'Deleted' : 'Not deleted',
        description: result.message,
      })
      if (result.ok) {
        setDeleting([])
        const gone = new Set(rows.map((row) => row.id))
        setSelected((current) => current.filter((id) => !gone.has(id)))
        setExpanded((current) => (current && gone.has(current) ? null : current))
      }
    })
  }

  return (
    <>
      {deleting.length > 0 && (
        <DeleteConfirmDialog
          open
          onClose={() => setDeleting([])}
          plan={planRegistrationDeletion(deleting)}
          onConfirm={confirmDelete}
          pending={pending}
        />
      )}

      <AdminFilterBar
        filters={filters}
        divisions={divisions}
        paidOptions={PAID_FILTER_OPTIONS}
        onChange={(next) => {
          setFilters(next)
          setSelected([])
        }}
        resultCount={visible.length}
        totalCount={registrations.length}
        action={
          <Button
            type="button"
            variant="festive"
            size="sm"
            onClick={() => downloadCsv(visible)}
            disabled={visible.length === 0}
          >
            <GiftIcon size={16} aria-hidden="true" />
            Export CSV ({visible.length})
          </Button>
        }
      />

      {/* Bulk action bar */}
      <div
        className={cn(
          'mb-4 flex flex-wrap items-center gap-2 rounded-[var(--radius-lg)] px-4 py-3 transition-colors',
          selectedRows.length > 0
            ? 'bg-[image:var(--gradient-candy)] text-[var(--color-plum)] shadow-[var(--shadow-glow-pink)]'
            : 'bg-white/70 text-[var(--color-ink-muted)] shadow-[var(--shadow-soft)]',
        )}
        aria-live="polite"
      >
        <span className="font-[family-name:var(--font-heading)] text-sm font-bold">
          {selectedRows.length > 0
            ? `${selectedRows.length} selected`
            : 'Tick some players for bulk actions'}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          {REGISTRATION_STATUSES.map((status) => (
            <Button
              key={status}
              type="button"
              size="sm"
              variant={selectedRows.length > 0 ? 'secondary' : 'ghost'}
              disabled={selectedRows.length === 0 || pending}
              onClick={() => applyStatus(selectedRows, status)}
            >
              {REGISTRATION_STATUS_ACTION_LABELS[status]}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant="danger"
            disabled={selectedRows.length === 0 || pending}
            onClick={() => setDeleting(selectedRows)}
          >
            Delete
          </Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<SnowflakeIcon size={30} />}
          title="No registrations match those filters"
          description="Try clearing the search box or switching the division back to “All divisions”."
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setFilters({
                  search: '',
                  divisionId: 'all',
                  status: 'all',
                  paid: 'all',
                  freeAgentsOnly: false,
                })
              }
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        // Wide enough that the columns are readable rather than squeezed — an
        // email wrapped over four lines is not "visible". Below `sm` the table
        // stacks into cards, where a min-width would force a sideways scroll,
        // so it only applies from `sm` up.
        <Table className="sm:min-w-[1080px]">
          <caption className="sr-only">
            Registrations, with review actions and contact details.
          </caption>
          <TableHead>
            <tr>
              <TableHeaderCell className="w-10">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAll}
                    className="h-6 w-6 accent-[var(--color-brand-pink-dark)]"
                  />
                  <span className="sr-only">Select all visible registrations</span>
                </label>
              </TableHeaderCell>
              <TableHeaderCell>Player</TableHeaderCell>
              <TableHeaderCell>Partner / team</TableHeaderCell>
              <TableHeaderCell className="w-[13rem]">Contact &amp; emergency</TableHeaderCell>
              <TableHeaderCell className="w-[11rem]">Notes</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>Payment</TableHeaderCell>
              <TableHeaderCell className="sticky right-0 z-10 bg-[#f1ecfb] text-right">
                Review
              </TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {visible.map((row) => {
              const paymentStatus = derivePaymentStatus(
                row.payment.amountPaidCents,
                row.payment.amountCents,
              )
              const isSelected = selected.includes(row.id)
              const isOpen = expanded === row.id
              const mainRow = (
                <TableRow
                  key={row.id}
                  // An explicit background so the pinned Review column can
                  // inherit it — without one the rows behind would show
                  // through as the table scrolls under it.
                  className={cn(
                    isSelected
                      ? 'bg-[var(--color-brand-pink-light)]/40 sm:bg-[#fdeef4]'
                      : 'sm:bg-white',
                  )}
                >
                  <TableCell className="sm:w-10">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(row.id)}
                        className="h-6 w-6 accent-[var(--color-brand-pink-dark)]"
                      />
                      <span className="sr-only">Select {row.playerName}</span>
                    </label>
                  </TableCell>
                  <TableCell label="Player">
                    <span className="flex items-center gap-2 text-left">
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-mint-sky)] text-xs font-extrabold text-white"
                      >
                        {initials(row.playerName)}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold text-[var(--color-plum)]">
                          {row.playerName}
                        </span>
                        <span className="block text-xs text-[var(--color-ink-muted)]">
                          {row.nickname ? `“${row.nickname}” · ` : ''}
                          {row.divisionName}
                        </span>
                        {/* Skill used to be its own column. It is one word, and
                            giving it a full column was pushing the status and
                            payment columns off the side of the table. */}
                        <span className="block text-xs font-bold capitalize text-[var(--color-brand-lilac-dark)]">
                          {row.skillLevel ?? 'Skill not given'}
                        </span>
                        <span className="block text-[0.68rem] text-[var(--color-ink-muted)]">
                          Registered {formatAdminDate(row.createdAt)}
                        </span>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell label="Partner / team">
                    {row.partnerName ? (
                      <span className="text-left">
                        <span className="block text-sm">{row.partnerName}</span>
                        {row.teamName && (
                          <span className="block text-xs text-[var(--color-ink-muted)]">
                            {row.teamName}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="rounded-[var(--radius-pill)] bg-[var(--color-brand-gold-light)] px-2.5 py-1 text-xs font-bold text-[var(--color-brand-gold-dark)]">
                        Free agent
                      </span>
                    )}
                  </TableCell>
                  {/* Contact details and the note used to sit behind "Show
                      details", which meant the two things an organiser reaches
                      for most — how do I call this player, and who do I call if
                      they go over on an ankle — took a click each and could
                      only be read one player at a time. */}
                  <TableCell label="Contact & emergency">
                    <span className="text-left">
                      {row.email ? (
                        <a
                          href={`mailto:${row.email}`}
                          className="block text-xs break-words underline decoration-dotted underline-offset-2 hover:text-[var(--color-brand-pink-dark)]"
                        >
                          {row.email}
                        </a>
                      ) : (
                        <span className="block text-xs text-[var(--color-ink-muted)]">No email</span>
                      )}
                      {row.phone ? (
                        <a
                          href={`tel:${row.phone}`}
                          className="mt-0.5 block text-xs whitespace-nowrap underline decoration-dotted underline-offset-2 hover:text-[var(--color-brand-pink-dark)]"
                        >
                          {row.phone}
                        </a>
                      ) : (
                        <span className="mt-0.5 block text-xs text-[var(--color-ink-muted)]">
                          No phone
                        </span>
                      )}
                      {/* The person to ring if they go over on an ankle. Kept
                          in the same cell as their own number so the table
                          stays narrow enough to read without scrolling. */}
                      <span className="mt-1 block border-t border-dashed border-[var(--color-brand-lilac-light)] pt-1 text-[0.68rem] text-[var(--color-ink-muted)]">
                        <span className="font-bold uppercase">ICE</span>{' '}
                        {row.emergencyContactName ?? 'none given'}
                        {row.emergencyContactPhone && (
                          <a
                            href={`tel:${row.emergencyContactPhone}`}
                            className="block whitespace-nowrap underline decoration-dotted underline-offset-2 hover:text-[var(--color-brand-pink-dark)]"
                          >
                            {row.emergencyContactPhone}
                          </a>
                        )}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell label="Notes">
                    {row.notes ? (
                      // Clamped rather than truncated to one line: most notes
                      // are a sentence, and the expander below carries the rest
                      // for the occasional essay.
                      <span
                        title={row.notes}
                        className="block max-w-[16rem] text-left text-xs [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:3] overflow-hidden"
                      >
                        {row.notes}
                      </span>
                    ) : (
                      <span className="block text-left text-xs text-[var(--color-ink-muted)]">—</span>
                    )}
                  </TableCell>
                  <TableCell label="Status">
                    <Badge
                      status={STATUS_BADGE[row.status]}
                      title={REGISTRATION_STATUS_CHEER[row.status]}
                    >
                      {REGISTRATION_STATUS_LABELS[row.status]}
                    </Badge>
                  </TableCell>
                  <TableCell label="Payment">
                    <span className="text-left">
                      <Badge
                        status={
                          paymentStatus === 'paid'
                            ? 'paid'
                            : paymentStatus === 'partial'
                              ? 'pending'
                              : 'unpaid'
                        }
                      >
                        {PAYMENT_STATUS_LABELS[paymentStatus]}
                      </Badge>
                      <span className="mt-0.5 block text-xs text-[var(--color-ink-muted)]">
                        {formatCents(row.payment.amountPaidCents)} of{' '}
                        {formatCents(row.payment.amountCents)}
                      </span>
                    </span>
                  </TableCell>
                  {/* Pinned to the right edge: the table is wide enough to
                      scroll on a laptop, and the review buttons are the whole
                      point of the page — they must not be the thing that
                      scrolls out of reach. */}
                  <TableCell
                    label="Review"
                    className="sm:sticky sm:right-0 sm:z-10 sm:bg-inherit sm:text-right sm:shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]"
                  >
                    <span className="flex flex-nowrap justify-end gap-1">
                      <ActionButton
                        label="Approve"
                        tone="approve"
                        disabled={pending || row.status === 'approved'}
                        onClick={() => applyStatus([row], 'approved')}
                      />
                      <ActionButton
                        label="Waitlist"
                        tone="waitlist"
                        disabled={pending || row.status === 'waitlisted'}
                        onClick={() => applyStatus([row], 'waitlisted')}
                      />
                      <ActionButton
                        label="Reject"
                        tone="reject"
                        disabled={pending || row.status === 'rejected'}
                        onClick={() => applyStatus([row], 'rejected')}
                      />
                      <ActionButton
                        // The way back from a mis-click. Only offered on a row
                        // that has actually been decided — on a pending row
                        // there is nothing to undo.
                        label={
                          row.status === 'pending'
                            ? 'Not reviewed yet'
                            : `Undo — put ${row.playerName} back to pending`
                        }
                        tone="undo"
                        disabled={pending || row.status === 'pending'}
                        onClick={() => applyStatus([row], 'pending')}
                      />
                      <ActionButton
                        // Contact details are columns now, so this is no longer
                        // "show the hidden fields" — it is the full note and
                        // the delete.
                        label={
                          isOpen
                            ? 'Close'
                            : `More — full note and delete, for ${row.playerName}`
                        }
                        tone="details"
                        expanded={isOpen}
                        onClick={() => setExpanded(isOpen ? null : row.id)}
                      />
                    </span>
                  </TableCell>
                </TableRow>
              )

              const detailsRow = isOpen ? (
                <TableRow
                  key={`${row.id}-details`}
                  className="sm:bg-[var(--color-brand-lilac-light)]/25"
                >
                  <TableCell colSpan={8} className="sm:px-4 sm:py-3">
                    <div className="w-full text-left text-sm">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase text-[var(--color-ink-muted)]">
                        <ShuttlecockIcon size={14} aria-hidden="true" />
                        {row.playerName}
                      </p>
                      <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-[var(--color-ink-muted)]">Anything they told us</dt>
                          <dd className="whitespace-pre-wrap">{row.notes ?? 'Nothing noted.'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-[var(--color-ink-muted)]">Entered</dt>
                          <dd>{formatAdminDate(row.createdAt)}</dd>
                        </div>
                      </dl>
                      {/* Sits behind the expander rather than beside the
                          review buttons: deleting is not a fourth way to
                          review somebody, and it should not be one slip of
                          the thumb away from "Reject". */}
                      <div className="mt-3 border-t border-[var(--color-brand-lilac-light)] pt-3">
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={pending}
                          onClick={() => setDeleting([row])}
                        >
                          Delete this entry
                        </Button>
                        <span className="ml-2 text-xs text-[var(--color-ink-muted)]">
                          Permanent. To turn {row.playerName} away but keep the record, reject
                          instead.
                        </span>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : null

              return detailsRow ? [mainRow, detailsRow] : mainRow
            })}
          </TableBody>
        </Table>
      )}
    </>
  )
}
