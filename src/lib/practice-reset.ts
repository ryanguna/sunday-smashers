/**
 * Rules for the practice reset: the button that wipes test results so the
 * organisers can rehearse the day again.
 *
 * It deletes results, so it must never run once the tournament is under way.
 * The check is a plain date comparison in the tournament's own time zone,
 * kept here so it can be tested without a database.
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

/**
 * True until the end of the day before the tournament. From midnight on
 * tournament day the reset is refused, whatever anyone types.
 */
export function practiceResetAllowed(firstRoundStartsAt: string, now: Date = new Date()): boolean {
  const first = new Date(firstRoundStartsAt)
  if (Number.isNaN(first.getTime())) return false
  return localDay(now) < localDay(first)
}
