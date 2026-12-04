import type { Metadata } from 'next'
import { ResultsPageHeader } from '@/components/results'
import { getDivisions, getLiveMatches } from '@/lib/public-data'
import { LiveScores } from './LiveScores'
import { PageGate } from '@/components/PageGate'

export const metadata: Metadata = {
  title: 'Live Scores',
  description: 'Live scores from the courts at the Sunday Smashers Christmas Mini Tournament.',
}

export const dynamic = 'force-dynamic'

export default async function LivePage() {
  const [matches, divisions] = await Promise.all([getLiveMatches(), getDivisions()])
  const divisionNames = Object.fromEntries(divisions.map((d) => [d.slug, d.name]))

  return (
    <PageGate pageKey="live">
      <main className="mx-auto max-w-5xl px-4 pt-10 pb-20 sm:px-6">
        <ResultsPageHeader
          title="Live Scores"
          description="Matches in play, by division. Scores update by themselves."
        />
        <section aria-label="Live matches" className="mt-5">
          <LiveScores initial={matches} divisionNames={divisionNames} />
        </section>
      </main>
    </PageGate>
  )
}
