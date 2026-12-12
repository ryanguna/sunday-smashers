/**
 * Rules for the practice reset: the button that wipes test results so the
 * organisers can rehearse the day again.
 *
 * It deletes results. It used to switch itself off on tournament day, but the
 * committee asked to keep it as a last resort on the day, so it now stays
 * available and the page shows a louder warning from tournament day onwards.
 * The typed word is the guard.
 */

export const PRACTICE_RESET_WORD = 'RESET'
const TOURNAMENT_TIME_ZONE = 'Australia/Melbourne'

/** Calendar date (YYYY-MM-DD) of an instant, in the tournament's time zone. */
function localDay(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TOURNAMENT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant)
}

/** True whenever the first round has a readable start time, on any day. */
export function practiceResetAllowed(firstRoundStartsAt: string): boolean {
  return !Number.isNaN(new Date(firstRoundStartsAt).getTime())
}

/** True from midnight on tournament day: results on the site are now real. */
export function isTournamentDayOrLater(firstRoundStartsAt: string, now: Date = new Date()): boolean {
  const first = new Date(firstRoundStartsAt)
  if (Number.isNaN(first.getTime())) return false
  return localDay(now) >= localDay(first)
}
