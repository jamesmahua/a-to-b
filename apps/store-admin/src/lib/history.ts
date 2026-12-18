/**
 * Order history and earnings logic, kept free of React and Firebase so it can
 * be unit-tested (history.test.ts).
 */
import type { Cents, Order, OrderStatus } from '@repo/types'

export type HistoryRange = 'today' | 'yesterday' | 'week' | 'month'

export const HISTORY_RANGES: { value: HistoryRange; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
]

/** Most orders one range loads. Enough for a pilot store; paging comes later. */
export const HISTORY_LIMIT = 100

/** South Africa has no daylight saving: always UTC+2. */
const SAST_OFFSET_MS = 2 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** Midnight (SAST) at the start of the day `now` falls in, as a real instant. */
export function startOfSastDay(now: Date): Date {
  const local = now.getTime() + SAST_OFFSET_MS
  const midnightLocal = Math.floor(local / DAY_MS) * DAY_MS
  return new Date(midnightLocal - SAST_OFFSET_MS)
}

/**
 * From–to instants for a range, in South African days whatever the device's
 * clock zone. `until` is exclusive; `null` means "up to now".
 * "Last 7 days" = today plus the 6 days before it.
 */
export function rangeBounds(range: HistoryRange, now: Date): { since: Date; until: Date | null } {
  const today = startOfSastDay(now).getTime()
  switch (range) {
    case 'today':
      return { since: new Date(today), until: null }
    case 'yesterday':
      return { since: new Date(today - DAY_MS), until: new Date(today) }
    case 'week':
      return { since: new Date(today - 6 * DAY_MS), until: null }
    case 'month':
      return { since: new Date(today - 29 * DAY_MS), until: null }
  }
}

/** Handed to the driver (or delivered): the store has done its part and earns its payout. */
/** The order has left the store: with a driver, delivered, or collected by the customer (v0.15.0). */
export const EARNING_STATUSES: OrderStatus[] = ['out_for_delivery', 'delivered', 'collected']
/** Still on the board. */
export const OPEN_STATUSES: OrderStatus[] = ['pending', 'preparing', 'ready']

export interface HistorySummary {
  /** Sum of `storePayoutCents` over handed-over orders. */
  earnedCents: Cents
  completed: number
  inProgress: number
  declined: number
  cancelled: number
  /** Average minutes from Accept to Ready, or null when no order has both times. */
  avgPrepMinutes: number | null
}

/**
 * Orders the store actually received. Leaves out orders that were never paid
 * (still `awaiting_payment`, or cancelled before payment): the store never saw them.
 */
export function storeVisibleOrders(orders: Order[]): Order[] {
  return orders.filter((o) => o.status !== 'awaiting_payment' && !(o.status === 'cancelled' && !o.timestamps.paidAt))
}

export function summarize(orders: Order[]): HistorySummary {
  const visible = storeVisibleOrders(orders)
  let earnedCents = 0
  let completed = 0
  let inProgress = 0
  let declined = 0
  let cancelled = 0
  let prepTotal = 0
  let prepCount = 0

  for (const o of visible) {
    if (EARNING_STATUSES.includes(o.status)) {
      completed += 1
      earnedCents += o.pricing.storePayoutCents
    } else if (OPEN_STATUSES.includes(o.status)) inProgress += 1
    else if (o.status === 'rejected') declined += 1
    else if (o.status === 'cancelled') cancelled += 1

    const accepted = o.timestamps.acceptedAt?.toDate().getTime()
    const ready = o.timestamps.readyAt?.toDate().getTime()
    if (accepted !== undefined && ready !== undefined && ready >= accepted) {
      prepTotal += (ready - accepted) / 60000
      prepCount += 1
    }
  }

  return {
    earnedCents,
    completed,
    inProgress,
    declined,
    cancelled,
    avgPrepMinutes: prepCount ? Math.round(prepTotal / prepCount) : null,
  }
}

/** Status wording for history rows, in the store's words. */
export const HISTORY_STATUS_LABELS: Partial<Record<OrderStatus, string>> = {
  pending: 'New',
  preparing: 'Preparing',
  ready: 'Ready',
  out_for_delivery: 'Collected',
  delivered: 'Delivered',
  collected: 'Collected by customer',
  rejected: 'Declined',
  cancelled: 'Cancelled',
}

/** "R123.45 earned" money tone for a row: counts, doesn't count, or not yet. */
export function rowEarning(o: Order): 'earned' | 'none' | 'pending' {
  if (EARNING_STATUSES.includes(o.status)) return 'earned'
  if (OPEN_STATUSES.includes(o.status)) return 'pending'
  return 'none'
}
