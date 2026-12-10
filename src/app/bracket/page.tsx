import type { Metadata } from 'next'
import { Tabs } from '@/components/ui'
import { EmptyNotice, MatchTable, Panel, ResultsPageHeader } from '@/components/results'
import {
  getBrackets,
  showsScore,
  teamDisplayName,
  type PublicBracket,
  type PublicKnockoutFixture,
  type PublicTeam,
} from '@/lib/public-data'
import { formatSlotTime } from '@/lib/results-view'
import { cn } from '@/lib/cn'
import { PageGate } from '@/components/PageGate'
import { knockoutRulesText } from '@/lib/draw'

export const metadata: Metadata = {
  title: 'Bracket',
  description:
    'The semis and finals bracket for the Sunday Smashers Christmas Mini Tournament — M1, M2, Battle for 3rd and the Championship.',
}

export const dynamic = 'force-dynamic'

function FixtureSlot({ fixture, side }: { fixture: PublicKnockoutFixture; side: 'A' | 'B' }) {
  const team = side === 'A' ? fixture.teamA : fixture.teamB
  const source = side === 'A' ? fixture.sourceA : fixture.sourceB
  const match = fixture.match
  const isWinner = match?.winnerTeamId != null && team != null && match.winnerTeamId === team.id
  const score = match && showsScore(match.status) ? (side === 'A' ? match.scoreA : match.scoreB) : null

  return (
    <div className="flex items-stretch text-sm">
      <span
        className={cn(
          'min-w-0 flex-1 truncate px-2 py-1.5',
          isWinner ? 'font-bold text-[var(--color-plum)]' : 'text-[var(--color-ink)]',
          !team && 'italic text-[var(--color-ink-muted)]'
        )}
      >
        {teamDisplayName(team, source)}
      </span>
      <span
        className={cn(
          'flex w-9 shrink-0 items-center justify-center border-l border-[var(--color-line)] tabular-nums',
          isWinner
            ? 'bg-[var(--color-success-bg)] font-bold text-[var(--color-success)]'
            : 'bg-[var(--color-frost-100)] text-[var(--color-ink-soft)]'
        )}
      >
        {score ?? <span aria-hidden="true">&nbsp;</span>}
      </span>
    </div>
  )
}

/** One bracket box: a caption line, then the two pairs with their scores. */
function FixtureNode({ fixture }: { fixture: PublicKnockoutFixture }) {
  const match = fixture.match
  const when = match ? formatSlotTime(match.slotStartsAt) : null
  const where = match ? [match.court, when].filter(Boolean).join(', ') : ''
  return (
    <div className="w-full">
      <p className="mb-1 flex items-baseline justify-between gap-2 text-[11px] text-[var(--color-ink-muted)]">
        <span className="font-bold uppercase tracking-wide text-[var(--color-ink-soft)]">{fixture.label}</span>
        {where && <span>{where}</span>}
      </p>
      <div className="divide-y divide-[var(--color-line)] overflow-hidden rounded-[4px] border border-[var(--color-brand-lilac-dark)] bg-white">
        <FixtureSlot fixture={fixture} side="A" />
        <FixtureSlot fixture={fixture} side="B" />
      </div>
    </div>
  )
}

function RoundHeading({ children }: { children: string }) {
  return (
    <p className="border-b border-[var(--color-brand-lilac)] bg-[var(--color-frost-100)] px-2 py-1 text-center text-xs font-bold uppercase tracking-wide text-[var(--color-ink-soft)]">
      {children}
    </p>
  )
}

const PLACE_TONE = [
  'bg-[var(--color-brand-gold)] text-[var(--color-plum)]',
  'bg-[var(--color-frost-200)] text-[var(--color-plum)]',
  'bg-[var(--color-brand-peach)] text-[var(--color-plum)]',
  'bg-white text-[var(--color-ink-soft)]',
] as const

