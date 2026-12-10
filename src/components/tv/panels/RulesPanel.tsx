import { PanelShell } from './UpNextPanel'
import { RacketIcon, ShuttlecockIcon, SnowflakeIcon } from '@/components/icons'

const RULES: { icon: typeof RacketIcon; text: string }[] = [
  {
    icon: ShuttlecockIcon,
    text: 'Round robin elimination games are first to 21 points, no deuce.',
  },
  {
    icon: RacketIcon,
    text: 'Semi-finals and Battle for 3rd are first to 21 with deuce. The Championship is first to 30, no deuce, change ends at 15.',
  },
  {
    icon: SnowflakeIcon,
    text: 'Late or no-show players forfeit the match — please be courtside 5 minutes early.',
  },
  {
    icon: ShuttlecockIcon,
    text: "The next match's players officiate this one as umpire, scoresheet and line judges.",
  },
  {
    icon: RacketIcon,
    text: 'Umpire and line judge calls are final.',
  },
]

/** Rotating rules-reminder slide for the side panel. */
export function RulesPanel() {
  return (
    <PanelShell title="Rules Reminder">
      <ul className="flex h-full flex-col gap-[clamp(0.6rem,1.2vh,1rem)]">
        {RULES.map((rule, i) => {
          const Icon = rule.icon
          return (
            <li key={i} className="flex flex-1 items-center gap-3">
              <Icon className="h-[1.4em] w-[1.4em] shrink-0 text-[var(--color-brand-mint)]" />
              <span className="text-[clamp(1.05rem,1.5vw,1.6rem)] font-semibold leading-snug text-frost/90">
                {rule.text}
              </span>
            </li>
          )
        })}
      </ul>
    </PanelShell>
  )
}
