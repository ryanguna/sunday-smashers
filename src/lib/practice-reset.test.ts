import { describe, expect, it } from 'vitest'

import { practiceResetAllowed } from './practice-reset'

// First game on Sunday 13 December 2026 at 11:50 am in Melbourne (UTC+11).
const FIRST = '2026-12-13T00:50:00Z'

describe('practiceResetAllowed', () => {
  it('allows a reset on the days before the tournament', () => {
    expect(practiceResetAllowed(FIRST, new Date('2026-12-10T06:00:00Z'))).toBe(true)
    // 11:59 pm on Saturday in Melbourne.
    expect(practiceResetAllowed(FIRST, new Date('2026-12-12T12:59:00Z'))).toBe(true)
  })

  it('refuses from midnight on tournament day, Melbourne time', () => {
    // 12:00 am Sunday in Melbourne is still Saturday in UTC.
    expect(practiceResetAllowed(FIRST, new Date('2026-12-12T13:00:00Z'))).toBe(false)
    expect(practiceResetAllowed(FIRST, new Date('2026-12-13T02:00:00Z'))).toBe(false)
  })

  it('refuses after the tournament and when the date is unreadable', () => {
    expect(practiceResetAllowed(FIRST, new Date('2026-12-20T00:00:00Z'))).toBe(false)
    expect(practiceResetAllowed('not a date', new Date('2026-12-10T00:00:00Z'))).toBe(false)
  })
})
