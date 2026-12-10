'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { EmptyNotice, MatchTable, Panel, SegmentedControl } from '@/components/results'
import {
  filterMatchesByDivision,
  groupMatchesByCourt,
  matchesForPlayerQuery,
  type PublicDivisionInfo,
  type PublicMatch,
} from '@/lib/public-data'
import {
  buildScheduleGrid,
  currentSlotKey,
  groupMatchesBySlot,
  pairItinerary,
  pairsInSchedule,
  type SlotGroup,
} from '@/lib/results-view'
import { MyDayView, PairsView, ScheduleGridView } from './ScheduleViews'
import { Sponsors } from '@/components/Sponsors'
import styles from './schedule-print.module.css'

interface ScheduleBrowserProps {
  matches: PublicMatch[]
  divisions: PublicDivisionInfo[]
}

type View = 'grid' | 'time' | 'court' | 'pairs' | 'mine'

const VIEW_OPTIONS = [
  { value: 'grid', label: 'Timetable' },
  { value: 'time', label: 'By time' },
  { value: 'court', label: 'By court' },
  { value: 'pairs', label: 'By pair' },
  { value: 'mine', label: 'My day' },
] as const

function matchCount(count: number): string {
  return count === 1 ? '1 match' : `${count} matches`
}

// --- Is the screen wide enough for the timetable? ---------------------------
// `null` on the server and during hydration, when the answer is not known yet.
const WIDE_QUERY = '(min-width: 1024px)'
function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const readWide = () => window.matchMedia(WIDE_QUERY).matches
const readWideOnServer = () => null

// --- The pair this visitor last chose, remembered on their device ------------
const PAIR_KEY = 'ss-schedule-pair'
const pairListeners = new Set<() => void>()
// Used when the browser refuses storage (private mode), so the choice still
// works for the visit even though it cannot be remembered.
let pairInMemory: string | null = null
function subscribePair(onChange: () => void) {
  pairListeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    pairListeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}
function readPair(): string | null {
  if (pairInMemory !== null) return pairInMemory
  try {
    return window.localStorage.getItem(PAIR_KEY)
  } catch {
    return null
  }
}
const readPairOnServer = () => null
function writePair(id: string) {
  pairInMemory = id
  try {
    if (id) window.localStorage.setItem(PAIR_KEY, id)
    else window.localStorage.removeItem(PAIR_KEY)
  } catch {
    // Storage is unavailable; the in-memory copy above still applies.
  }
  for (const listener of pairListeners) listener()
}

function slotTitle(group: SlotGroup) {
  if (!group.time) return group.label ?? 'Time to be confirmed'
  return (
    <>
      {group.time}
      {group.label && <span className="ml-2 text-sm font-semibold text-[var(--color-ink-soft)]">{group.label}</span>}
    </>
  )
}

