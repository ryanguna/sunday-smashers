'use client'

import { useMemo, useState } from 'react'
import { EmptyNotice, MatchTable, Panel, SegmentedControl } from '@/components/results'
import {
  filterMatchesByDivision,
  groupMatchesByCourt,
  matchesForPlayerQuery,
  type PublicDivisionInfo,
  type PublicMatch,
} from '@/lib/public-data'
import { groupMatchesBySlot } from '@/lib/results-view'

interface ScheduleBrowserProps {
  matches: PublicMatch[]
  divisions: PublicDivisionInfo[]
}

type View = 'time' | 'court'

const VIEW_OPTIONS = [
  { value: 'time', label: 'By time' },
  { value: 'court', label: 'By court' },
] as const

function matchCount(count: number): string {
  return count === 1 ? '1 match' : `${count} matches`
}

export function ScheduleBrowser({ matches, divisions }: ScheduleBrowserProps) {
  const [division, setDivision] = useState<string>('all')
  const [view, setView] = useState<View>('time')
  const [query, setQuery] = useState('')

  const divisionOptions = useMemo(
    () => [{ value: 'all', label: 'All divisions' }, ...divisions.map((d) => ({ value: d.slug, label: d.name }))],
    [divisions],
  )

  const searching = query.trim().length > 0
  const shown = useMemo(() => {
    const inDivision = filterMatchesByDivision(matches, division === 'all' ? null : division)
    return searching ? matchesForPlayerQuery(inDivision, query) : inDivision
  }, [matches, division, query, searching])

  const slotGroups = useMemo(() => groupMatchesBySlot(shown), [shown])
  const courtGroups = useMemo(() => groupMatchesByCourt(shown), [shown])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white p-3">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            label="Filter by division"
            options={divisionOptions}
            value={division}
            onChange={setDivision}
          />
          <SegmentedControl label="Group matches" options={VIEW_OPTIONS} value={view} onChange={setView} />
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold uppercase tracking-wide text-[var(--color-ink-soft)]">
            Find a pair or player
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a pair or player name"
            className="w-full rounded-[var(--radius-sm)] border border-[var(--color-brand-lilac)] bg-white px-3 py-2 text-sm focus:border-[var(--color-brand-lilac-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-lilac-light)] sm:max-w-sm"
          />
        </label>
        <p role="status" className="text-xs text-[var(--color-ink-muted)]">
          {searching
            ? `${matchCount(shown.length)} for “${query.trim()}”`
            : `Showing ${matchCount(shown.length)}`}
        </p>
      </div>

      {matches.length === 0 ? (
        <EmptyNotice
          title="No matches scheduled yet"
          description="The timetable will appear here once the draw is published."
        />
      ) : shown.length === 0 ? (
        <EmptyNotice title="No matches found" description="Check the spelling, or clear the search and division filter." />
      ) : view === 'time' ? (
        <div className="flex flex-col gap-4">
          {slotGroups.map((group) => (
            <Panel
              key={group.key}
              titleId={`slot-${group.key}`}
              title={
                group.time ? (
                  <>
                    {group.time}
                    {group.label && (
                      <span className="ml-2 text-sm font-semibold text-[var(--color-ink-soft)]">{group.label}</span>
                    )}
                  </>
                ) : (
                  (group.label ?? 'Time to be confirmed')
                )
              }
              aside={matchCount(group.matches.length)}
            >
              <MatchTable
                matches={group.matches}
                lead="court"
                label={`Matches at ${group.time ?? group.label ?? 'a time to be confirmed'}`}
              />
            </Panel>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {courtGroups.map((group) => (
            <Panel
              key={group.court}
              titleId={`court-${group.court.replace(/\s+/g, '-').toLowerCase()}`}
              title={group.court}
              aside={matchCount(group.matches.length)}
            >
              <MatchTable matches={group.matches} lead="time" label={`Matches on ${group.court}`} />
            </Panel>
          ))}
        </div>
      )}
    </div>
  )
}
