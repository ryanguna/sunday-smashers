import type { Metadata } from 'next'
import { TournamentBoard, type SceneKey } from '@/components/tv/TournamentBoard'
import { PageGate } from '@/components/PageGate'
import { getBrackets, getSchedule, getStandings } from '@/lib/public-data'
import { buildTvBoard } from '@/lib/tv/board'
import { loadPublicTournamentConfig } from '@/lib/tournament-config'
import { formatTournamentDateLabel } from '@/lib/tournament'

export const metadata: Metadata = {
  title: 'Tournament Board — Courtside TV',
}

export const dynamic = 'force-dynamic'

const SCENES: readonly SceneKey[] = ['standings', 'results', 'records', 'knockout', 'podium', 'sponsors', 'memes']

/**
 * `/tv` — the tournament board for the hall TV.
 *
 * One screen for the whole room: what is on each court and who is next, and a
 * rotating panel of standings, latest results, records and the knockout
 * picture. It is built from recorded results, so it stays right whether a
 * match is scored in the app or on paper and entered at the reception desk.
 *
 * A single court's full-screen scoreboard is still at `/tv/[court]`.
 */
export default async function TvBoardPage({
  searchParams,
}: {
  searchParams: Promise<{ scene?: string }>
}) {
  const [{ scene }, matches, standings, brackets, { dates }] = await Promise.all([
    searchParams,
    getSchedule(),
    getStandings(),
    getBrackets(),
    // The screen runs unattended all day, so it shows the date the organiser
    // actually saved rather than the one that was seeded.
    loadPublicTournamentConfig(),
  ])

  const board = buildTvBoard({ matches, standings, brackets })
  const fixedScene = SCENES.find((key) => key === scene) ?? null

  return (
    <PageGate pageKey="tv">
      <TournamentBoard
        board={board}
        dateLabel={formatTournamentDateLabel(dates.tournamentDate)}
        fixedScene={fixedScene}
      />
    </PageGate>
  )
}
