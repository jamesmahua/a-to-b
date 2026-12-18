import { describe, expect, it } from 'vitest'
import { DEFAULT_PRICING, type OpeningHours, type PricingConfig, type Store } from '@repo/types'
import {
  ASAP,
  cartFulfilment,
  defaultFulfilment,
  directionsUrl,
  resolvePickup,
  storeOptions,
  storeProblem,
  todayHoursLine,
  weekHours,
} from './fulfilment'
import { priceCart } from './totals'

// Friday 18 Dec 2026, 11:02 in South Africa.
const NOW = new Date('2026-12-18T09:02:00Z')
const HOURS: OpeningHours = {
  mon: { open: '06:00', close: '21:00' },
  tue: { open: '06:00', close: '21:00' },
  wed: { open: '06:00', close: '21:00' },
  thu: { open: '06:00', close: '21:00' },
  fri: { open: '06:00', close: '21:00' },
  sat: { open: '06:00', close: '21:00' },
  sun: null,
}
const northmead = { id: 'northmead', name: 'Northmead' }
const store = (extra: Partial<Store> = {}) =>
  ({
    name: 'Mama Thandi’s Spaza',
    tradingStatus: 'open',
    hours: HOURS,
    deliverySuburbIds: ['northmead'],
    offers: { delivery: true, collection: true },
    address: { line1: '14 Tom Jones St', line2: null, suburbId: 'benoni', suburbName: 'Benoni Central' },
    ...extra,
  }) as Store

describe('what the customer can do at a store', () => {
  it('both, in a suburb it delivers to: delivery first', () => {
    const o = storeOptions(store(), northmead, NOW)
    expect(o.delivery.ok && o.collection.ok).toBe(true)
    expect(defaultFulfilment(o)).toBe('delivery')
  })

  it('outside its delivery area: collection is still possible', () => {
    const o = storeOptions(store({ deliverySuburbIds: ['wattville'] }), northmead, NOW)
    expect(o.delivery).toEqual({ ok: false, reason: 'Mama Thandi’s Spaza doesn’t deliver to Northmead.' })
    expect(defaultFulfilment(o)).toBe('collection')
    expect(storeProblem(store({ deliverySuburbIds: ['wattville'] }), 'x', northmead, NOW)).toBeNull()
  })

  it('collection-only and delivery-only stores', () => {
    const collectOnly = store({ offers: { delivery: false, collection: true } })
    expect(defaultFulfilment(storeOptions(collectOnly, northmead, NOW))).toBe('collection')
    expect(cartFulfilment(collectOnly)).toBe('collection')
    expect(cartFulfilment({})).toBe('delivery') // older carts
    const deliveryOnly = store({ offers: { delivery: true, collection: false }, deliverySuburbIds: ['wattville'] })
    expect(storeProblem(deliveryOnly, 'x', northmead, NOW)).toBe('Mama Thandi’s Spaza doesn’t deliver to Northmead.')
  })

  it('explains when nothing is possible', () => {
    expect(storeProblem(null, 'Spaza', northmead, NOW)).toMatch(/no longer on Klick&Kolleka/)
    expect(storeProblem(store({ tradingStatus: 'paused' }), 'x', northmead, NOW)).toMatch(/isn’t taking orders/)
    const late = new Date('2026-12-18T18:45:00Z') // 20:45, last pickup 20:30
    expect(storeProblem(store({ deliverySuburbIds: [] }), 'x', northmead, late)).toBe(
      'Mama Thandi’s Spaza doesn’t deliver to Northmead, and collection isn’t possible: it’s too late to collect from Mama Thandi’s Spaza today. Last pickup is 20:30.',
    )
  })
})

describe('pickup at the moment of paying', () => {
  it('ASAP promises now + prep', () => {
    const r = resolvePickup(store(), ASAP, NOW)
    expect(r.ok && r.pickup.mode).toBe('asap')
    expect(r.ok && r.pickup.readyBy.toISOString()).toBe('2026-12-18T09:17:00.000Z')
  })

  it('a chosen slot is kept while it exists, refused once it has passed', () => {
    const slot = new Date('2026-12-18T10:00:00Z').getTime() // 12:00
    expect(resolvePickup(store(), { mode: 'scheduled', slotMs: slot }, NOW)).toMatchObject({ ok: true })
    const later = new Date('2026-12-18T09:50:00Z') // 11:50: 12:00 is now too soon
    expect(resolvePickup(store(), { mode: 'scheduled', slotMs: slot }, later)).toMatchObject({ ok: false })
  })
})

describe('hours on the store page', () => {
  it('today, before opening and after closing', () => {
    expect(todayHoursLine(store(), NOW)).toBe('Open until 21:00')
    expect(todayHoursLine(store(), new Date('2026-12-18T03:00:00Z'))).toBe('Opens at 06:00')
    expect(todayHoursLine(store(), new Date('2026-12-18T19:30:00Z'))).toBe('Closed for the day · opens tomorrow 06:00')
    expect(todayHoursLine(store(), new Date('2026-12-20T09:00:00Z'))).toBe('Closed today · opens tomorrow 06:00')
    expect(todayHoursLine(store({ tradingStatus: 'paused' }), NOW)).toBe('Paused for now · open until 21:00')
  })

  it('the week in short runs', () => {
    expect(weekHours(HOURS)).toEqual(['Mon–Sat 06:00–21:00', 'Sun closed'])
  })

  it('directions open Google Maps for the address', () => {
    expect(directionsUrl(store().address)).toBe(
      'https://www.google.com/maps/search/?api=1&query=14%20Tom%20Jones%20St%2C%20Benoni%20Central%2C%20South%20Africa',
    )
  })
})

describe('cart and checkout totals', () => {
  it('collection-only stores are priced without a delivery fee', () => {
    const config = { ...DEFAULT_PRICING, updatedAt: null } as unknown as PricingConfig
    const group = (offers?: Store['offers']) => ({
      store: { id: 's', name: 'S', vertical: 'food' as const, offers },
      lines: [{ storeId: 's', productId: 'p', name: 'P', basePriceCents: 10000, quantity: 1 }],
      itemCount: 1,
    })
    expect(priceCart([group()], config).priced[0]!.pricing.deliveryFeeCents).toBe(1500)
    const collect = priceCart([group({ delivery: false, collection: true })], config).priced[0]!
    expect(collect.fulfilment).toBe('collection')
    expect(collect.pricing).toMatchObject({ deliveryFeeCents: 0, serviceFeeCents: 500, totalCents: 11700 })
  })
})
