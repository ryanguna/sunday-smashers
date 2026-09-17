import { cache } from 'react'

import { loadLiveOrDemo, rowsOrThrow } from '@/lib/demo-mode'
import { getAllDemoBundles, type DemoMatchStatus } from '@/lib/demo-data'
import { createClient } from '@/lib/supabase/server'
import type {
  CourtRow,
  DivisionRow,
  MatchStatus,
  ProfileRow,
  SiteContentRow,
  TimeSlotRow,
  TournamentRow,
  UserRoleRow,
} from '@/lib/supabase/types'
import { DECIDED_MATCH_STATUSES } from '@/lib/supabase/types'
import {
  ASSIGNABLE_ROLES,
  DEFAULT_ENTRY_FEE_CENTS,
  defaultTournamentSettings,
  divisionSettingsFromRow,
  EMPTY_DRAW_STATE,
  normalisePrizes,
  type AssignableRole,
  type DrawState,
  type LiveStatus,
  type ManagedUser,
  type TournamentSettings,
} from '@/lib/settings'

/**
 * The ONLY data source for `/admin/settings`. Server-side only — every
 * caller sits behind `requireAdmin()`.
 *
 * Everything falls back to `defaultTournamentSettings()` when Supabase is
 * absent (demo mode / CI / the no-env-var preview deploy) so the console is
 * fully reviewable without a database and can never crash a build.
 *
 * SCHEMA NOTE: a few values admins expect to edit have no column yet —
 * per-division entry fee, third-place/final rule overrides, committee
 * contact details and the whole prizes/loot-bag config. They are persisted
 * as JSON in `site_content` under the slugs below. See the agent report:
 * dedicated columns/tables would be better once the schema can change.
 */

/** `site_content.slug` used as a JSON settings blob. */
// Re-exported so the slug has one home: `@/lib/entry-fee` also reads this
// blob to answer "what does an entry cost?" outside the settings form.
import { SETTINGS_EXTRAS_SLUG } from '@/lib/entry-fee'
export { SETTINGS_EXTRAS_SLUG }
export const PRIZES_SLUG = 'prize-config'

interface SettingsPageRows {
  settings: TournamentSettings
  users: ManagedUser[]
  drawState: DrawState
  /** Approved pairs per division id — powers the live "what this means" preview. */
  entryCounts: Record<string, number>
  tournamentId: string | null
  currentUserId: string | null
  /** The two go-live switches, read straight off the tournament row. */
  liveStatus: LiveStatus
}

export interface SettingsPageData extends SettingsPageRows {
  isDemo: boolean
  /** Set when a live query failed; the defaults above are shown in that case. */
  error: string | null
}

const DEMO_USERS: ManagedUser[] = [
  {
    id: 'demo-user-1',
    fullName: 'Nadia Kaur',
    nickname: 'Nads',
    email: 'nadia@sundaysmashers.example',
    roles: ['admin', 'player'],
  },
  {
    id: 'demo-user-2',
    fullName: 'Marcus Vella',
    nickname: null,
    email: 'marcus@sundaysmashers.example',
    roles: ['admin', 'tabulator'],
  },
  {
    id: 'demo-user-3',
    fullName: 'Priya Nair',
    nickname: 'Pri',
    email: 'priya@sundaysmashers.example',
    roles: ['tabulator', 'player'],
  },
  {
    id: 'demo-user-4',
    fullName: 'Tui Faleolo',
    nickname: null,
    email: 'tui@sundaysmashers.example',
    roles: ['duty_official', 'player'],
  },
  {
    id: 'demo-user-5',
    fullName: 'Ben Ashworth',
    nickname: 'Benny',
    email: 'ben@sundaysmashers.example',
    roles: ['player'],
  },
  {
    id: 'demo-user-6',
    fullName: 'Olivia Tan',
    nickname: null,
    email: 'olivia@sundaysmashers.example',
    roles: ['player'],
  },
  // The ids below are deliberately the demo *registration* player ids, so the
  // "Tournament entry" column has something to show. Without them every demo
  // account reads "Not entered" and the column looks broken rather than
  // informative — the accounts above are organisers, who genuinely have not
  // entered.
  {
    id: 'm-tinsel-p1',
    fullName: 'Aroha Ngata',
    nickname: null,
    email: 'aroha@sundaysmashers.example',
    roles: ['player'],
  },
  {
    id: 'm-gable-p1',
    fullName: 'Sione Taufa',
    nickname: 'Siozy',
    email: 'sione@sundaysmashers.example',
    roles: ['player'],
  },
  {
    id: 'free-0',
    fullName: 'Rangi Waaka',
    nickname: null,
    email: 'rangi@sundaysmashers.example',
    roles: ['player'],
  },
  {
    id: 'rejected-1',
    fullName: 'Yusuf Demir',
    nickname: null,
    email: 'yusuf@sundaysmashers.example',
    roles: ['player'],
  },
]

/**
 * Demo fallback. Division sizes, fixture counts and progress all come from the
 * shared demo dataset (`src/lib/demo-data.ts`) so the previews here agree with
 * the public schedule, standings and bracket pages.
 */
