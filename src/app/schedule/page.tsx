import type { Metadata } from 'next'
import { ResultsPageHeader } from '@/components/results'
import { getDivisions, getSchedule } from '@/lib/public-data'
import { slotZoneLabel } from '@/lib/results-view'
import { ScheduleBrowser } from './ScheduleBrowser'
import { PageGate } from '@/components/PageGate'

export const metadata: Metadata = {
  title: 'Schedule',
  description:
    'The full match timetable for the Sunday Smashers Christmas Mini Tournament — by court and time slot, with the duty roster for each match.',
}

export const dynamic = 'force-dynamic'

export default async function SchedulePage() {
  const [matches, divisions] = await Promise.all([getSchedule(), getDivisions()])
  const zone = slotZoneLabel(matches.find((m) => m.slotStartsAt)?.slotStartsAt)

  return (
    <PageGate pageKey="schedule">
      <main className="mx-auto max-w-5xl px-4 pt-10 pb-20 sm:px-6">
        <div data-print-hide>
          <ResultsPageHeader
            title="Match Schedule"
            description="Every match by time slot and court. Officials come from the pairs playing next on that court. Use By pair or My day to see when you play and when you officiate. A pair that is late or does not show forfeits."
            meta={zone ? `All times are ${zone} (Sydney and Melbourne time).` : undefined}
          />
        </div>
        <section aria-label="Full match schedule" className="mt-5">
          <ScheduleBrowser matches={matches} divisions={divisions} />
        </section>
      </main>
    </PageGate>
  )
}
