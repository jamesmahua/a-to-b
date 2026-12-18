import { describe, expect, it } from 'vitest'
import {
  COLLECTION_TRANSITIONS,
  DEFAULT_PRICING,
  ORDER_STATUSES,
  calculateOrderPricing,
  canTransition,
  collectionAvailability,
  collectionCodeMatches,
  countdownText,
  customerUnitPriceFor,
  formatClock,
  needsDriver,
  nextStatusesFor,
  offerChoiceOf,
  offersFromChoice,
  orderFulfilment,
  pickupLabel,
  pickupReminderDue,
  pricingChanges,
  pricingProblems,
  pricingValuesOf,
  pricingWarnings,
  promisedPrepMinutes,
  ratesFor,
  storeOffers,
  storeOffersLabel,
  updatedPrepAverage,
  type OpeningHours,
  type StorePrep,
  type TimestampLike,
} from './index'

const ts = (d: Date): TimestampLike => ({ toDate: () => d }) as TimestampLike
// Friday 18 Dec 2026, 11:02 in South Africa (09:02 UTC).
const NOW = new Date('2026-12-18T09:02:00Z')
const HOURS: OpeningHours = {
  mon: { open: '08:00', close: '18:00' },
  tue: { open: '08:00', close: '18:00' },
  wed: { open: '08:00', close: '18:00' },
  thu: { open: '08:00', close: '18:00' },
  fri: { open: '08:00', close: '18:00' },
  sat: { open: '09:00', close: '13:00' },
  sun: null,
}
const store = (extra: object = {}) => ({
  name: 'Bra Sizwe’s Kitchen',
  tradingStatus: 'open' as const,
  hours: HOURS,
  offers: { delivery: true, collection: true },
  ...extra,
})
const prep = (p: Partial<StorePrep>): StorePrep => ({ usualMinutes: 15, avgMinutes: null, avgCount: 0, busyUntil: null, ...p })

describe('order flow by fulfilment', () => {
  it('collection orders go ready → collected, moved by the store', () => {
    expect(nextStatusesFor('store_admin', 'ready', 'collection')).toEqual(['collected'])
    expect(canTransition('store_admin', 'ready', 'collected', 'collection')).toBe(true)
    expect(canTransition('driver', 'ready', 'out_for_delivery', 'collection')).toBe(false)
    expect(nextStatusesFor('super_admin', 'ready', 'collection').sort()).toEqual(['cancelled', 'collected'])
  })

  it('delivery orders are unchanged and can’t be “collected”', () => {
    expect(nextStatusesFor('store_admin', 'ready')).toEqual([])
    expect(canTransition('store_admin', 'ready', 'collected')).toBe(false)
    expect(canTransition('driver', 'ready', 'out_for_delivery', 'delivery')).toBe(true)
  })

  it('the collection table covers every status and `collected` ends the order', () => {
    expect(Object.keys(COLLECTION_TRANSITIONS).sort()).toEqual([...ORDER_STATUSES].sort())
    expect(COLLECTION_TRANSITIONS.collected).toEqual({})
  })

  it('old orders without the field are delivery orders; collection orders never need a driver', () => {
    expect(orderFulfilment({})).toBe('delivery')
    expect(needsDriver({ status: 'ready' })).toBe(true)
    expect(needsDriver({ status: 'ready', fulfilment: 'collection' })).toBe(false)
  })

  it('checks the collection code the store types', () => {
    expect(collectionCodeMatches({ collectionCode: '0472' }, ' 04 72')).toBe(true)
    expect(collectionCodeMatches({ collectionCode: '0472' }, '472')).toBe(false)
  })
})