export function ScheduleBrowser({ matches, divisions }: ScheduleBrowserProps) {
  const [division, setDivision] = useState<string>('all')
  const [chosenView, setChosenView] = useState<View | null>(null)
  const [query, setQuery] = useState('')
  const [showOfficials, setShowOfficials] = useState(false)
  const [showDuties, setShowDuties] = useState(true)

  const isWide = useSyncExternalStore(subscribeWide, readWide, readWideOnServer)
  const storedPair = useSyncExternalStore(subscribePair, readPair, readPairOnServer)

  // Until the visitor picks a view: the timetable on a wide screen, the list
  // on a phone. Before hydration the width is unknown, so both are rendered
  // and CSS shows the right one, which avoids a flash of the wrong layout.
  const view: View | null = chosenView ?? (isWide === null ? null : isWide ? 'grid' : 'time')

  const divisionOptions = useMemo(
    () => [{ value: 'all', label: 'All divisions' }, ...divisions.map((d) => ({ value: d.slug, label: d.name }))],
    [divisions],
  )
  const divisionNames = useMemo(() => Object.fromEntries(divisions.map((d) => [d.slug, d.name])), [divisions])

  const pairs = useMemo(() => pairsInSchedule(matches), [matches])
  const myPair = pairs.find((p) => p.id === storedPair) ?? null
  const myItems = useMemo(() => (myPair ? pairItinerary(matches, myPair.id) : []), [matches, myPair])

  const searching = query.trim().length > 0

  // By pair: every pair in the chosen division, narrowed by the search box to
  // pairs whose own name or players match.
  const pairCards = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return pairs
      .filter((p) => division === 'all' || p.division === division)
      .filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.players.toLowerCase().includes(needle))
      .map((pair) => ({ pair, items: pairItinerary(matches, pair.id) }))
  }, [pairs, division, query, matches])
  const inDivision = useMemo(
    () => filterMatchesByDivision(matches, division === 'all' ? null : division),
    [matches, division],
  )
  const hits = useMemo(() => (searching ? matchesForPlayerQuery(inDivision, query) : inDivision), [inDivision, query, searching])

  // The day's real position comes from every match, not just the filtered ones.
  const currentKey = useMemo(() => currentSlotKey(groupMatchesBySlot(matches)), [matches])
  const slotGroups = useMemo(() => groupMatchesBySlot(hits), [hits])
  const courtGroups = useMemo(() => groupMatchesByCourt(hits), [hits])
  const grid = useMemo(() => buildScheduleGrid(inDivision), [inDivision])

  // In the timetable, a search marks its hits; otherwise the visitor's own
  // pair is marked, if they have chosen one.
  const highlightIds = useMemo(() => {
    if (searching) return new Set(hits.map((m) => m.id))
    if (myItems.length > 0) return new Set(myItems.map((i) => i.match.id))
    return null
  }, [searching, hits, myItems])

  // Rounds that are over fold away once the day is under way, so the page
  // opens at the round being played. A search always shows everything it finds.
  const currentIndex = currentKey ? slotGroups.findIndex((g) => g.key === currentKey) : -1
  const finishedGroups = !searching && currentIndex > 0 ? slotGroups.slice(0, currentIndex) : []
  const openGroups = finishedGroups.length > 0 ? slotGroups.slice(currentIndex) : slotGroups

  // Name the division only when the whole court is one division.
  const courtAside = (courtMatches: readonly PublicMatch[]) => {
    const slugs = new Set(courtMatches.map((m) => m.division))
    const only = slugs.size === 1 ? divisionNames[[...slugs][0]] : undefined
    return only ? `${only} \u00b7 ${matchCount(courtMatches.length)}` : matchCount(courtMatches.length)
  }

  const slotPanel = (group: SlotGroup) => (
    <Panel
      key={group.key}
      titleId={`slot-${group.key}`}
      title={slotTitle(group)}
      aside={group.key === currentKey ? `On now · ${matchCount(group.matches.length)}` : matchCount(group.matches.length)}
    >
      <MatchTable
        matches={group.matches}
        lead="court"
        showOfficials={showOfficials}
        label={`Matches at ${group.time ?? group.label ?? 'a time to be confirmed'}`}
      />
    </Panel>
  )

  const timeList = (
    <div className="flex flex-col gap-4">
      {finishedGroups.length > 0 && (
        <details className="rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white">
          <summary className="cursor-pointer px-3 py-2 text-sm font-bold text-[var(--color-plum)]">
            Finished rounds ({finishedGroups.length})
          </summary>
          <div className="flex flex-col gap-4 border-t border-[var(--color-line)] p-3">{finishedGroups.map(slotPanel)}</div>
        </details>
      )}
      {openGroups.map(slotPanel)}
    </div>
  )

  const gridView = <ScheduleGridView grid={grid} currentKey={currentKey} highlightIds={highlightIds} />

  const controlLabel = 'text-xs font-bold uppercase tracking-wide text-[var(--color-ink-soft)]'
  const fieldClass =
    'w-full rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white px-3 py-2 text-sm focus:border-[var(--color-brand-lilac-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-lilac-light)] sm:max-w-sm'

  const pairSelect = (
    <label className="flex flex-col gap-1">
      <span className={controlLabel}>Your pair</span>
      <select value={myPair?.id ?? ''} onChange={(e) => writePair(e.target.value)} className={fieldClass}>
        <option value="">Choose your pair</option>
        {divisions.map((d) => (
          <optgroup key={d.slug} label={d.name}>
            {pairs
              .filter((p) => p.division === d.slug)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </label>
  )

  let status: string
  if (view === 'mine') {
    status = myPair ? 'Your choice is remembered on this device.' : 'Pick a pair to see its day.'
  } else if (view === 'pairs') {
    status = `Showing ${pairCards.length === 1 ? '1 pair' : `${pairCards.length} pairs`}`
  } else if (searching) {
    status = `${matchCount(hits.length)} for “${query.trim()}”`
  } else if (view !== 'time' && view !== 'court' && myPair) {
    status = `Showing ${matchCount(inDivision.length)}. Marked: matches ${myPair.name} plays or officiates.`
  } else {
    status = `Showing ${matchCount(hits.length)}`
  }

  return (
    <div className="flex flex-col gap-5">
      <div
        data-print-hide
        className="flex flex-col gap-3 rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white p-3"
      >
        <SegmentedControl label="View" options={VIEW_OPTIONS} value={view} onChange={setChosenView} />
        {view === 'mine' ? (
          pairSelect
        ) : (
          <>
            <SegmentedControl label="Filter by division" options={divisionOptions} value={division} onChange={setDivision} />
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
              <label className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-sm">
                <span className={controlLabel}>Find a pair or player</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Type a pair or player name"
                  className={fieldClass}
                />
              </label>
              {view === 'pairs' && (
                <label className="flex items-center gap-2 pb-2 text-sm font-semibold text-[var(--color-ink-soft)]">
                  <input
                    type="checkbox"
                    checked={showDuties}
                    onChange={(e) => setShowDuties(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-ink)]"
                  />
                  Show duties and breaks
                </label>
              )}
              {(view === 'time' || view === 'court') && (
                <label className="flex items-center gap-2 pb-2 text-sm font-semibold text-[var(--color-ink-soft)]">
                  <input
                    type="checkbox"
                    checked={showOfficials}
                    onChange={(e) => setShowOfficials(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-ink)]"
                  />
                  Show officials
                </label>
              )}
            </div>
          </>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-xs text-[var(--color-ink-muted)]">
            {status}
          </p>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-[var(--radius-sm)] border border-[var(--color-ink)] bg-[var(--color-ink)] px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ink)]"
          >
            Print this view
          </button>
        </div>
      </div>

      <div className={styles.printOnly}>
        <Sponsors variant="print" className="mb-2" />
      </div>
      <p className={styles.printOnly}>
        <span className="text-lg font-extrabold">Match schedule</span>
        {division !== 'all' && divisionNames[division] ? ` \u00b7 ${divisionNames[division]}` : ''}
        {view === 'pairs' ? ' \u00b7 by pair' : view === 'court' ? ' \u00b7 by court' : view === 'mine' && myPair ? ` \u00b7 ${myPair.name}` : ''}
      </p>

      <div className={styles.printArea}>

      {matches.length === 0 ? (
        <EmptyNotice
          title="No matches scheduled yet"
          description="The timetable will appear here once the draw is published."
        />
      ) : view === 'mine' ? (
        <MyDayView pair={myPair} items={myItems} />
      ) : view === 'pairs' ? (
        pairCards.length === 0 ? (
          <EmptyNotice title="No pairs found" description="Check the spelling, or clear the search and division filter." />
        ) : (
          <PairsView
            pairs={pairCards}
            matches={matches}
            divisionNames={divisionNames}
            showDuties={showDuties}
            gridClassName={styles.pairGrid}
            cardClassName={styles.pairCard}
          />
        )
      ) : (view === 'time' || view === 'court') && hits.length === 0 ? (
        <EmptyNotice title="No matches found" description="Check the spelling, or clear the search and division filter." />
      ) : view === null ? (
        <>
          <div className="hidden lg:block">{gridView}</div>
          <div className="lg:hidden">{timeList}</div>
        </>
      ) : view === 'grid' ? (
        gridView
      ) : view === 'time' ? (
        timeList
      ) : (
        <div className="flex flex-col gap-4">
          {courtGroups.map((group) => (
            <Panel
              key={group.court}
              titleId={`court-${group.court.replace(/\s+/g, '-').toLowerCase()}`}
              title={group.court}
              aside={courtAside(group.matches)}
            >
              <MatchTable matches={group.matches} lead="time" showOfficials={showOfficials} label={`Matches on ${group.court}`} />
            </Panel>
          ))}
        </div>
      )}
      </div>
    </div>
  )
}
