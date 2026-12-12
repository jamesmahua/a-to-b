import { describe, expect, it } from 'vitest'
import type { TimestampLike } from './common'
import {
  DRIVER_REJECT_REASONS,
  DRIVER_REJECT_REASON_LABELS,
  DRIVER_REJECT_REASON_TEXT,
  approvalBlockers,
  checkItemsFor,
  daysUntil,
  emptyChecks,
  isTickCurrent,
  saToday,
  type Driver,
  type DriverCheckTick,
  type DriverChecks,
} from './driver'

const ts = (iso: string): TimestampLike => {
  const date = new Date(iso)
  return { seconds: Math.floor(date.getTime() / 1000), nanoseconds: 0, toDate: () => date }
}

const tick = (at: string | null, expiry: string | null = null): DriverCheckTick => ({
  by: 'admin',
  byName: 'Admin',
  at: at ? ts(at) : null,
  expiry,
})

const checks = (items: Partial<DriverChecks['items']>, method: DriverChecks['method'] = 'video_call'): DriverChecks => ({
  method,
  startedBy: 'admin',
  startedByName: 'Admin',
  startedAt: ts('2026-12-12T08:00:00Z'),
  items: { ...emptyChecks(), ...items },
  decidedBy: null,
  decidedByName: null,
  decidedAt: null,
  rejectReason: null,
})

const driver = (over: Partial<Pick<Driver, 'approval' | 'vehicle' | 'application' | 'checks'>> = {}) =>
  ({
    approval: 'in_review',
    vehicle: { type: 'motorbike', registration: 'LW 77 AP GP' },
    application: { submittedAt: ts('2026-12-11T10:00:00Z') },
    checks: null,
    ...over,
  }) as Pick<Driver, 'approval' | 'vehicle' | 'application' | 'checks'>

const TODAY = '2026-12-12'
const allTicked = (at = '2026-12-12T09:00:00Z') =>
  checks({ identity: tick(at), rightToWork: tick(at, '2027-05-28'), licence: tick(at, '2029-03-31'), licenceDisc: tick(at, '2027-08-31') })

describe('which checks apply', () => {
  it('motorised vehicles get all four; bicycles skip licence and disc', () => {
    expect(checkItemsFor('motorbike')).toEqual(['identity', 'rightToWork', 'licence', 'licenceDisc'])
    expect(checkItemsFor('car')).toHaveLength(4)
    expect(checkItemsFor('bicycle')).toEqual(['identity', 'rightToWork'])
  })
})

describe('ticks go out of date when the driver edits', () => {
  it('a tick after the last edit is current; before it is not', () => {
    const edited = ts('2026-12-12T09:00:00Z')
    expect(isTickCurrent(tick('2026-12-12T09:30:00Z'), edited)).toBe(true)
    expect(isTickCurrent(tick('2026-12-12T08:30:00Z'), edited)).toBe(false)
  })

  it('a tick still waiting for the server time counts as current', () => {
    expect(isTickCurrent(tick(null), ts('2026-12-12T09:00:00Z'))).toBe(true)
    expect(isTickCurrent(null, null)).toBe(false)
  })
})

describe('dates', () => {
  it('uses South African time for today', () => {
    expect(saToday(new Date('2026-12-11T22:30:00Z'))).toBe('2026-12-12') // 00:30 in SA
    expect(saToday(new Date('2026-12-11T21:30:00Z'))).toBe('2026-12-11')
  })

  it('counts days to an expiry date', () => {
    expect(daysUntil('2026-12-12', TODAY)).toBe(0)
    expect(daysUntil('2027-01-11', TODAY)).toBe(30)
    expect(daysUntil('2026-12-01', TODAY)).toBe(-11)
  })
})

describe('when Approve is allowed', () => {
  it('ready once every item for the vehicle is ticked after the last edit', () => {
    expect(approvalBlockers(driver({ checks: allTicked() }), TODAY)).toEqual([])
  })

  it('needs a check started first', () => {
    expect(approvalBlockers(driver({ approval: 'applied' }), TODAY)).toEqual(['Start the check first.'])
  })

  it('lists every missing tick and the missing method', () => {
    const problems = approvalBlockers(driver({ checks: checks({ identity: tick('2026-12-12T09:00:00Z') }, null) }), TODAY)
    expect(problems).toHaveLength(4) // method + right to work + licence + disc
    expect(problems[0]).toMatch(/in person or video call/)
  })

  it('bicycles only need identity and right to work', () => {
    const bike = driver({
      vehicle: { type: 'bicycle', registration: null },
      checks: checks({ identity: tick('2026-12-12T09:00:00Z'), rightToWork: tick('2026-12-12T09:00:00Z', null) }),
    })
    expect(approvalBlockers(bike, TODAY)).toEqual([])
  })

  it('asks to re-check items ticked before the driver changed their application', () => {
    const stale = driver({ checks: allTicked('2026-12-11T09:00:00Z') }) // edited at 10:00 that day
    const problems = approvalBlockers(stale, TODAY)
    expect(problems).toHaveLength(4)
    expect(problems[0]).toMatch(/Check it again/)
  })

  it('refuses a document whose confirmed expiry has passed', () => {
    const c = allTicked()
    c.items.licenceDisc = tick('2026-12-12T09:00:00Z', '2026-11-30')
    expect(approvalBlockers(driver({ checks: c }), TODAY)).toEqual(['“Licence disc is current”: the document expired on 2026-11-30.'])
  })
})

describe('reject reasons', () => {
  it('every reason has a label for the admin and a sentence for the driver', () => {
    for (const r of DRIVER_REJECT_REASONS) {
      expect(DRIVER_REJECT_REASON_LABELS[r]).toBeTruthy()
      expect(DRIVER_REJECT_REASON_TEXT[r]).toMatch(/\.$/)
    }
  })
})
