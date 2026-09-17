'use client'

import { useMemo, useState, useTransition } from 'react'
import {
  Badge,
  Button,
  Confetti,
  EmptyState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@/components/ui'
import { TextField } from '@/components/auth'
import { MedalIcon, ShuttlecockIcon, SparkleIcon } from '@/components/icons'
import {
  analyseRoleChange,
  ASSIGNABLE_ROLES,
  countEntered,
  countRole,
  entryFor,
  filterPeopleByEntry,
  indexEntriesByPlayer,
  PEOPLE_ENTRY_FILTERS,
  PERSON_ENTRY_LABELS,
  ROLE_BLURBS,
  ROLE_LABELS,
  searchUsers,
  type AssignableRole,
  type ManagedUser,
  type PeopleEntryFilter,
  type PersonEntryState,
} from '@/lib/settings'
import { initials } from '@/lib/admin'
import type { AdminRegistration } from '@/lib/admin'
import { analysePersonDeletion } from '@/lib/admin-delete'
import { DeleteConfirmDialog } from '@/components/admin/DeleteConfirmDialog'
import { SettingsCard, StatPill } from './Chrome'

/**
 * Colours the entry badge. "Not entered" is deliberately the loud one — an
 * account with no entry is the thing an organiser is scanning the list for,
 * not a neutral absence.
 */
const ENTRY_BADGE: Record<PersonEntryState, 'approved' | 'pending' | 'info' | 'forfeit' | 'unpaid'> = {
  approved: 'approved',
  pending: 'pending',
  waitlisted: 'info',
  rejected: 'forfeit',
  none: 'unpaid',
}

export interface RoleUpdateResult {
  ok: boolean
  demo?: boolean
  message: string
  warning?: string
}

export interface PasswordResetOutcome {
  ok: boolean
  demo?: boolean
  message: string
  temporaryPassword?: string
  email?: string
}

export interface RolesManagerProps {
  initialUsers: ManagedUser[]
  currentUserId: string | null
  updateRole: (input: {
    targetUserId: string
    role: AssignableRole
    action: 'grant' | 'revoke'
  }) => Promise<RoleUpdateResult>
  /**
   * Sets a one-time password for a locked-out player. Optional so the manager
   * can still be rendered on surfaces that do not offer it.
   */
  resetPassword?: (input: { targetUserId: string }) => Promise<PasswordResetOutcome>
  /**
   * Permanently removes an account. Optional for the same reason as
   * `resetPassword`: surfaces that only assign roles need not offer it.
   */
  deleteUser?: (input: { targetUserId: string }) => Promise<RoleUpdateResult>
  /**
   * Entries, so the delete dialog can name what goes with the account —
   * including money already taken. Optional: without it the dialog still warns
   * that the account and everything attached to it disappears.
   */
  registrations?: readonly AdminRegistration[]
  readOnly?: boolean
}

/**
 * Role assignment with a live search and the "never lock out the last admin"
 * guard applied optimistically in the UI *and* re-checked in the Server
 * Action — a blocked toggle is disabled with the reason as its tooltip.
 */
export function RolesManager({
  initialUsers,
  currentUserId,
  updateRole,
  resetPassword,
  deleteUser,
  registrations,
  readOnly = false,
}: RolesManagerProps) {
  const [users, setUsers] = useState(initialUsers)
  const [query, setQuery] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<RoleUpdateResult | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [issued, setIssued] = useState<{ userId: string; name: string } & PasswordResetOutcome | null>(null)
  const [removing, setRemoving] = useState<ManagedUser | null>(null)
  const [, startTransition] = useTransition()

  const [entryFilter, setEntryFilter] = useState<PeopleEntryFilter>('all')

  // Keyed by player id, which is the same id as the account: an entry is made
  // by a signed-in player, so `registration.playerId` and `user.id` are the
  // same person.
  const entries = useMemo(
    () =>
      indexEntriesByPlayer(
        (registrations ?? []).map((row) => ({
          playerId: row.playerId,
          status: row.status,
          divisionName: row.divisionName,
        })),
      ),
    [registrations],
  )
  const results = useMemo(
    () => filterPeopleByEntry(searchUsers(users, query), entries, entryFilter),
    [users, query, entries, entryFilter],
  )
  const entered = useMemo(() => countEntered(users, entries), [users, entries])
  const actorId = currentUserId ?? ''

  function toggle(user: ManagedUser, role: AssignableRole) {
    const action = user.roles.includes(role) ? 'revoke' : 'grant'
    const verdict = analyseRoleChange({
      actorUserId: actorId,
      targetUserId: user.id,
      role,
      action,
      users,
    })
    if (!verdict.allowed) {
      setFeedback({ ok: false, message: verdict.blockedReason ?? 'That change is not allowed.' })
      return
    }

    setPending(`${user.id}:${role}`)
    startTransition(async () => {
      const result = await updateRole({ targetUserId: user.id, role, action })
      setPending(null)
      setFeedback(result)
      if (result.ok) {
        setUsers((current) =>
          current.map((row) =>
            row.id === user.id
              ? {
                  ...row,
                  roles:
                    action === 'grant'
                      ? [...row.roles, role]
                      : row.roles.filter((existing) => existing !== role),
                }
              : row,
          ),
        )
        setCelebrate(true)
        setTimeout(() => setCelebrate(false), 2200)
      }
    })
  }

  function reset(user: ManagedUser) {
    if (!resetPassword) return
    const confirmed = window.confirm(
      `Set a new one-time password for ${user.fullName}?\n\nTheir current password stops working immediately. You will see the new one once — send it to them, then ask them to change it under Account → Password.`,
    )
    if (!confirmed) return

    setIssued(null)
    setPending(`${user.id}:password`)
    startTransition(async () => {
      const result = await resetPassword({ targetUserId: user.id })
      setPending(null)
      if (result.ok && result.temporaryPassword) {
        setIssued({ ...result, userId: user.id, name: user.fullName })
        setFeedback(null)
      } else {
        setIssued(null)
        setFeedback({ ok: result.ok, message: result.message })
      }
    })
  }

  function confirmRemove() {
    const user = removing
    if (!deleteUser || !user) return
    setPending(`${user.id}:delete`)
    startTransition(async () => {
      const result = await deleteUser({ targetUserId: user.id })
      setPending(null)
      setFeedback(result)
      if (result.ok) {
        setRemoving(null)
        setUsers((current) => current.filter((row) => row.id !== user.id))
      }
    })
  }

  return (
    <div className="space-y-5">
      <Confetti active={celebrate} count={24} />
      {removing && (
        <DeleteConfirmDialog
          open
          onClose={() => setRemoving(null)}
          plan={analysePersonDeletion({
            actorUserId: actorId,
            targetUserId: removing.id,
            users,
            registrations,
          })}
          onConfirm={confirmRemove}
          pending={pending === `${removing.id}:delete`}
        />
      )}

      <SettingsCard
        title="Who can do what"
        description="Roles are additive — an admin can do everything a tabulator can."
        icon={<MedalIcon size={20} />}
        tone="lilac"
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ASSIGNABLE_ROLES.map((role) => (
            <StatPill key={role} label={ROLE_LABELS[role]} value={countRole(users, role)} />
          ))}
        </div>
        <dl className="mt-4 grid gap-2 sm:grid-cols-2">
          {ASSIGNABLE_ROLES.map((role) => (
            <div key={role} className="rounded-[var(--radius-md)] bg-[var(--color-frost-100)] p-3 text-sm">
              <dt className="font-[family-name:var(--font-heading)] font-bold text-[var(--color-plum)]">
                {ROLE_LABELS[role]}
              </dt>
              <dd className="text-[var(--color-ink-soft)]">{ROLE_BLURBS[role]}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 rounded-[var(--radius-md)] bg-[var(--color-info-bg)] p-3 text-sm text-[var(--color-info)]">
          There must always be at least one admin. The last admin role cannot be revoked — grant it to
          somebody else first.
        </p>
      </SettingsCard>

      {feedback && (
        <div
          role="status"
          className={`rounded-[var(--radius-md)] p-3.5 text-sm font-medium ${
            feedback.ok
              ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
              : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
          }`}
        >
          <p>{feedback.message}</p>
          {feedback.warning && <p className="mt-1 font-bold">{feedback.warning}</p>}
        </div>
      )}

      {issued && (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border-2 border-[var(--color-success)] bg-[var(--color-success-bg)] p-4 text-sm text-[var(--color-success)]"
        >
          <p className="font-bold">One-time password for {issued.name}</p>
          {issued.email && <p className="mt-1">They sign in with {issued.email}</p>}
          <p className="mt-3 select-all break-all rounded-[var(--radius-sm)] bg-white px-3 py-2 font-mono text-lg font-bold tracking-wide text-[var(--color-plum)]">
            {issued.temporaryPassword}
          </p>
          <p className="mt-3">
            Send this to them now — it is not stored anywhere and disappears when you leave this page.
            Ask them to change it straight away under Account → Password.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(issued.temporaryPassword ?? '')
              }}
            >
              Copy password
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setIssued(null)}>
              Done — hide it
            </Button>
          </div>
        </div>
      )}

      <SettingsCard
        title="People"
        description="Everyone with an account, whether they have entered the tournament, and what they can do here."
        icon={<ShuttlecockIcon size={20} />}
        tone="mint"
        meta={
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge status="approved">{entered} in the tournament</Badge>
            <Badge status="info">{results.length} shown</Badge>
          </span>
        }
      >
        <TextField
          label="Search people"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="e.g. Nadia, tabulator, @example.com"
        />

        <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by tournament entry">
          {PEOPLE_ENTRY_FILTERS.map((option) => (
            <Button
              key={option.value}
              type="button"
              size="sm"
              variant={entryFilter === option.value ? 'primary' : 'secondary'}
              aria-pressed={entryFilter === option.value}
              onClick={() => setEntryFilter(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>

        {results.length === 0 ? (
          <EmptyState
            icon={<SparkleIcon size={32} aria-hidden="true" />}
            title="Nobody matches that"
            description="Try a shorter search, clear the entry filter — or check they have finished onboarding."
          />
        ) : (
          // No min-width: the console column is narrow, and forcing one here
          // pushed the role buttons out of view behind a sideways scroll. The
          // buttons wrap two-up instead, which costs a little row height and
          // hides nothing.
          <Table>
            <caption className="sr-only">
              Everyone with an account, their tournament entry and what they can do in the console.
            </caption>
            <TableHead>
              <tr>
                <TableHeaderCell>Person</TableHeaderCell>
                <TableHeaderCell className="w-[13rem]">Email</TableHeaderCell>
                <TableHeaderCell>Tournament entry</TableHeaderCell>
                {/* Fixed width, or the auto layout squeezes this column to
                    its narrowest and the four chips stack one per line. */}
                <TableHeaderCell className="w-[15.5rem]">Roles</TableHeaderCell>
                <TableHeaderCell className="sticky right-0 z-10 bg-[#f1ecfb] text-right">
                  Account
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {results.map((user) => {
                const isSelf = user.id === actorId
                const entry = entryFor(entries, user.id)
                return (
                  <TableRow key={user.id} className="sm:bg-white">
                    <TableCell label="Person">
                      <span className="flex items-center gap-2 text-left">
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-mint-sky)] text-xs font-extrabold text-white"
                        >
                          {initials(user.fullName)}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-bold text-[var(--color-plum)]">
                            {user.fullName}
                            {isSelf && (
                              <Badge status="live" className="ml-1.5 align-middle">
                                You
                              </Badge>
                            )}
                          </span>
                          {user.nickname && (
                            <span className="block text-xs text-[var(--color-ink-muted)]">
                              “{user.nickname}”
                            </span>
                          )}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell label="Email">
                      {/* The old fallback said the address was "hidden — lives
                          in Supabase auth", which stopped being true when
                          migration 0007 mirrored it onto `profiles`. It was
                          showing for everyone, so it read as a policy rather
                          than the genuinely-missing case it now marks. */}
                      <span className="block text-left text-sm break-words">
                        {user.email ?? (
                          <span className="text-[var(--color-ink-muted)]">No email on record</span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell label="Tournament entry">
                      <span className="text-left">
                        <Badge status={ENTRY_BADGE[entry.state]}>
                          {PERSON_ENTRY_LABELS[entry.state]}
                        </Badge>
                        <span className="mt-0.5 block text-xs text-[var(--color-ink-muted)]">
                          {entry.divisionName ?? 'Has not entered the tournament'}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell label="Roles">
                      <span className="flex flex-wrap justify-end gap-1.5 sm:min-w-[14.5rem] sm:justify-start">
                        {ASSIGNABLE_ROLES.map((role) => {
                          const has = user.roles.includes(role)
                          const action = has ? 'revoke' : 'grant'
                          const verdict = analyseRoleChange({
                            actorUserId: actorId,
                            targetUserId: user.id,
                            role,
                            action,
                            users,
                          })
                          const key = `${user.id}:${role}`
                          const blocked = !verdict.allowed && has

                          return (
                            <Button
                              key={role}
                              type="button"
                              size="sm"
                              variant={has ? 'primary' : 'secondary'}
                              aria-pressed={has}
                              loading={pending === key}
                              disabled={readOnly || blocked || pending !== null}
                              title={
                                blocked
                                  ? verdict.blockedReason
                                  : `${has ? 'Revoke' : 'Grant'} ${ROLE_LABELS[role]}`
                              }
                              onClick={() => toggle(user, role)}
                            >
                              {has ? '✓ ' : '+ '}
                              {ROLE_LABELS[role]}
                            </Button>
                          )
                        })}
                      </span>
                    </TableCell>
                    {/* Pinned for the same reason as the registrations table:
                        reset password and delete are why an organiser opened
                        this page. */}
                    <TableCell
                      label="Account"
                      className="sm:sticky sm:right-0 sm:z-10 sm:bg-inherit sm:text-right sm:shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]"
                    >
                      <span className="flex flex-wrap justify-end gap-1.5">
                        {resetPassword && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            loading={pending === `${user.id}:password`}
                            disabled={readOnly || pending !== null}
                            title={`Set a one-time password for ${user.fullName}`}
                            onClick={() => reset(user)}
                          >
                            🔑 Reset password
                          </Button>
                        )}
                        {deleteUser &&
                          (() => {
                            // The same verdict the action re-checks. Blocked
                            // cases (yourself, the last admin) keep the button
                            // visible but disabled with the reason, rather than
                            // hiding it and leaving an organiser hunting for a
                            // delete that is not there.
                            const plan = analysePersonDeletion({
                              actorUserId: actorId,
                              targetUserId: user.id,
                              users,
                            })
                            return (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-[var(--color-danger)]"
                                loading={pending === `${user.id}:delete`}
                                disabled={readOnly || !plan.allowed || pending !== null}
                                title={
                                  plan.allowed
                                    ? `Permanently delete ${user.fullName}'s account`
                                    : plan.blockedReason
                                }
                                onClick={() => setRemoving(user)}
                              >
                                🗑 Delete
                              </Button>
                            )
                          })()}
                      </span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </SettingsCard>
    </div>
  )
}
