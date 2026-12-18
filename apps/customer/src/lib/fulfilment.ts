/**
 * Delivery or collection, from the customer's side (v0.15.0). Pure functions:
 * store page, cart and checkout all ask the same questions and get the same
 * answers, and every case is tested in fulfilment.test.ts.
 */
import {
  collectionAvailability,
  formatClock,
  saWeekday,
  storeOffers,
  type CollectionAvailability,
  type Fulfilment,
  type OpeningHours,
  type PickupMode,
  type Store,
  type Weekday,
} from '@repo/types'

type StoreForOptions = Pick<Store, 'name' | 'tradingStatus' | 'hours' | 'deliverySuburbIds'> &
  Pick<Partial<Store>, 'offers' | 'prep' | 'pickupCutoffMinutes'>

export type DeliveryOption = { ok: true } | { ok: false; reason: string }

export interface StoreOptions {
  delivery: DeliveryOption
  collection: CollectionAvailability
}

/** Can this store deliver to the customer's suburb right now, and can they collect from it? */
export function storeOptions(store: StoreForOptions, suburb: { id: string; name: string } | null, now: Date): StoreOptions {
  const offers = storeOffers(store)
  let delivery: DeliveryOption
  if (!offers.delivery) delivery = { ok: false, reason: `${store.name} doesn’t deliver: order ahead and collect.` }
  else if (store.tradingStatus !== 'open') delivery = { ok: false, reason: `${store.name} isn’t taking orders right now.` }
  else if (!suburb) delivery = { ok: false, reason: 'Choose your suburb to see if it delivers to you.' }
  else if (!store.deliverySuburbIds.includes(suburb.id)) delivery = { ok: false, reason: `${store.name} doesn’t deliver to ${suburb.name}.` }
  else delivery = { ok: true }
  return { delivery, collection: collectionAvailability(store, now) }
}

/** The choice checkout starts with: delivery when possible, otherwise collection, otherwise none. */
export function defaultFulfilment(options: StoreOptions): Fulfilment | null {
  if (options.delivery.ok) return 'delivery'
  if (options.collection.ok) return 'collection'
  return null
}

/** How the cart prices a store before checkout: collection for collection-only stores, else delivery. */
export function cartFulfilment(store: { offers?: Store['offers'] }): Fulfilment {
  return storeOffers(store).delivery ? 'delivery' : 'collection'
}

/** Why nothing can be ordered from this store, in one sentence (both options closed), or null. */
export function storeProblem(
  store: StoreForOptions | null,
  fallbackName: string,
  suburb: { id: string; name: string },
  now: Date,
): string | null {
  if (!store) return `${fallbackName} is no longer on Klick&Kolleka.`
  if (store.tradingStatus !== 'open') return `${store.name} isn’t taking orders right now.`
  const o = storeOptions(store, suburb, now)
  if (o.delivery.ok || o.collection.ok) return null
  const offers = storeOffers(store)
  if (!offers.collection) return o.delivery.ok ? null : o.delivery.reason
  if (!offers.delivery) return o.collection.ok ? null : o.collection.reason
  return `${store.name} doesn’t deliver to ${suburb.name}, and collection isn’t possible: ${lowerFirst(o.collection.ok ? '' : o.collection.reason)}`
}

const lowerFirst = (s: string) => (s ? s[0]!.toLowerCase() + s.slice(1) : s)

// ── The customer's pickup choice ─────────────────────────────────────────────

export interface PickupChoice {
  mode: PickupMode
  /** The chosen slot (ms), for `scheduled`. */
  slotMs: number | null
}

export const ASAP: PickupChoice = { mode: 'asap', slotMs: null }

/**
 * Turns the customer's choice into what goes on the order, checked against
 * the store's availability *now* (the moment they pay). A slot that has
 * passed, or ASAP after the last pickup, comes back as a plain-words problem.
 */
export function resolvePickup(
  store: Parameters<typeof collectionAvailability>[0],
  choice: PickupChoice,
  now: Date,
): { ok: true; pickup: { mode: PickupMode; readyBy: Date; promisedPrepMinutes: number } } | { ok: false; problem: string } {
  const a = collectionAvailability(store, now)
  if (!a.ok) return { ok: false, problem: a.reason }
  if (choice.mode === 'asap') {
    return { ok: true, pickup: { mode: 'asap', readyBy: a.asapReadyBy, promisedPrepMinutes: a.promisedPrepMinutes } }
  }
  const slot = a.slots.find((s) => s.getTime() === choice.slotMs)
  if (!slot) {
    return {
      ok: false,
      problem: `The pickup time you chose at ${store.name} isn’t available any more. Please pick another time.`,
    }
  }
  return { ok: true, pickup: { mode: 'scheduled', readyBy: slot, promisedPrepMinutes: a.promisedPrepMinutes } }
}

/** "As soon as possible (ready by 12:40)" */
export const asapLabel = (a: Extract<CollectionAvailability, { ok: true }>) =>
  `As soon as possible (ready by ${formatClock(a.asapReadyBy)})`

// ── Hours for the store page ─────────────────────────────────────────────────

const DAY_ORDER: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const DAY_NAMES: Record<Weekday, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' }

/** "Open until 21:00", "Opens at 08:00", "Closed for the day · opens Mon 06:00", "Closed today". */
export function todayHoursLine(store: Pick<Store, 'hours' | 'tradingStatus'>, now: Date): string {
  const hours = store.hours as OpeningHours
  const day = saWeekday(now)
  const today = hours[day]
  const clock = formatClock(now)
  if (today && clock < today.open) return `Opens at ${today.open}`
  if (today && clock < today.close) {
    if (store.tradingStatus === 'paused') return `Paused for now · open until ${today.close}`
    if (store.tradingStatus === 'closed') return `Closed right now · usually open until ${today.close}`
    return `Open until ${today.close}`
  }
  // Closed for the rest of today: find the next day it opens.
  const start = DAY_ORDER.indexOf(day)
  for (let i = 1; i <= 7; i++) {
    const next = DAY_ORDER[(start + i) % 7]!
    const h = hours[next]
    if (h) return `${today ? 'Closed for the day' : 'Closed today'} · opens ${i === 1 ? 'tomorrow' : DAY_NAMES[next]} ${h.open}`
  }
  return 'Closed'
}

/** The week in one line per run of same hours: "Mon–Sat 06:00–21:00", "Sun 07:00–18:00". */
export function weekHours(hours: OpeningHours): string[] {
  const lines: string[] = []
  let i = 0
  while (i < 7) {
    const day = DAY_ORDER[i]!
    const h = hours[day]
    let j = i
    while (j + 1 < 7) {
      const n = hours[DAY_ORDER[j + 1]!]
      if ((n === null && h === null) || (n && h && n.open === h.open && n.close === h.close)) j++
      else break
    }
    const days = j > i ? `${DAY_NAMES[day]}–${DAY_NAMES[DAY_ORDER[j]!]}` : DAY_NAMES[day]
    lines.push(`${days} ${h ? `${h.open}–${h.close}` : 'closed'}`)
    i = j + 1
  }
  return lines
}

/** Opens Google Maps at the store (app on a phone, website in a browser). No map data used until tapped. */
export function directionsUrl(address: { line1: string; line2?: string | null; suburbName: string }): string {
  const q = [address.line1, address.line2, address.suburbName, 'South Africa'].filter(Boolean).join(', ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}
