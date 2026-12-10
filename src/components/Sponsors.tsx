import Image from 'next/image'
import { SPONSORS, SPONSORS_HEADING } from '@/lib/sponsors'
import { cn } from '@/lib/cn'

/**
 * The sponsors, wherever they are shown. One component so the home page, the
 * footer, the TV and the printed sheets can never list different sponsors.
 *
 * - `feature`: the home page block, large tiles.
 * - `footer`: a compact row on every page.
 * - `tv`: tiles that fill the rotating panel on the hall screen.
 * - `strip`: one row of logos for the foot of the hall screen. Sized in `em`,
 *   so it follows the screen's own text size.
 * - `print`: one thin line for paperwork. Plain `<img>` loaded eagerly,
 *   because a lazy image below the fold is missing from the printout.
 */
export function Sponsors({
  variant,
  className,
  logoHeightMm = 9,
}: {
  variant: 'feature' | 'footer' | 'tv' | 'strip' | 'print'
  className?: string
  /** Print only. Paper is sized in millimetres, not pixels. */
  logoHeightMm?: number
}) {
  if (variant === 'print') {
    return (
      <div
        className={cn('flex items-center justify-center gap-3 text-[10px] font-bold uppercase tracking-wider', className)}
        style={{ breakInside: 'avoid' }}
      >
        <span>{SPONSORS_HEADING}</span>
        {SPONSORS.map((sponsor) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={sponsor.key}
            src={sponsor.logo}
            alt={sponsor.name}
            loading="eager"
            style={{ height: `${logoHeightMm}mm`, width: 'auto' }}
          />
        ))}
      </div>
    )
  }

  if (variant === 'strip') {
    return (
      <div className={cn('flex items-center gap-[0.9em] rounded-[0.6em] bg-white px-[0.9em] py-[0.35em] shadow-sm ring-1 ring-black/5', className)}>
        <span className="text-[0.85em] font-bold uppercase tracking-wider" style={{ color: '#1b1230' }}>
          {SPONSORS_HEADING}
        </span>
        <ul aria-label="Sponsors" className="flex list-none items-center gap-[0.9em]">
          {SPONSORS.map((sponsor) => (
            <li key={sponsor.key} className="flex">
              <Image
                src={sponsor.logo}
                alt={sponsor.name}
                width={sponsor.width}
                height={sponsor.height}
                sizes="160px"
                className="h-[2.8em] w-auto object-contain"
              />
            </li>
          ))}
        </ul>
      </div>
    )
  }

  const captioned = variant !== 'footer'
  const tile = {
    feature: 'h-44 gap-2 p-3 sm:h-52 sm:p-4',
    footer: 'h-16 p-2 sm:h-20',
    tv: 'h-full min-h-0 gap-[0.4em] p-[4%]',
  }[variant]

  return (
    <ul
      aria-label="Sponsors"
      className={cn(
        'grid list-none',
        variant === 'feature' && 'grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4',
        variant === 'footer' && 'grid-cols-4 gap-2 sm:gap-3',
        variant === 'tv' && 'h-full grid-cols-2 grid-rows-2 gap-[clamp(0.5rem,1.2vh,1rem)]',
        className,
      )}
    >
      {SPONSORS.map((sponsor) => (
        <li
          key={sponsor.key}
          className={cn(
            'flex flex-col items-center justify-center rounded-[var(--radius-md)] bg-white shadow-sm ring-1 ring-black/5',
            tile,
          )}
        >
          <Image
            src={sponsor.logo}
            alt={captioned ? '' : sponsor.name}
            width={sponsor.width}
            height={sponsor.height}
            sizes={variant === 'footer' ? '160px' : '(min-width: 1024px) 260px, 45vw'}
            className="min-h-0 w-full flex-1 object-contain"
          />
          {captioned && (
            // The script logos are hard to read from a distance, so the name
            // is spelled out underneath. Dark ink set explicitly: the TV
            // panel's text is light, and this tile is white.
            <p
              className={cn(
                'shrink-0 text-center font-bold leading-tight',
                variant === 'tv' ? 'text-[clamp(0.75rem,1vw,1.1rem)]' : 'text-xs sm:text-sm',
              )}
              style={{ color: '#1b1230' }}
            >
              {sponsor.name}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}