function Placings({ placings }: { placings: PublicBracket['placings'] }) {
  const rows: { place: string; team: PublicTeam | null }[] = [
    { place: '1st', team: placings.champion },
    { place: '2nd', team: placings.runnerUp },
    { place: '3rd', team: placings.third },
    { place: '4th', team: placings.fourth },
  ]
  return (
    <table className="w-full border-collapse text-left text-sm">
      <thead className="sr-only">
        <tr>
          <th scope="col">Place</th>
          <th scope="col">Pair</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--color-line)]">
        {rows.map((row, i) => (
          <tr key={row.place}>
            <td className={cn('w-16 px-3 py-2 text-center font-bold', PLACE_TONE[i])}>{row.place}</td>
            <td className="px-3 py-2">
              <p className="font-bold text-[var(--color-plum)]">{row.team?.name ?? 'To be decided'}</p>
              {row.team && (
                <p className="text-[11px] text-[var(--color-ink-muted)]">
                  {row.team.players.map((p) => p.name).join(' / ')}
                </p>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DivisionBracket({ bracket }: { bracket: PublicBracket }) {
  const m1 = bracket.fixtures.find((f) => f.key === 'M1')
  const m2 = bracket.fixtures.find((f) => f.key === 'M2')
  const third = bracket.fixtures.find((f) => f.key === 'THIRD')
  const final = bracket.fixtures.find((f) => f.key === 'FINAL')
  const hasSemis = Boolean(m1 || m2)
  const played = bracket.fixtures.flatMap((f) => (f.match ? [f.match] : []))
  const slug = bracket.division.slug

  return (
    <div className="flex flex-col gap-4">
      {bracket.placings.champion && (
        <Panel titleId={`placings-${slug}`} title="Final placings">
          <Placings placings={bracket.placings} />
        </Panel>
      )}

      <Panel
        titleId={`bracket-${slug}`}
        title="Bracket"
        aside={`Semi-finals and Battle for 3rd: ${knockoutRulesText('semi', bracket.division.finalsRules).toLowerCase()}. Championship: ${knockoutRulesText('final', bracket.division.finalsRules).toLowerCase()}`}
      >
        <div className="relative overflow-x-auto">
          <div
            className={cn(
              'grid min-w-[30rem] p-3',
              hasSemis ? 'grid-cols-[1fr_2.5rem_1fr]' : 'grid-cols-1 sm:max-w-sm'
            )}
          >
            {hasSemis && (
              <>
                <div className="flex flex-col">
                  <RoundHeading>Semi-finals</RoundHeading>
                  <div className="flex flex-1 flex-col justify-around gap-6 py-4">
                    {m1 && <FixtureNode fixture={m1} />}
                    {m2 && <FixtureNode fixture={m2} />}
                  </div>
                </div>
                {/* Connector: a bracket joining the two semis, then a stub into the final. */}
                <div className="flex flex-col" aria-hidden="true">
                  <div className="h-[1.5625rem] shrink-0" />
                  <div className="grid flex-1 translate-y-[0.6rem] grid-cols-2 py-4">
                    <div className="my-[25%] flex flex-col">
                      <div className="flex-1 border-y-2 border-r-2 border-[var(--color-brand-lilac-dark)]" />
                    </div>
                    <div className="flex flex-col">
                      <div className="flex-1 border-b-2 border-[var(--color-brand-lilac-dark)]" />
                      <div className="flex-1" />
                    </div>
                  </div>
                </div>
              </>
            )}
            <div className="flex flex-col">
              <RoundHeading>Final</RoundHeading>
              <div className="flex flex-1 flex-col justify-center py-4">{final && <FixtureNode fixture={final} />}</div>
            </div>
          </div>
        </div>
        {third && (
          <div className="border-t border-[var(--color-line)] p-3">
            <div className="max-w-[15rem]">
              <FixtureNode fixture={third} />
            </div>
          </div>
        )}
      </Panel>

      {played.length > 0 && (
        <Panel titleId={`details-${slug}`} title="Match details">
          <MatchTable matches={played} lead="court-and-time" label="Knockout matches" />
        </Panel>
      )}
    </div>
  )
}

export default async function BracketPage() {
  const brackets = await getBrackets()

  return (
    <PageGate pageKey="bracket">
      <main className="mx-auto max-w-5xl px-4 pt-10 pb-20 sm:px-6">
        <ResultsPageHeader
          title="Semi-Finals and Finals"
          description="The top pairs from the round robin go through. Semi-final 1 is rank 1 against rank 4, and semi-final 2 is rank 2 against rank 3. The winners play for the championship and the losers play for third place."
        />

        <section aria-label="Knockout brackets" className="mt-5">
          {brackets.length === 0 ? (
            <EmptyNotice
              title="The bracket is not set yet"
              description="It fills in once the round-robin standings are final."
            />
          ) : (
            <Tabs
              variant="line"
              items={brackets.map((bracket) => ({
                id: bracket.division.slug,
                label: bracket.division.name,
                content: <DivisionBracket bracket={bracket} />,
              }))}
            />
          )}
        </section>
      </main>
    </PageGate>
  )
}