describe('collection pricing', () => {
  const lines = [{ basePriceCents: 10000, quantity: 1 }]

  it('charges the collection service fee, no delivery fee, no driver pay', () => {
    const p = calculateOrderPricing(lines, DEFAULT_PRICING, 0, 'collection')
    expect(p.subtotalCents).toBe(11200)
    expect(p.serviceFeeCents).toBe(500)
    expect(p.deliveryFeeCents).toBe(0)
    expect(p.driverPayoutCents).toBe(0)
    expect(p.totalCents).toBe(11700)
    expect(p.storePayoutCents + p.driverPayoutCents + p.platformRevenueCents).toBe(p.totalCents)
  })

  it('uses its own markup and commission', () => {
    const config = { ...DEFAULT_PRICING, collectionMarkupBps: 0, collectionCommissionBps: 500 }
    const p = calculateOrderPricing(lines, config, 0, 'collection')
    expect(p.subtotalCents).toBe(10000) // in-store prices
    expect(p.commissionCents).toBe(500)
    expect(p.platformRevenueCents).toBe(500 + 500)
    expect(customerUnitPriceFor(10000, config, 'collection')).toBe(10000)
    expect(customerUnitPriceFor(10000, config, 'delivery')).toBe(11200)
  })

  it('refuses a tip on a collection order (no driver to give it to)', () => {
    expect(() => calculateOrderPricing(lines, DEFAULT_PRICING, 1000, 'collection')).toThrow()
  })

  it('fills in the collection defaults for pricing saved before v0.15.0', () => {
    const { collectionMarkupBps, collectionServiceFeeCents, collectionCommissionBps, ...old } = DEFAULT_PRICING
    void collectionMarkupBps, collectionServiceFeeCents, collectionCommissionBps
    expect(ratesFor({ ...old, serviceFeeCents: 1200 }, 'collection')).toMatchObject({ serviceFeeCents: 500, deliveryFeeCents: 0 })
    expect(pricingValuesOf(old).collectionServiceFeeCents).toBe(500)
    expect(pricingChanges(old, { ...pricingValuesOf(old), collectionServiceFeeCents: 300 })).toEqual([
      'Collection: service fee per order: R5 → R3',
    ])
  })

  it('limits the collection fee to R0–R50 and warns when it isn’t below the delivery fee', () => {
    const v = pricingValuesOf(DEFAULT_PRICING)
    expect(pricingProblems({ ...v, collectionServiceFeeCents: 6000 }).collectionServiceFeeCents).toBe('Use R0 to R50.')
    expect(pricingWarnings(v)).toEqual({})
    expect(pricingWarnings({ ...v, collectionServiceFeeCents: 1500 }).collectionServiceFeeCents).toMatch(/lower/)
  })
})

describe('what a store offers', () => {
  it('older stores deliver only', () => {
    expect(storeOffers({})).toEqual({ delivery: true, collection: false })
    expect(storeOffersLabel({ offers: { delivery: true, collection: true } })).toBe('Delivery · Collect')
  })
  it('turns the form choice into offers and back', () => {
    for (const c of ['both', 'delivery', 'collection'] as const) expect(offerChoiceOf(offersFromChoice(c))).toBe(c)
  })
})

describe('hybrid prep time', () => {
  it('new stores use their own setting, rounded up to 5 min', () => {
    expect(promisedPrepMinutes({}, NOW)).toBe(15)
    expect(promisedPrepMinutes({ prep: prep({ usualMinutes: 12 }) }, NOW)).toBe(15)
  })

  it('after 10 orders, promises the slower of the setting and the average', () => {
    expect(promisedPrepMinutes({ prep: prep({ avgMinutes: 22, avgCount: 9 }) }, NOW)).toBe(15)
    expect(promisedPrepMinutes({ prep: prep({ avgMinutes: 22, avgCount: 10 }) }, NOW)).toBe(25)
    expect(promisedPrepMinutes({ prep: prep({ usualMinutes: 30, avgMinutes: 22, avgCount: 10 }) }, NOW)).toBe(30)
  })

  it('adds 15 min while the store is busy', () => {
    const busy = prep({ busyUntil: ts(new Date(NOW.getTime() + 30 * 60_000)) })
    const over = prep({ busyUntil: ts(new Date(NOW.getTime() - 60_000)) })
    expect(promisedPrepMinutes({ prep: busy }, NOW)).toBe(30)
    expect(promisedPrepMinutes({ prep: over }, NOW)).toBe(15)
  })

  it('keeps a running average over the last 10 orders', () => {
    let p = prep({})
    p = updatedPrepAverage(p, 20)
    expect(p).toMatchObject({ avgMinutes: 20, avgCount: 1 })
    p = updatedPrepAverage(p, 10)
    expect(p).toMatchObject({ avgMinutes: 15, avgCount: 2 })
    for (let i = 0; i < 20; i++) p = updatedPrepAverage(p, 30)
    expect(p.avgCount).toBe(10)
    expect(p.avgMinutes).toBeGreaterThanOrEqual(29)
    // A forgotten Ready tap (5 hours) can't wreck it.
    expect(updatedPrepAverage(prep({ avgMinutes: 20, avgCount: 10 }), 300).avgMinutes).toBe(42)
  })
})

