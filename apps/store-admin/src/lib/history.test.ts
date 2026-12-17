import { describe, expect, it } from 'vitest'
import type { Order, TimestampLike } from '@repo/types'
import { rangeBounds, rowEarning, startOfSastDay, storeVisibleOrders, summarize } from './history'

const ts = (iso: string): TimestampLike => {
  const d = new Date(iso)
  return { seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0, toDate: () => d }
}

const order = (status: Order['status'], extra: { payout?: number; paid?: boolean; accepted?: string; ready?: string } = {}): Order =>
  ({
    id: Math.random().toString(36),
    status,
    pricing: { storePayoutCents: extra.payout ?? 1000 },
    timestamps: {
      createdAt: ts('2026-12-17T08:00:00Z'),
      paidAt: extra.paid === false ? null : ts('2026-12-17T08:01:00Z'),
      acceptedAt: extra.accepted ? ts(extra.accepted) : null,
      readyAt: extra.ready ? ts(extra.ready) : null,
      collectedAt: null,
      deliveredAt: null,
      rejectedAt: null,
      cancelledAt: null,
    },
  }) as unknown as Order

describe('South African days', () => {
  it('starts the day at midnight SAST, whatever the device clock zone', () => {
    // 23:30 UTC on 16 Dec is 01:30 SAST on 17 Dec.
    expect(startOfSastDay(new Date('2026-12-16T23:30:00Z')).toISOString()).toBe('2026-12-16T22:00:00.000Z')
    // 21:59 UTC is still 23:59 SAST on the same day.
    expect(startOfSastDay(new Date('2026-12-17T21:59:00Z')).toISOString()).toBe('2026-12-16T22:00:00.000Z')
  })

  it('works out each range', () => {
    const now = new Date('2026-12-17T10:00:00Z') // 12:00 SAST, 17 Dec
    expect(rangeBounds('today', now)).toEqual({ since: new Date('2026-12-16T22:00:00Z'), until: null })
    expect(rangeBounds('yesterday', now)).toEqual({
      since: new Date('2026-12-15T22:00:00Z'),
      until: new Date('2026-12-16T22:00:00Z'),
    })
    expect(rangeBounds('week', now).since).toEqual(new Date('2026-12-10T22:00:00Z')) // 11 Dec 00:00 SAST
    expect(rangeBounds('month', now).since).toEqual(new Date('2026-11-17T22:00:00Z')) // 18 Nov 00:00 SAST
  })
})

describe('summarize', () => {
  it('earns only on handed-over orders and counts the rest by outcome', () => {
    const s = summarize([
      order('delivered', { payout: 6797 }),
      order('out_for_delivery', { payout: 2199 }),
      order('preparing', { payout: 5000 }),
      order('rejected', { payout: 3000 }),
      order('cancelled', { payout: 4000 }),
    ])
    expect(s).toMatchObject({ earnedCents: 8996, completed: 2, inProgress: 1, declined: 1, cancelled: 1 })
  })

  it('leaves out orders the store never saw (never paid)', () => {
    const list = [order('awaiting_payment'), order('cancelled', { paid: false }), order('cancelled')]
    expect(storeVisibleOrders(list)).toHaveLength(1)
    expect(summarize(list).cancelled).toBe(1)
  })

  it('averages prep time from Accept to Ready', () => {
    const s = summarize([
      order('delivered', { accepted: '2026-12-17T08:02:00Z', ready: '2026-12-17T08:12:00Z' }), // 10 min
      order('ready', { accepted: '2026-12-17T09:00:00Z', ready: '2026-12-17T09:20:00Z' }), // 20 min
      order('preparing', { accepted: '2026-12-17T09:30:00Z' }), // not ready yet: ignored
    ])
    expect(s.avgPrepMinutes).toBe(15)
    expect(summarize([order('pending')]).avgPrepMinutes).toBeNull()
  })

  it('labels each row’s money', () => {
    expect(rowEarning(order('delivered'))).toBe('earned')
    expect(rowEarning(order('ready'))).toBe('pending')
    expect(rowEarning(order('rejected'))).toBe('none')
  })
})
