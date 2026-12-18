import { describe, expect, it } from 'vitest'
import { driverDispatchState, type Driver, type Order, type TimestampLike } from '@repo/types'
import {
  cancelEffects,
  cancelError,
  canCancel,
  DISPATCH_STATUSES,
  canAssign,
  dispatchError,
  driverOptions,
  freeDriverCount,
  groupDispatch,
  isUrgent,
  tabFor,
} from './dispatch'

const NOW = new Date('2026-11-26T10:00:00+02:00')

/** A fake Firestore timestamp, `minutesAgo` before NOW. */
const ago = (minutesAgo: number): TimestampLike => {
  const date = new Date(NOW.getTime() - minutesAgo * 60000)
  return { seconds: Math.floor(date.getTime() / 1000), nanoseconds: 0, toDate: () => date }
}

const address = (suburbId: string) => ({ line1: '1 Main Rd', line2: null, suburbId, suburbName: suburbId })

const order = (id: string, status: Order['status'], extra: Partial<Order> = {}, paidMinutesAgo = 1): Order =>
  ({
    id,
    code: `KK-${id}`,
    status,
    driverUid: null,
    storeAddress: address('benoni-central'),
    deliveryAddress: address('northmead'),
    timestamps: {
      createdAt: ago(paidMinutesAgo + 1),
      paidAt: ago(paidMinutesAgo),
      acceptedAt: null,
      readyAt: null,
      collectedAt: null,
      deliveredAt: null,
      rejectedAt: null,
      cancelledAt: null,
    },
    ...extra,
  }) as Order

const driver = (uid: string, extra: Partial<Driver> = {}): Driver =>
  ({
    uid,
    displayName: `${uid} Driver`,
    firstName: uid,
    approval: 'approved',
    availability: 'available',
    activeOrderId: null,
    operatingSuburbIds: [],
    ...extra,
  }) as Driver

describe('which tab an order is in', () => {
  it('splits by driver and by on-the-way', () => {
    expect(tabFor(order('1', 'pending'))).toBe('needs_driver')
    expect(tabFor(order('2', 'ready', { driverUid: 'd1' }))).toBe('assigned')
    expect(tabFor(order('3', 'out_for_delivery', { driverUid: 'd1' }))).toBe('on_the_way')
  })

  it('only lets you assign before collection', () => {
    expect(canAssign(order('1', 'pending'))).toBe(true)
    expect(canAssign(order('1', 'ready'))).toBe(true)
    expect(canAssign(order('1', 'out_for_delivery'))).toBe(false)
    expect(DISPATCH_STATUSES).not.toContain('awaiting_payment')
  })
})

describe('urgent (red) orders', () => {
  it('ready with no driver is urgent straight away', () => {
    expect(isUrgent(order('1', 'ready'), NOW)).toBe(true)
  })

  it('new or preparing with no driver turns red after 5 minutes', () => {
    expect(isUrgent(order('1', 'pending', {}, 4), NOW)).toBe(false)
    expect(isUrgent(order('1', 'preparing', {}, 5), NOW)).toBe(true)
  })

  it('never urgent once a driver is assigned', () => {
    expect(isUrgent(order('1', 'ready', { driverUid: 'd1' }), NOW)).toBe(false)
  })
})

describe('board grouping', () => {
  it('puts urgent first, then furthest along, then oldest', () => {
    const groups = groupDispatch(
      [
        order('new-old', 'pending', {}, 3),
        order('prep', 'preparing', {}, 2),
        order('ready', 'ready', {}, 1),
        order('new-late', 'pending', {}, 8),
        order('new-young', 'pending', {}, 1),
      ],
      NOW,
    )
    expect(groups.needs_driver.map((o) => o.id)).toEqual(['ready', 'new-late', 'prep', 'new-old', 'new-young'])
  })

  it('ignores orders outside the board statuses', () => {
    const groups = groupDispatch([order('x', 'delivered'), order('y', 'out_for_delivery', { driverUid: 'd1' })], NOW)
    expect(groups.needs_driver).toHaveLength(0)
    expect(groups.on_the_way.map((o) => o.id)).toEqual(['y'])
  })
})

describe('driver availability', () => {
  it('a driver whose last order has ended is free again', () => {
    const d = driver('d1', { availability: 'on_delivery', activeOrderId: 'old' })
    expect(driverDispatchState(d, 'cancelled')).toBe('free')
    expect(driverDispatchState(d, null)).toBe('free')
    expect(driverDispatchState(d, 'preparing')).toBe('busy')
  })

  it('offline and unapproved drivers can’t take jobs', () => {
    expect(driverDispatchState(driver('d1', { availability: 'offline' }), null)).toBe('offline')
    expect(driverDispatchState(driver('d1', { approval: 'suspended' }), null)).toBe('not_approved')
  })
})