describe('pickup times', () => {
  it('offers ASAP and 15-minute slots from now + prep + 5 min to 30 min before closing', () => {
    const a = collectionAvailability(store(), NOW)
    if (!a.ok) throw new Error(a.reason)
    expect(formatClock(a.asapReadyBy)).toBe('11:17')
    expect(formatClock(a.slots[0]!)).toBe('11:30')
    expect(formatClock(a.slots.at(-1)!)).toBe('17:30')
    expect(formatClock(a.lastPickup)).toBe('17:30')
    expect(a.slots).toHaveLength(25)
  })

  it('follows the store’s own cut-off', () => {
    const a = collectionAvailability(store({ pickupCutoffMinutes: 60 }), NOW)
    expect(a.ok && formatClock(a.slots.at(-1)!)).toBe('17:00')
  })

  it('says why collection isn’t possible', () => {
    const late = new Date('2026-12-18T15:20:00Z') // 17:20: ASAP would be 17:35, after the 17:30 last pickup
    expect(collectionAvailability(store(), late)).toEqual({
      ok: false,
      reason: 'It’s too late to collect from Bra Sizwe’s Kitchen today. Last pickup is 17:30.',
    })
    expect(collectionAvailability(store({ offers: { delivery: true, collection: false } }), NOW).ok).toBe(false)
    expect(collectionAvailability(store({ tradingStatus: 'paused' }), NOW).ok).toBe(false)
    const sunday = new Date('2026-12-20T09:00:00Z')
    expect(collectionAvailability(store(), sunday)).toMatchObject({ reason: 'Bra Sizwe’s Kitchen is closed today.' })
    const early = new Date('2026-12-18T05:30:00Z') // 07:30
    expect(collectionAvailability(store(), early)).toMatchObject({ reason: 'Bra Sizwe’s Kitchen opens at 08:00.' })
  })

  it('labels, countdown and reminder', () => {
    const at = (min: number) => ts(new Date(NOW.getTime() + min * 60_000))
    expect(pickupLabel({ mode: 'scheduled', readyBy: at(28) })).toBe('For 11:30')
    expect(pickupLabel({ mode: 'asap', readyBy: at(15) })).toBe('ASAP · by 11:17')
    const asap = { pickup: { mode: 'asap' as const, readyBy: at(12), promisedPrepMinutes: 15 } }
    expect(countdownText(asap, NOW)).toBe('Ready in about 12 min')
    const order = (min: number, status = 'preparing' as const) => ({
      fulfilment: 'collection' as const,
      status,
      pickup: { mode: 'scheduled' as const, readyBy: at(min), promisedPrepMinutes: 15 },
    })
    expect(pickupReminderDue(order(14), NOW)).toBe(true)
    expect(pickupReminderDue(order(40), NOW)).toBe(false)
    expect(pickupReminderDue({ ...order(14), pickup: { ...order(14).pickup, mode: 'asap' } }, NOW)).toBe(false)
  })
})