function demoRows(): SettingsPageRows {
  const settings = defaultTournamentSettings()
  const bundles = getAllDemoBundles()

  const entryCounts: Record<string, number> = {}
  settings.divisions.forEach((division, index) => {
    entryCounts[division.id] = bundles[index]?.teams.length ?? 0
  })

  const matches = bundles.flatMap((bundle) => bundle.matches)
  const countOf = (...statuses: DemoMatchStatus[]) =>
    matches.filter((match) => statuses.includes(match.status)).length

  return {
    settings,
    users: DEMO_USERS,
    drawState: {
      drawPublished: matches.length > 0,
      matchesScheduled: countOf('scheduled'),
      matchesInProgress: countOf('in_progress'),
      matchesCompleted: countOf(...DECIDED_MATCH_STATUSES),
    },
    entryCounts,
    tournamentId: null,
    currentUserId: 'demo-user-1',
    liveStatus: { isPublished: false, isRegistrationOpen: null },
  }
}

/**
 * The shape shown against a real project when a query fails: the built-in
 * defaults with nothing pretending to be saved, no users, and no draw.
 */
function emptyRows(): SettingsPageRows {
  return {
    settings: defaultTournamentSettings(),
    users: [],
    drawState: EMPTY_DRAW_STATE,
    entryCounts: {},
    tournamentId: null,
    currentUserId: null,
    liveStatus: { isPublished: false, isRegistrationOpen: null },
  }
}

interface StageBlob {
  pointsToWin: number
  deuce: boolean
  cap: number | null
}

interface ExtrasBlob {
  details?: {
    contactName?: string
    contactEmail?: string
    contactPhone?: string
    registrationCloseConfirmed?: boolean
  }
  divisions?: Record<string, { entryFeeCents?: number; thirdPlace?: StageBlob; final?: StageBlob }>
}

