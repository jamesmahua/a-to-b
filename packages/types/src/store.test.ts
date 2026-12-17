import { describe, expect, it } from 'vitest'
import { VERTICALS } from './common'
import {
  DEFAULT_STORE_CATEGORIES,
  MAX_DELIVERY_SUBURBS,
  STORE_REGISTRATION_FIELDS,
  STORE_VENDOR_TERMS_VERSION,
  canEditRegistration,
  makeStoreId,
  storeReadinessHints,
  storeRejectNote,
} from './store'

/** A fixed "random" sequence, so ids are predictable in tests. */
const seq = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]!
}

describe('makeStoreId', () => {
  it('turns the name into a readable slug plus 4 random characters', () => {
    expect(makeStoreId('Bra Sizwe’s Kitchen', seq(0))).toBe('bra-sizwes-kitchen-aaaa')
    expect(makeStoreId('Café & Co.', seq(0))).toBe('cafe-and-co-aaaa')
    expect(makeStoreId('  KFC — Benoni!! ', seq(0))).toBe('kfc-benoni-aaaa')
  })

  it('falls back to "store" when the name has no letters or digits', () => {
    expect(makeStoreId('!!!', seq(0))).toBe('store-aaaa')
  })

  it('keeps ids short and uses only easy-to-read characters', () => {
    const id = makeStoreId('A very very very long store name that goes on and on forever', seq(0.99, 0.5, 0.1, 0.7))
    expect(id.length).toBeLessThanOrEqual(45)
    expect(id).toMatch(/^[a-z0-9-]+-[a-hj-km-np-z2-9]{4}$/)
    expect(id.endsWith('-')).toBe(false)
  })

  it('gives different ids to the same name', () => {
    const a = makeStoreId('Spaza', Math.random)
    const b = makeStoreId('Spaza', Math.random)
    expect(a.startsWith('spaza-')).toBe(true)
    expect(a === b).toBe(false) // 1 in ~920,000 chance of a clash
  })
})

describe('store registration constants', () => {
  it('has starting categories for every store type, with unique ids', () => {
    for (const v of VERTICALS) {
      const list = DEFAULT_STORE_CATEGORIES[v]
      expect(list.length).toBeGreaterThan(0)
      expect(new Set(list.map((c) => c.id)).size).toBe(list.length)
      expect(list.map((c) => c.sort)).toEqual(list.map((_, i) => i + 1))
    }
  })

  it('limits delivery to 5 suburbs and keeps approval out of the owner’s fields', () => {
    expect(MAX_DELIVERY_SUBURBS).toBe(5)
    expect(STORE_REGISTRATION_FIELDS).not.toContain('approval')
    expect(STORE_REGISTRATION_FIELDS).not.toContain('ownerUid')
    expect(STORE_REGISTRATION_FIELDS).not.toContain('tradingStatus')
  })
})

describe('store approvals', () => {
  it('builds the store-facing reject note', () => {
    expect(storeRejectNote('unreachable', null)).toBe('We couldn’t reach you on the phone number you gave.')
    expect(storeRejectNote('other', '  Please send a photo of your menu.  ')).toBe(
      'We couldn’t approve your store this time. Please send a photo of your menu.',
    )
    expect(storeRejectNote('other', '   ')).toBe('We couldn’t approve your store this time.')
  })

  it('lets owners edit while pending or rejected only', () => {
    expect(canEditRegistration('pending')).toBe(true)
    expect(canEditRegistration('rejected')).toBe(true)
    expect(canEditRegistration('approved')).toBe(false)
    expect(canEditRegistration('suspended')).toBe(false)
  })

  it('gives readiness hints without blocking', () => {
    const open = { open: '08:00', close: '17:00' }
    const ready = {
      description: 'Kotas',
      hours: { mon: open, tue: open, wed: open, thu: open, fri: open, sat: null, sun: null },
      vendorTerms: { version: STORE_VENDOR_TERMS_VERSION, acceptedAt: null as never, acceptedByUid: 'u' },
      deliverySuburbIds: ['northmead'],
    }
    expect(storeReadinessHints(ready)).toEqual([])
    const hints = storeReadinessHints({
      ...ready,
      description: '',
      vendorTerms: null,
      hours: { mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null },
    })
    expect(hints).toHaveLength(3)
  })
})

describe('branding follow-up', () => {
  it('every status has a way forward or back, with labels', async () => {
    const b = await import('./branding')
    for (const st of b.BRANDING_REQUEST_STATUSES) {
      expect(b.BRANDING_NEXT[st].length).toBeGreaterThan(0)
      expect(b.BRANDING_ADMIN_STATUS_LABELS[st]).toBeTruthy()
      for (const next of b.BRANDING_NEXT[st]) expect(next).not.toBe(st)
    }
    expect(b.isBrandingOpen('quoted')).toBe(true)
    expect(b.isBrandingOpen('delivered')).toBe(false)
  })
})
