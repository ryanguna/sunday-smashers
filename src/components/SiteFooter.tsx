import Link from 'next/link'
import { Sponsors } from '@/components/Sponsors'
import { SPONSORS_HEADING } from '@/lib/sponsors'
import { ShuttlecockIcon, HollyIcon } from '@/components/icons'
import { formatTournamentDateLabel } from '@/lib/tournament'
import { loadPublicTournamentConfig } from '@/lib/tournament-config'
import { FOOTER_LINKS } from '@/components/site-nav'
import { visibleNavLinks, type SitePageVisibility } from '@/lib/site-pages'

/**
 * `visibility` is passed down from the root layout rather than fetched here so
 * the footer and the header are guaranteed to be reading the same answer — a
 * page hidden from one but not the other is exactly the drift `site-nav.ts`
 * exists to prevent.
 *
 * The date is fetched here instead of threaded through, because the header
 * doesn't show one so there is no pair to keep in agreement.
 * `loadPublicTournamentConfig` is cached and reads no cookies, so awaiting it
 * in the footer does not push every route into dynamic rendering.
 */
export async function SiteFooter({ visibility }: { visibility?: SitePageVisibility }) {
  const footerLinks = visibleNavLinks(FOOTER_LINKS, visibility)
  const { dates } = await loadPublicTournamentConfig()
  const dateLabel = formatTournamentDateLabel(dates.tournamentDate)
  return (
    <footer className="relative z-10 mt-16 border-t border-white/60 bg-frost-glass">
      <div className="border-b border-white/60 px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <p className="mb-3 text-center text-xs font-bold uppercase tracking-widest text-[var(--color-ink-soft)]">
            {SPONSORS_HEADING}
          </p>
          <Sponsors variant="footer" />
        </div>
      </div>
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:justify-between">
        <div className="max-w-sm">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[image:var(--gradient-candy)] text-[var(--color-plum)]"
            >
              <ShuttlecockIcon size={18} />
            </span>
            <span className="font-[family-name:var(--font-heading)] text-lg font-extrabold text-[var(--color-plum)]">
              Sunday Smashers
            </span>
          </div>
          <p className="mt-3 text-sm text-[var(--color-ink-muted)]">
            The Christmas Mini Tournament — {dateLabel}. Smash. Compete. Celebrate.
          </p>
        </div>

        <nav
          aria-label="Footer"
          className="grid grid-cols-2 gap-x-8 gap-y-0.5 sm:grid-cols-3 lg:grid-cols-4"
        >
          {footerLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              // A block of navigation, not prose, so WCAG 2.5.8's
              // "inline in a sentence" exemption does not apply. The text is
              // 20px tall; the vertical padding brings the tap target to 32px
              // without changing the visual rhythm (the row gap shrank to
              // compensate).
              className="-mx-2 inline-flex min-h-[32px] items-center rounded-[var(--radius-sm)] px-2 text-sm font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-brand-pink-dark)]"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t border-white/60 px-4 py-4 sm:px-6">
        <p className="mx-auto flex max-w-6xl items-center justify-center gap-1.5 text-center text-xs text-[var(--color-ink-muted)]">
          <HollyIcon size={14} className="text-[var(--color-brand-holly)]" aria-hidden="true" />
          &copy; 2026 Sunday Smashers. Let the Christmas smashes begin!
        </p>
      </div>
    </footer>
  )
}
