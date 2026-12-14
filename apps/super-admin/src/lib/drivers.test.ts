import { describe, expect, it } from 'vitest'
import { emptyChecks, type Driver, type TimestampLike } from '@repo/types'
import {
  checklistRows,
  parseDate,
  toInputDate,
  validateExpiry,
  ageOn,
  callHref,
  displayPhone,
  expiries,
  groupDrivers,
  sentAgo,
  warningTags,
  whatsappHref,
} from './drivers'

const TODAY = '2026-12-14'
const ts = (iso: string): TimestampLike => {
  const date = new Date(iso)
  return { seconds: Math.floor(date.getTime() / 1000), nanoseconds: 0, toDate: () => date }
}

const app = (over: Partial<NonNullable<Driver['application']>> = {}) =>
  ({
    email: null,
    dateOfBirth: '1998-04-23',
    documentType: 'sa_id',
    documentExpiry: null,
    licenceCode: 'A1',
    licenceExpiry: '2029-03-31',
    consentVersion: '2026-12-11',
    consentedAt: ts('2026-12-10T08:00:00Z'),
    submittedAt: ts('2026-12-10T08:00:00Z'),
    ...over,
  }) as NonNullable<Driver['application']>

const driver = (uid: string, over: Partial<Driver> = {}): Driver =>
  ({ uid, displayName: `${uid} Test`, firstName: uid, approval: 'applied', application: app(), checks: null, ...over }) as Driver

describe('tabs', () => {
  it('splits waiting and checking, oldest application first', () => {
    const groups = groupDrivers(
      [
        driver('new', { application: app({ submittedAt: ts('2026-12-13T08:00:00Z') }) }),
        driver('old', { application: app({ submittedAt: ts('2026-12-01T08:00:00Z') }) }),
        driver('checking', { approval: 'in_review' }),
      ],
      [],
      TODAY,
    )
    expect(groups.waiting.map((d) => d.uid)).toEqual(['old', 'new'])
    expect(groups.checking.map((d) => d.uid)).toEqual(['checking'])
  })

  it('puts approved drivers with the soonest expiry on top', () => {
    const later = driver('later', { approval: 'approved', application: app({ licenceExpiry: '2030-01-01' }) })
    const soon = driver('soon', { approval: 'approved', application: app({ licenceExpiry: '2026-12-20' }) })
    expect(groupDrivers([], [later, soon], TODAY).approved.map((d) => d.uid)).toEqual(['soon', 'later'])
  })
})

describe('expiry dates', () => {
  it('prefers dates confirmed in the check over typed ones, and adds the disc', () => {
    const checks = {
      method: 'video_call' as const,
      startedBy: 'a',
      startedByName: 'A',
      startedAt: null,
      items: {
        ...emptyChecks(),
        licence: { by: 'a', byName: 'A', at: null, expiry: '2029-04-30' },
        licenceDisc: { by: 'a', byName: 'A', at: null, expiry: '2027-02-28' },
      },
      decidedBy: null,
      decidedByName: null,
      decidedAt: null,
      rejectReason: null,
    }
    expect(expiries({ application: app(), checks })).toEqual([
      { what: 'Licence', date: '2029-04-30', confirmed: true },
      { what: 'Licence disc', date: '2027-02-28', confirmed: true },
    ])
  })
})

describe('warning tags', () => {
  it('flags documents expiring within 30 days, or already expired', () => {
    const tags = warningTags({ application: app({ licenceExpiry: '2026-12-26', documentType: 'work_visa', documentExpiry: '2026-12-01' }), checks: null }, TODAY)
    expect(tags).toEqual([
      { label: 'Right to work expired 13 days ago', tone: 'danger' },
      { label: 'Licence expires in 12 days', tone: 'warning' },
    ])
  })

  it('flags ZEP/LEP, asylum seekers, other documents and learner’s or foreign licences', () => {
    const labels = (over: Partial<NonNullable<Driver['application']>>) =>
      warningTags({ application: app(over), checks: null }, TODAY).map((t) => t.label)
    expect(labels({ documentType: 'zep', documentExpiry: '2027-05-28' })).toEqual(['Permit scheme ends 28 May 2027'])
    expect(labels({ documentType: 'asylum_seeker', documentExpiry: '2027-06-30' })).toEqual(['Check work is endorsed'])
    expect(labels({ documentType: 'other', documentExpiry: '2028-01-01' })).toEqual(['Other document: check what it is'])
    expect(labels({ licenceCode: 'motorbike_learner' })).toEqual(['Learner’s licence: policy not decided'])
    expect(labels({ licenceCode: 'foreign' })).toEqual(['Foreign licence: policy not decided'])
  })

  it('stays quiet for an SA ID with a licence valid for years', () => {
    expect(warningTags({ application: app(), checks: null }, TODAY)).toEqual([])
  })
})

