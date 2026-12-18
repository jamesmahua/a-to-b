import { describe, expect, it } from 'vitest'
import type { Order, OrderTimestamps, TimestampLike } from '@repo/types'
import { customerCanCancel, customerStatusLabel, getTracking, placedMessage, refundLine } from './tracking'

/** A fake Firestore timestamp for tests. */
const at = (iso: string): TimestampLike => {
  const d = new Date(iso)
  return { seconds: d.getTime() / 1000, nanoseconds: 0, toDate: () => d }
}

const noStamps: OrderTimestamps = {
  createdAt: at('2026-11-25T18:00:00Z'),
  paidAt: null,
  acceptedAt: null,
  readyAt: null,
  collectedAt: null,
  deliveredAt: null,
  rejectedAt: null,
  cancelledAt: null,
}

function order(changes: Partial<Order> = {}, stamps: Partial<OrderTimestamps> = {}) {
  return {
    status: 'pending' as Order['status'],
    storeName: 'Kasi Kota Corner',
    driverFirstName: null,
    rejectReason: null,
    cancellation: null,
    ...changes,
    timestamps: { ...noStamps, ...stamps },
  }
}

const states = (o: ReturnType<typeof order>) => getTracking(o).steps.map((s) => s.state)

describe('getTracking', () => {
  it('pending: placed is done, the store accepting is current', () => {
    const t = getTracking(order({}, { paidAt: at('2026-11-25T18:01:00Z') }))
    expect(t.headline).toBe('Waiting for Kasi Kota Corner to accept')
    expect(t.steps.map((s) => s.state)).toEqual(['done', 'current', 'upcoming', 'upcoming', 'upcoming'])
    expect(t.steps[0]!.at?.toISOString()).toBe('2026-11-25T18:01:00.000Z')
    // The current step says what's happening, not what has happened
    expect(t.steps.map((s) => s.label)).toEqual(['Order placed', 'Waiting for the store', 'Packed and ready', 'Collected by the driver', 'Delivered'])
    expect(t.finished).toBe(false)
  })

  it('each status moves the current step along', () => {
    expect(states(order({ status: 'awaiting_payment' }))).toEqual(['current', 'upcoming', 'upcoming', 'upcoming', 'upcoming'])
    expect(states(order({ status: 'preparing' }))).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming'])
    expect(states(order({ status: 'out_for_delivery' }))).toEqual(['done', 'done', 'done', 'done', 'current'])
    expect(states(order({ status: 'delivered' }))).toEqual(['done', 'done', 'done', 'done', 'done'])
  })

  it('uses the driver’s first name once one is assigned', () => {
    expect(getTracking(order({ status: 'out_for_delivery', driverFirstName: 'Sipho' })).headline).toBe('Sipho is on the way')
    expect(getTracking(order({ status: 'out_for_delivery' })).headline).toBe('Your driver is on the way')
  })

  it('rejected: shows the reason and skips the rest', () => {
    const t = getTracking(order({ status: 'rejected', rejectReason: 'out_of_stock' }))
    expect(t.detail).toBe('Reason: Out of stock.')
    expect(t.steps.map((s) => s.state)).toEqual(['done', 'skipped', 'skipped', 'skipped', 'skipped'])
    expect(t.problem).toBe(true)
    expect(t.finished).toBe(true)
  })

  it('cancelled: keeps what really happened, says who cancelled', () => {
    const t = getTracking(
      order(
        { status: 'cancelled', cancellation: { by: 'super_admin', reason: 'No drivers' } },
        { paidAt: at('2026-11-25T18:01:00Z'), acceptedAt: at('2026-11-25T18:03:00Z') },
      ),
    )
    expect(t.steps.map((s) => s.state)).toEqual(['done', 'done', 'skipped', 'skipped', 'skipped'])
    expect(t.detail).toBe('Klick&Kolleka cancelled this order.')
  })
})

describe('customerCanCancel', () => {
  it('only before the store accepts', () => {
    expect(customerCanCancel('awaiting_payment')).toBe(true)
    expect(customerCanCancel('pending')).toBe(true)
    expect(customerCanCancel('preparing')).toBe(false)
    expect(customerCanCancel('delivered')).toBe(false)
    expect(customerCanCancel('cancelled')).toBe(false)
  })
})

