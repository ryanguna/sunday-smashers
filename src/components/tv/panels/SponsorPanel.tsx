import { PanelShell } from './UpNextPanel'
import { Sponsors } from '@/components/Sponsors'
import { GiftIcon } from '@/components/icons'

/** The sponsors' slide in the hall screen's panel rotation. */
export function SponsorPanel() {
  return (
    <PanelShell title="Proudly supported by">
      <div className="flex h-full flex-col gap-[clamp(0.75rem,2vh,1.5rem)]">
        <div className="min-h-0 flex-1">
          <Sponsors variant="tv" />
        </div>
        <p className="flex shrink-0 items-center justify-center gap-1.5 text-[clamp(0.8rem,1vw,1.05rem)] text-frost/70">
          <GiftIcon className="h-4 w-4" /> Thank you to our sponsors for making today possible.
        </p>
      </div>
    </PanelShell>
  )
}