describe('card details', () => {
  it('works out age from the date of birth', () => {
    expect(ageOn('1998-12-15', TODAY)).toBe(27)
    expect(ageOn('1998-12-14', TODAY)).toBe(28)
  })

  it('makes call and WhatsApp links from an SA number', () => {
    expect(displayPhone('0821234567')).toBe('082 123 4567')
    expect(callHref('+27821234567')).toBe('tel:+27821234567')
    expect(whatsappHref('082 123 4567', 'Lindiwe')).toMatch(/^https:\/\/wa\.me\/27821234567\?text=Hi%20Lindiwe/)
    expect(whatsappHref('12345', 'X')).toBeNull()
  })

  it('says how long ago the application was sent', () => {
    const now = new Date('2026-12-14T10:00:00Z')
    expect(sentAgo(ts('2026-12-14T07:00:00Z'), now)).toBe('Sent today')
    expect(sentAgo(ts('2026-12-13T08:00:00Z'), now)).toBe('Sent yesterday')
    expect(sentAgo(ts('2026-12-10T08:00:00Z'), now)).toBe('Sent 4 days ago')
  })
})

describe('checklist', () => {
  const tick = (at: string, expiry: string | null = null) => ({ by: 'a', byName: 'A', at: ts(at), expiry })

  it('reads dates the way people type them', () => {
    expect(parseDate('28/05/2027')).toBe('2027-05-28')
    expect(parseDate('2027-05-28')).toBe('2027-05-28')
    expect(parseDate('31/02/2027')).toBeNull()
    expect(parseDate('next year')).toBeNull()
  })

  it('pre-fills dates in a form it can read back', () => {
    expect(toInputDate('2027-01-03')).toBe('03/01/2027')
    expect(parseDate(toInputDate('2027-01-03'))).toBe('2027-01-03')
  })

  it('refuses an empty, unreadable or past expiry date', () => {
    expect(validateExpiry('', TODAY)).toEqual({ error: 'Type the expiry date printed on the document.' })
    expect(validateExpiry('soon', TODAY)).toEqual({ error: 'Use a date like 28/05/2027.' })
    expect('error' in validateExpiry('01/12/2026', TODAY)).toBe(true)
    expect(validateExpiry('28/05/2027', TODAY)).toEqual({ date: '2027-05-28' })
  })

  it('pre-fills typed dates, asks for the disc date, skips SA ID expiry', () => {
    const rows = checklistRows({ vehicle: { type: 'car', registration: 'X' }, application: app(), checks: null })
    expect(rows.map((r) => [r.item, r.needsExpiry, r.suggestedExpiry])).toEqual([
      ['identity', false, null],
      ['rightToWork', false, null], // SA ID doesn't expire
      ['licence', true, '2029-03-31'],
      ['licenceDisc', true, null],
    ])
  })

  it('marks ticks made before the driver’s last edit as stale', () => {
    const checks = {
      method: 'in_person' as const,
      startedBy: 'a',
      startedByName: 'A',
      startedAt: null,
      items: { ...emptyChecks(), identity: tick('2026-12-09T08:00:00Z'), rightToWork: tick('2026-12-12T08:00:00Z') },
      decidedBy: null,
      decidedByName: null,
      decidedAt: null,
      rejectReason: null,
    }
    const rows = checklistRows({ vehicle: { type: 'bicycle', registration: null }, application: app(), checks }) // edited 10 Dec
    expect(rows.map((r) => r.state)).toEqual(['stale', 'done'])
  })
})