describe('the assign-driver sheet', () => {
  const open = [order('busy-job', 'out_for_delivery', { driverUid: 'busy' })]
  const drivers = [
    driver('offline', { availability: 'offline' }),
    driver('busy', { availability: 'on_delivery', activeOrderId: 'busy-job' }),
    driver('far'),
    driver('local', { operatingSuburbIds: ['northmead'] }),
    driver('stale', { availability: 'on_delivery', activeOrderId: 'gone' }),
    driver('current', { availability: 'on_delivery', activeOrderId: 'o1' }),
  ]

  it('ranks current, local free, other free, busy, offline', () => {
    const options = driverOptions(order('o1', 'ready', { driverUid: 'current' }), drivers, open)
    expect(options.map((o) => [o.driver.uid, o.state])).toEqual([
      ['current', 'current'],
      ['local', 'free'],
      ['far', 'free'],
      ['stale', 'free'],
      ['busy', 'busy'],
      ['offline', 'offline'],
    ])
    expect(options.find((o) => o.driver.uid === 'busy')?.busyWith).toBe('KK-busy-job')
    expect(options.find((o) => o.driver.uid === 'local')?.coversArea).toBe(true)
  })

  it('counts free drivers for the board header', () => {
    expect(freeDriverCount(drivers, [...open, order('o1', 'ready', { driverUid: 'current' })])).toBe(3)
  })
})

describe('error messages', () => {
  it('explains races in plain language', () => {
    expect(dispatchError({ name: 'DispatchError', problem: 'driver_busy' })).toMatch(/another job/)
    expect(dispatchError({ name: 'DispatchError', problem: 'order_closed' })).toMatch(/moved on/)
    expect(dispatchError({ code: 'unavailable' })).toMatch(/No connection/)
    expect(dispatchError(new Error('boom'))).toMatch(/try again/)
  })
})

describe('cancelling (v0.13.0)', () => {
  const paid = { provider: 'demo' as const, status: 'paid' as const, reference: 'DEMO-1' }
  const pricing = { totalCents: 12950 } as Order['pricing']

  it('allows cancelling open orders only', () => {
    expect(canCancel(order('a', 'pending'))).toBe(true)
    expect(canCancel(order('a', 'out_for_delivery'))).toBe(true)
    expect(canCancel(order('a', 'delivered'))).toBe(false)
    expect(canCancel(order('a', 'cancelled'))).toBe(false)
  })

  it('says what will happen: refund, driver, store', () => {
    const ready = cancelEffects(order('a', 'ready', { payment: paid, pricing, driverFirstName: 'Sipho' }))
    expect(ready[0]).toContain('R129.50 is marked refunded')
    expect(ready[1]).toBe('Sipho is freed for another job.')
    const onTheWay = cancelEffects(order('a', 'out_for_delivery', { payment: paid, pricing, driverFirstName: 'Sipho' }))
    expect(onTheWay[1]).toContain('already has the order')
    const unpaid = cancelEffects(order('a', 'pending', { payment: { ...paid, status: 'unpaid' }, pricing, driverFirstName: null }))
    expect(unpaid).toEqual(['The store sees it as cancelled and stops preparing it.'])
  })

  it('explains errors plainly', () => {
    expect(cancelError({ problem: 'order_closed' })).toContain('already finished')
    expect(cancelError({ code: 'permission-denied' })).toContain('Only super admins')
  })
})

describe('collection orders on the dispatch board (v0.15.0)', () => {
  const now = new Date('2026-12-18T09:00:00Z')
  const at = (min: number) => ({ toDate: () => new Date(now.getTime() + min * 60_000) }) as never
  const collect = (id: string, status: Order['status'], inMin: number) =>
    ({
      id,
      status,
      driverUid: null,
      fulfilment: 'collection',
      pickup: { mode: 'scheduled', readyBy: at(inMin), promisedPrepMinutes: 15 },
      timestamps: { createdAt: at(-10), paidAt: at(-10), collectedAt: null },
    }) as unknown as Order

  it('go to their own tab, soonest pickup first, never urgent, never assignable', () => {
    const groups = groupDispatch([collect('late', 'preparing', 60), collect('soon', 'ready', 5)], now)
    expect(groups.needs_driver).toEqual([])
    expect(groups.collection.map((o) => o.id)).toEqual(['soon', 'late'])
    expect(isUrgent(collect('x', 'ready', 5), now)).toBe(false)
    expect(canAssign(collect('x', 'pending', 5))).toBe(false)
  })

  it('can still be cancelled while open, and say the customer is told', () => {
    expect(canCancel(collect('x', 'ready', 5))).toBe(true)
    expect(canCancel(collect('x', 'collected', 5))).toBe(false)
    const effects = cancelEffects({ ...collect('x', 'ready', 5), driverFirstName: null, payment: { provider: 'demo', status: 'paid', reference: 'D' }, pricing: { totalCents: 11700 } } as unknown as Order)
    expect(effects.at(-1)).toBe('The customer is told not to come and collect it.')
  })
})
