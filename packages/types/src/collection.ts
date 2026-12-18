/**
 * Collection orders (spec §12.2, v0.15.0, decisions #42 and #68): pickup times,
 * the hybrid prep time and the in-app reminders. Pure functions: every app and
 * the tests use the same answers.
 *
 * Times are South African (UTC+2, no daylight saving), whatever the phone says.
 */
import type { TimestampLike } from './common'
import type { Order, OrderPickup } from './order'
import { TERMINAL_STATUSES, isCollectionOrder } from './order'
import type { OpeningHours, Store, StorePrep, Weekday } from './store'
import {
  BUSY_EXTRA_MINUTES,
  PREP_AVERAGE_ORDERS,
  PREP_MINUTES_MAX,
  storeOffers,
  storePickupCutoff,
  storePrep,
} from './store'

/** Extra minutes between the promised ready time and the first slot a customer can pick. */
export const PICKUP_BUFFER_MINUTES = 5
/** Pickup slots are every 15 minutes. */
export const PICKUP_SLOT_MINUTES = 15
/** The in-app reminder for a chosen time comes this long before it. */
export const PICKUP_REMINDER_MINUTES = 15

const MINUTE = 60_000
const SAST_OFFSET_MS = 2 * 60 * MINUTE
const SA_WEEKDAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

const toDate = (t: TimestampLike | Date | null | undefined): Date | null =>
  t == null ? null : t instanceof Date ? t : t.toDate()