function parseJson<T>(value: string | null | undefined): T | null {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

function isAssignableRole(role: string): role is AssignableRole {
  return (ASSIGNABLE_ROLES as readonly string[]).includes(role)
}

type SupabaseLike = Awaited<ReturnType<typeof createClient>>

async function loadDrawState(supabase: SupabaseLike, divisionIds: string[]): Promise<DrawState> {
  const countFor = async (statuses: MatchStatus[]) => {
    const { count } = await supabase
      .from('matches')
      .select('id', { count: 'exact', head: true })
      .in('division_id', divisionIds)
      .in('status', statuses)
    return count ?? 0
  }

  const [scheduled, inProgress, completed] = await Promise.all([
    countFor(['scheduled']),
    countFor(['in_progress']),
    countFor([...DECIDED_MATCH_STATUSES]),
  ])

  return {
    drawPublished: scheduled + inProgress + completed > 0,
    matchesScheduled: scheduled,
    matchesInProgress: inProgress,
    matchesCompleted: completed,
  }
}

/**
 * Loads everything `/admin/settings` needs. Wrapped in `cache()` so sibling
 * segments share a single set of round trips. A configured project with no
 * tournament row yet gets the built-in defaults to edit — never the demo
 * committee — see `@/lib/demo-mode`.
 */
export const loadSettingsPageData = cache(async function loadSettingsPageData(): Promise<SettingsPageData> {
  const { data, isDemo, error } = await loadLiveOrDemo<SettingsPageRows>({
    demo: demoRows,
    empty: emptyRows,
    live: loadLive,
  })
  return { ...data, isDemo, error }
})

/**
 * Builds the People & roles list from the two tables it spans.
 *
 * Extracted so the day-zero branch and the normal path cannot disagree about
 * it. Neither table is tournament-scoped, so this is valid before a
 * tournament exists.
 */
function toManagedUsers(
  profileRows: ProfileRow[] | null,
  roleRows: UserRoleRow[] | null,
): ManagedUser[] {
  const rolesByUser = new Map<string, AssignableRole[]>()
  for (const row of roleRows ?? []) {
    if (!isAssignableRole(row.role)) continue
    const list = rolesByUser.get(row.user_id) ?? []
    list.push(row.role)
    rolesByUser.set(row.user_id, list)
  }

  return (profileRows ?? []).map((profile) => ({
    id: profile.id,
    fullName: profile.full_name,
    nickname: profile.nickname,
    // Migration 0007 mirrors `auth.users.email` onto `profiles` precisely
    // because the anon key cannot read the auth schema. Without it two
    // accounts under one name are indistinguishable here — which is exactly
    // the list you use to work out which of them to promote.
    email: profile.email,
    roles: rolesByUser.get(profile.id) ?? [],
  }))
}

async function loadLive(): Promise<SettingsPageRows> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const tournamentRows = rowsOrThrow(
    await supabase
      .from('tournaments')
      .select('*')
      .order('tournament_date', { ascending: true })
      .limit(1),
  ) as TournamentRow[]

  const tournament = tournamentRows[0] ?? null

  // Accounts and roles are not tournament-scoped — `profiles` and `user_roles`
  // carry no `tournament_id` — so they are loaded before the day-zero branch
  // below. They used to sit in the batch *after* it, which meant People &
  // roles reported "no users" until a tournament existed, at the exact moment
  // an organiser needs it most: promoting a second admin is a prerequisite for
  // the admin toggles, which refuse while you are the only one.
  const [profilesRes, rolesRes] = await Promise.all([
    supabase.from('profiles').select('*').order('full_name'),
    supabase.from('user_roles').select('*'),
  ])
  const users = toManagedUsers(profilesRes.data as ProfileRow[] | null, rolesRes.data as UserRoleRow[] | null)

  // Day zero: no tournament row yet. Offer the built-in defaults to edit
  // rather than a demo committee the volunteer cannot save over.
  if (!tournament) return { ...emptyRows(), users, currentUserId: user?.id ?? null }

  const [divisionsRes, courtsRes, slotsRes, extrasRes, prizesRes] = await Promise.all([
    supabase.from('divisions').select('*').eq('tournament_id', tournament.id),
    supabase.from('courts').select('*').eq('tournament_id', tournament.id).order('sort_order'),
    supabase.from('time_slots').select('*').eq('tournament_id', tournament.id).order('starts_at'),
    supabase.from('site_content').select('*').eq('slug', SETTINGS_EXTRAS_SLUG).maybeSingle(),
    supabase.from('site_content').select('*').eq('slug', PRIZES_SLUG).maybeSingle(),
  ])

  const fallback = defaultTournamentSettings()
  const extras = parseJson<ExtrasBlob>((extrasRes.data as SiteContentRow | null)?.body_markdown) ?? {}
  const prizes = normalisePrizes(
    parseJson<Partial<TournamentSettings['prizes']>>(
      (prizesRes.data as SiteContentRow | null)?.body_markdown,
    ),
    fallback.prizes,
  )

  const divisionRows = (divisionsRes.data as DivisionRow[] | null) ?? []
  const divisions = divisionRows.length
    ? divisionRows.map((row) => divisionSettingsFromRow(row, extras.divisions?.[row.id] ?? null))
    : fallback.divisions

  const courtRows = (courtsRes.data as CourtRow[] | null) ?? []
  const slotRows = (slotsRes.data as TimeSlotRow[] | null) ?? []

  const divisionIds = divisionRows.map((row) => row.id)
  const drawState = divisionIds.length ? await loadDrawState(supabase, divisionIds) : EMPTY_DRAW_STATE

  const entryCounts: Record<string, number> = {}
  await Promise.all(
    divisionRows.map(async (row) => {
      const { count } = await supabase
        .from('registrations')
        .select('id', { count: 'exact', head: true })
        .eq('division_id', row.id)
        .eq('status', 'approved')
      // Two approved players make one pair.
      entryCounts[row.id] = Math.floor((count ?? 0) / 2)
    }),
  )

  return {
    settings: {
      details: {
        name: tournament.name,
        tournamentDate: tournament.tournament_date,
        // Trimmed to HH:MM: the column is `time` so it arrives as
        // "11:00:00", and the <input type="time"> the console renders will
        // silently reject the seconds.
        startTime: (tournament.start_time ?? '').slice(0, 5),
        endTime: (tournament.end_time ?? '').slice(0, 5),
        venueName: tournament.venue_name ?? '',
        venueAddress: tournament.venue_address ?? '',
        description: tournament.description ?? '',
        registrationOpensAt: tournament.registration_opens_at,
        registrationClosesAt: tournament.registration_closes_at ?? fallback.details.registrationClosesAt,
        registrationCloseConfirmed: extras.details?.registrationCloseConfirmed ?? false,
        // Real columns since migration 0010, and they are what
        // `tournament_public` publishes to the landing page and /pay. The
        // extras blob is only consulted for rows saved before that migration.
        contactName: tournament.contact_name ?? extras.details?.contactName ?? '',
        contactEmail: tournament.contact_email ?? extras.details?.contactEmail ?? '',
        contactPhone: tournament.contact_phone ?? extras.details?.contactPhone ?? '',
        entryFeeCents: tournament.entry_fee_cents ?? DEFAULT_ENTRY_FEE_CENTS,
        paymentInstructions: tournament.payment_instructions ?? '',
      },
      divisions,
      courts: courtRows.length
        ? courtRows.map((row) => ({ id: row.id, name: row.name, sortOrder: row.sort_order }))
        : fallback.courts,
      timeSlots: slotRows.length
        ? slotRows.map((row) => ({
            id: row.id,
            startsAt: row.starts_at,
            endsAt: row.ends_at,
            label: row.label ?? '',
          }))
        : fallback.timeSlots,
      prizes,
    },
    users,
    drawState,
    entryCounts,
    tournamentId: tournament.id,
    currentUserId: user?.id ?? null,
    liveStatus: {
      isPublished: tournament.is_published === true,
      // Passed through, not coerced: `null` is the third answer
      // ("follow the dates"), not a missing `false`.
      isRegistrationOpen: tournament.is_registration_open ?? null,
    },
  }
}
