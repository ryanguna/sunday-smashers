import { describe, expect, it } from 'vitest'

import { isTournamentDayOrLater, practiceResetAllowed } from './practice-reset'

// First round on Sunday 13 December 2026, 11:30 am Melbourne (UTC+11).
const FIRST = '2026-12-13T00:30:00Z'

describe('practiceResetAllowed', () => {
  it('is allowed before, on and after tournament day', () => {
    expect(practiceResetAllowed(FIRST)).toBe(true)
  })

  it('is refused when the first round has no readable time', () => {
    expect(practiceResetAllowed('not a date')).toBe(false)
  })
})

describe('isTournamentDayOrLater', () => {
  it('is false until the end of the day before, Melbourne time', () => {
    expect(isTournamentDayOrLater(FIRST, new Date('2026-12-10T06:00:00Z'))).toBe(false)
    expect(isTournamentDayOrLater(FIRST, new Date('2026-12-12T12:59:00Z'))).toBe(false)
  })

  it('is true from midnight on tournament day', () => {
    expect(isTournamentDayOrLater(FIRST, new Date('2026-12-12T13:00:00Z'))).toBe(true)
    expect(isTournamentDayOrLater(FIRST, new Date('2026-12-13T02:00:00Z'))).toBe(true)
    expect(isTournamentDayOrLater(FIRST, new Date('2026-12-20T00:00:00Z'))).toBe(true)
    expect(isTournamentDayOrLater('not a date', new Date('2026-12-13T02:00:00Z'))).toBe(false)
  })
})