/** "13:30" in South African time. */
export function formatClock(t: TimestampLike | Date): string {
  const d = new Date(toDate(t)!.getTime() + SAST_OFFSET_MS)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** The weekday in South Africa right now. */
export function saWeekday(now: Date): Weekday {
  return SA_WEEKDAYS[new Date(now.getTime() + SAST_OFFSET_MS).getUTCDay()] ?? 'mon'
}

/** "08:30" on the same South African day as `now`, as a real moment in time. */
export function saTimeToday(now: Date, hhmm: string): Date {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  const sa = new Date(now.getTime() + SAST_OFFSET_MS)
  const midnightSaAsUtc = Date.UTC(sa.getUTCFullYear(), sa.getUTCMonth(), sa.getUTCDate())
  return new Date(midnightSaAsUtc - SAST_OFFSET_MS + (h * 60 + m) * MINUTE)
}

const roundUp5 = (n: number): number => Math.ceil(n / 5) * 5
const roundUpTo = (n: number, step: number): number => Math.ceil(n / step) * step

// ── The hybrid prep time ─────────────────────────────────────────────────────

/**
 * How long K&K promises the order takes, in minutes: the store's "usually
 * ready in" or, once ~10 orders are averaged, whichever is slower; plus 15 min
 * while the store says it's busy; rounded up to 5 minutes. The store is never
 * promised faster than it really works.
 */
export function promisedPrepMinutes(store: Pick<Partial<Store>, 'prep'>, now: Date): number {
  const prep = storePrep(store)
  let minutes = prep.usualMinutes
  if (prep.avgMinutes !== null && prep.avgCount >= PREP_AVERAGE_ORDERS) {
    minutes = Math.max(minutes, Math.ceil(prep.avgMinutes))
  }
  const busyUntil = toDate(prep.busyUntil)
  if (busyUntil && busyUntil.getTime() > now.getTime()) minutes += BUSY_EXTRA_MINUTES
  return roundUpTo(minutes, 5)
}

/**
 * The store's running average after one more order took `minutes` from
 * accept to ready. A rolling average over the last ~10 orders: each new order
 * counts for 1/10 once there are 10. Odd values (under a minute, or hours
 * because the store forgot to tap Ready) are clamped so one slip can't wreck it.
 */
export function updatedPrepAverage(prep: StorePrep, minutes: number): StorePrep {
  const m = Math.min(Math.max(Math.round(minutes), 1), PREP_MINUTES_MAX * 2)
  const count = Math.min(prep.avgCount + 1, PREP_AVERAGE_ORDERS)
  // One decimal: whole-minute rounding would stall a few minutes short of the real time.
  const avg = prep.avgMinutes === null ? m : Math.round((prep.avgMinutes + (m - prep.avgMinutes) / count) * 10) / 10
  return { ...prep, avgMinutes: avg, avgCount: count }
}

/** "Usually ready in 15 min · last 10 orders 22 min", for the store's Settings. */
export function prepSummary(store: Pick<Partial<Store>, 'prep'>, now: Date): string {
  const prep = storePrep(store)
  const promised = promisedPrepMinutes(store, now)
  if (prep.avgMinutes === null) return `Customers are told ${promised} min. Your average shows here after your first orders.`
  const avg = Math.round(prep.avgMinutes)
  const recent = `Your last ${prep.avgCount} order${prep.avgCount === 1 ? '' : 's'}: ${avg} min on average.`
  if (prep.avgCount < PREP_AVERAGE_ORDERS) return `${recent} Customers are told ${promised} min.`
  return `${recent} Customers are told ${promised} min (the slower of the two${
    promised > roundUp5(Math.max(prep.usualMinutes, avg)) ? ', plus Busy' : ''
  }).`
}

// ── Pickup times ─────────────────────────────────────────────────────────────

export type CollectionAvailability =
  | {
      ok: true
      /** "As soon as possible" promises this. */
      asapReadyBy: Date
      promisedPrepMinutes: number
      /** Same-day 15-minute slots the customer can pick (may be empty late in the day). */
      slots: Date[]
      /** Last pickup today. */
      lastPickup: Date
    }
  | { ok: false; reason: string }

type StoreForPickup = Pick<Store, 'name' | 'tradingStatus' | 'hours'> &
  Pick<Partial<Store>, 'offers' | 'prep' | 'pickupCutoffMinutes'>

/**
 * Can a customer order this store for collection right now, and for when?
 * Guard rails (decision #68): the store offers collection and is open now;
 * only today; nothing after the last pickup (closing time minus the store's
 * cut-off, 30 min by default); the earliest slot is now + prep + 5 min.
 */
export function collectionAvailability(store: StoreForPickup, now: Date): CollectionAvailability {
  if (!storeOffers(store).collection) return { ok: false, reason: `${store.name} doesn’t offer collection.` }
  if (store.tradingStatus !== 'open') return { ok: false, reason: `${store.name} isn’t taking orders right now.` }
  const today = (store.hours as OpeningHours)[saWeekday(now)]
  if (!today) return { ok: false, reason: `${store.name} is closed today.` }
  const opens = saTimeToday(now, today.open)
  const closes = saTimeToday(now, today.close)
  const lastPickup = new Date(closes.getTime() - storePickupCutoff(store) * MINUTE)
  if (now.getTime() < opens.getTime()) return { ok: false, reason: `${store.name} opens at ${today.open}.` }

  const prep = promisedPrepMinutes(store, now)
  const asapReadyBy = new Date(roundUpTo(now.getTime() + prep * MINUTE, MINUTE))
  if (asapReadyBy.getTime() > lastPickup.getTime()) {
    return { ok: false, reason: `It’s too late to collect from ${store.name} today. Last pickup is ${formatClock(lastPickup)}.` }
  }
  const slots: Date[] = []
  const earliest = now.getTime() + (prep + PICKUP_BUFFER_MINUTES) * MINUTE
  const step = PICKUP_SLOT_MINUTES * MINUTE
  // Slots sit on :00, :15, :30, :45 in SA time (the offset is whole hours, so UTC quarters match).
  for (let t = roundUpTo(earliest, step); t <= lastPickup.getTime(); t += step) slots.push(new Date(t))
  return { ok: true, asapReadyBy, promisedPrepMinutes: prep, slots, lastPickup }
}

/** Is this chosen slot still allowed? (Checked again when the order is placed.) */
export function isSlotStillValid(store: StoreForPickup, slot: Date, now: Date): boolean {
  const a = collectionAvailability(store, now)
  return a.ok && a.slots.some((s) => s.getTime() === slot.getTime())
}

// ── Labels and reminders ─────────────────────────────────────────────────────

/** Board and order screens: "For 13:30" or "ASAP · by 13:05". */
export function pickupLabel(pickup: Pick<OrderPickup, 'mode' | 'readyBy'> | null | undefined): string {
  if (!pickup) return ''
  return pickup.mode === 'scheduled' ? `For ${formatClock(pickup.readyBy)}` : `ASAP · by ${formatClock(pickup.readyBy)}`
}

/** When the order is wanted, for sorting the store's board (earliest first). Delivery orders: `null`. */
export function pickupTime(order: Pick<Order, 'pickup'>): number | null {
  const d = toDate(order.pickup?.readyBy)
  return d ? d.getTime() : null
}

/** Whole minutes until the promised time (negative once it's passed). */
export function minutesUntilPickup(order: Pick<Order, 'pickup'>, now: Date): number | null {
  const t = pickupTime(order)
  return t === null ? null : Math.ceil((t - now.getTime()) / MINUTE)
}

/** The live countdown for an ASAP order: "Ready in about 12 min", "Should be ready any minute". */
export function countdownText(order: Pick<Order, 'pickup'>, now: Date): string | null {
  const m = minutesUntilPickup(order, now)
  if (m === null) return null
  if (m > 1) return `Ready in about ${m} min`
  return 'Should be ready any minute'
}

/** Show the "collect in 15 minutes" reminder? Chosen times only, while the order is still open. */
export function pickupReminderDue(
  order: Pick<Order, 'pickup' | 'status' | 'fulfilment'>,
  now: Date,
): boolean {
  if (!isCollectionOrder(order) || order.pickup?.mode !== 'scheduled') return false
  if (TERMINAL_STATUSES.includes(order.status) || order.status === 'awaiting_payment') return false
  const m = minutesUntilPickup(order, now)
  return m !== null && m <= PICKUP_REMINDER_MINUTES && m > -PICKUP_REMINDER_MINUTES
}