describe('cancelled and refunded (v0.13.0)', () => {
  it('gives the admin’s reason in the customer’s words', () => {
    const t = getTracking(order({ status: 'cancelled', cancellation: { by: 'super_admin', reason: 'no_driver' } }))
    expect(t.detail).toBe('Klick&Kolleka cancelled this order. We couldn’t find a driver in time.')
    const old = getTracking(order({ status: 'cancelled', cancellation: { by: 'super_admin', reason: 'test' } }))
    expect(old.detail).toBe('Klick&Kolleka cancelled this order.')
  })

  it('shows the refund once a paid order has ended', () => {
    const payment = { provider: 'demo' as const, status: 'refunded' as const, reference: 'DEMO-1', refundedCents: 8950, refundedAt: null }
    expect(getTracking(order({ status: 'rejected', rejectReason: 'too_busy', payment })).refund).toBe('R89.50 refunded to you.')
    expect(getTracking(order({ status: 'cancelled', cancellation: { by: 'customer', reason: null } })).refund).toBeNull()
    expect(refundLine({ status: 'refunded', refundedCents: null })).toBe('Your payment was refunded.')
  })
})

describe('collection orders (v0.15.0)', () => {
  const at = { toDate: () => new Date('2026-12-18T11:30:00Z') } as never // 13:30 in SA
  const stamps = (extra = {}) => ({
    createdAt: at, paidAt: at, acceptedAt: null, readyAt: null, collectedAt: null, deliveredAt: null, rejectedAt: null, cancelledAt: null, ...extra,
  })
  const collect = (status: Order['status'], mode: 'asap' | 'scheduled' = 'scheduled', extra = {}) =>
    ({
      status,
      storeName: 'Mama Thandi’s Spaza',
      driverFirstName: null,
      rejectReason: null,
      cancellation: null,
      fulfilment: 'collection' as const,
      collectionCode: '1036',
      pickup: { mode, readyBy: at, promisedPrepMinutes: 20 },
      timestamps: stamps(extra),
    }) as unknown as Order

  it('four steps, no driver', () => {
    const t = getTracking(collect('preparing', 'scheduled', { acceptedAt: at }))
    expect(t.steps.map((s) => s.label)).toEqual(['Order placed', 'Store accepted', 'Being prepared', 'Collected by you'])
    expect(t.detail).toBe('Ready for 13:30 at Mama Thandi’s Spaza.')
  })

  it('ready: show the code', () => {
    const t = getTracking(collect('ready', 'asap', { acceptedAt: at, readyAt: at }))
    expect(t.headline).toBe('Ready to collect! 🎉')
    expect(t.detail).toBe('Show your code 1036 at the counter at Mama Thandi’s Spaza.')
    expect(customerStatusLabel(collect('ready'))).toBe('Ready to collect')
  })

  it('ASAP while waiting for the store', () => {
    expect(getTracking(collect('pending', 'asap')).detail).toBe('Once accepted, it should be ready by about 13:30.')
  })

  it('collected ends it', () => {
    const t = getTracking(collect('collected', 'scheduled', { acceptedAt: at, readyAt: at, collectedAt: at }))
    expect(t.finished).toBe(true)
    expect(t.steps.every((s) => s.state === 'done')).toBe(true)
  })
})

describe('order placed message (v0.15.0)', () => {
  const at = { toDate: () => new Date('2026-12-18T12:20:00Z') } as never // 14:20
  const collect = { storeName: 'Mama Thandi’s Spaza', fulfilment: 'collection' as const, pickup: { mode: 'asap' as const, readyBy: at, promisedPrepMinutes: 20 } }
  const deliver = { storeName: 'Kasi Kota Corner', fulfilment: 'delivery' as const }

  it('delivery: on its way', () => {
    expect(placedMessage([deliver]).title).toBe('Sharp, it’s on its way! 🎉')
  })
  it('collection: ready at the store, not on its way', () => {
    expect(placedMessage([collect])).toEqual({
      title: 'Sharp, your order is in! 🎉',
      detail: 'Mama Thandi’s Spaza will have it ready by about 14:20. We’ll show “Ready to collect” here when it is. Bring your collection code.',
    })
    expect(placedMessage([{ ...collect, pickup: { ...collect.pickup, mode: 'scheduled' } }]).detail).toMatch(/ready for 14:20/)
  })
  it('both in one basket', () => {
    expect(placedMessage([collect, deliver]).detail).toMatch(/Some come to you and some you collect/)
  })
})
