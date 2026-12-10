import { describe, expect, it } from 'vitest'

import {
  detectPlan,
  hallDate,
  KNOCKOUT_PROGRAM,
  knockoutSlotKey,
  parsePlanKey,
  planKnockoutTimes,
  planRoundTimes,
  planStartByMatch,
} from './match-day-plan'
import { formatSlotTime } from './results-view'

// Any instant on tournament day. 13 December is daylight saving: UTC+11.
const DAY = '2026-12-13T00:50:00.000Z'

describe('match day plans', () => {
  it('runs Plan A from 11:50 am to 3:00 pm over 19 rounds', () => {
    const rounds = planRoundTimes('A', DAY, 19)
    expect(rounds).toHaveLength(19)
    expect(rounds[0].startsAt).toBe('2026-12-13T00:50:00.000Z')
    expect(formatSlotTime(rounds[0].startsAt)).toBe('11:50 am')
    expect(formatSlotTime(rounds[18].startsAt)).toBe('2:50 pm')
    expect(formatSlotTime(rounds[18].endsAt)).toBe('3:00 pm')
  })

  it('runs Plan B from 11:30 am to 3:37 pm over 19 rounds', () => {
    const rounds = planRoundTimes('B', DAY, 19)
    expect(formatSlotTime(rounds[0].startsAt)).toBe('11:30 am')
    expect(formatSlotTime(rounds[1].startsAt)).toBe('11:43 am')
    expect(formatSlotTime(rounds[18].endsAt)).toBe('3:37 pm')
  })

  it('keeps rounds back to back', () => {
    const rounds = planRoundTimes('B', DAY, 5)
    for (let i = 1; i < rounds.length; i += 1) expect(rounds[i].startsAt).toBe(rounds[i - 1].endsAt)
  })

  it('uses the hall date, not the UTC date', () => {
    // 11:30 pm UTC on the 12th is already the morning of the 13th at the hall.
    expect(hallDate('2026-12-12T23:30:00.000Z')).toBe('2026-12-13')
    expect(planRoundTimes('A', '2026-12-12T23:30:00.000Z', 1)[0].startsAt).toBe('2026-12-13T00:50:00.000Z')
  })

  it('gets the offset right outside daylight saving', () => {
    // July is standard time: UTC+10.
    expect(planRoundTimes('A', '2026-07-05T02:00:00.000Z', 1)[0].startsAt).toBe('2026-07-05T01:50:00.000Z')
  })

  it('recognises which plan the slots are on', () => {
    const starts = (plan: 'A' | 'B') => planRoundTimes(plan, DAY, 19).map((round) => round.startsAt)
    expect(detectPlan(starts('A'))).toBe('A')
    expect(detectPlan(starts('B'))).toBe('B')
  })

  it('reports no plan once a time has been edited by hand', () => {
    const starts = planRoundTimes('A', DAY, 19).map((round) => round.startsAt)
    starts[4] = '2026-12-13T01:31:00.000Z'
    expect(detectPlan(starts)).toBeNull()
    expect(detectPlan([])).toBeNull()
  })

  it('re-times each match by its round, whichever plan is live', () => {
    const live = planRoundTimes('A', DAY, 3)
    const matches = [
      { id: 'm1', stage: 'elims', slotStartsAt: live[0].startsAt },
      { id: 'm2', stage: 'elims', slotStartsAt: live[0].startsAt },
      { id: 'm3', stage: 'elims', slotStartsAt: live[2].startsAt },
      { id: 'final', stage: 'final', slotStartsAt: '2026-12-13T05:30:00.000Z' },
      { id: 'unplaced', stage: 'elims', slotStartsAt: null },
    ]
    const planB = planStartByMatch('B', matches)
    expect(formatSlotTime(planB.get('m1'))).toBe('11:30 am')
    expect(formatSlotTime(planB.get('m2'))).toBe('11:30 am')
    // Only two distinct rounds are in play here, so m3 is the second round.
    expect(formatSlotTime(planB.get('m3'))).toBe('11:43 am')
    expect(planB.has('final')).toBe(false)
    expect(planB.has('unplaced')).toBe(false)
  })

  it('reads a plan from a query value', () => {
    expect(parsePlanKey('b')).toBe('B')
    expect(parsePlanKey('A')).toBe('A')
    expect(parsePlanKey('c')).toBeNull()
    expect(parsePlanKey(undefined)).toBeNull()
  })
})

describe('knockout program', () => {
  const clock = (plan: 'A' | 'B') =>
    [...planKnockoutTimes(plan, DAY)].map(([key, time]) => `${key} ${formatSlotTime(time.startsAt)}-${formatSlotTime(time.endsAt)}`.replace(/\s(?=[ap]m)/g, ''))

  it('follows the committee program on Plan A', () => {
    expect(clock('A')).toEqual([
      'semi 3:15pm-3:30pm',
      'third_w 3:30pm-3:45pm',
      'third_m 3:45pm-4:00pm',
      'final_w 4:00pm-4:30pm',
      'final_m 4:30pm-5:00pm',
    ])
  })

  it('starts half an hour later on Plan B', () => {
    expect(clock('B')).toEqual([
      'semi 3:45pm-4:00pm',
      'third_w 4:00pm-4:15pm',
      'third_m 4:15pm-4:30pm',
      'final_w 4:30pm-5:00pm',
      'final_m 5:00pm-5:30pm',
    ])
  })

  it('never starts the semi-finals before the round robin ends', () => {
    for (const plan of ['A', 'B'] as const) {
      const lastEnd = planRoundTimes(plan, DAY, 19)[18].endsAt
      expect(new Date(planKnockoutTimes(plan, DAY).get('semi')!.startsAt).getTime()).toBeGreaterThanOrEqual(new Date(lastEnd).getTime())
    }
  })

  it('reads the part of the program from a slot name', () => {
    expect(KNOCKOUT_PROGRAM.map((part) => knockoutSlotKey(part.label))).toEqual(KNOCKOUT_PROGRAM.map((part) => part.key))
    expect(knockoutSlotKey('Round robin 4')).toBeNull()
    expect(knockoutSlotKey('Battle for 3rd')).toBeNull()
    expect(knockoutSlotKey(null)).toBeNull()
  })
})
