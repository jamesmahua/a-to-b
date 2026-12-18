/**
 * The store registration form (spec §10.3, v0.12.0) as plain functions, so it
 * can be unit tested (register.test.ts). Deliberately light: what the store is,
 * where it is, where it delivers and when it's open. No ID numbers, no bank
 * details (POPIA: only what's needed to approve and list the store).
 */
import {
  MAX_DELIVERY_SUBURBS,
  STORE_ADDRESS_LINE_MAX,
  STORE_DESCRIPTION_MAX,
  STORE_NAME_MAX,
  STORE_VENDOR_TERMS_VERSION,
  VERTICALS,
  VERTICAL_LABELS,
  WEEKDAYS,
  storeOffers,
  type StoreOffers,
  type OpeningHours,
  type Store,
  type Suburb,
  type Vertical,
  type Weekday,
} from '@repo/types'
import type { StoreRegistrationInput } from '@repo/firebase'

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}

/** The five store types, with a hint so vendors pick the right one. */
export const STORE_TYPE_OPTIONS: { value: Vertical; label: string; hint: string }[] = VERTICALS.map((v) => ({
  value: v,
  label: VERTICAL_LABELS[v],
  hint: {
    food: 'Restaurants, takeaways, kotas, bakeries',
    retail: 'Clothing, electronics, gifts, homeware',
    essentials: 'Spazas, groceries, pharmacies, convenience',
    parcels: 'Courier and parcel drop-off points',
    services: 'Laundry, repairs, cleaning and more',
  }[v],
}))

// ── Form state ────────────────────────────────────────────────────────────────

export interface DayHours {
  open: boolean
  /** As typed; tidied by parseTime. */
  from: string
  to: string
}

export interface RegisterForm {
  name: string
  vertical: Vertical | null
  description: string
  phone: string
  line1: string
  line2: string
  suburbId: string | null
  deliverySuburbIds: string[]
  hours: Record<Weekday, DayHours>
  /** Delivery, collection or both (v0.15.0). */
  offers: StoreOffers
  acceptTerms: boolean
}

export type RegisterField = keyof RegisterForm | `hours.${Weekday}`
export type RegisterErrors = Partial<Record<RegisterField, string>>

/** Mon–Sat 08:00–18:00, Sunday closed: a common small-shop week to start from. */
export function defaultHours(): Record<Weekday, DayHours> {
  const day = (open: boolean): DayHours => ({ open, from: '08:00', to: '18:00' })
  return { mon: day(true), tue: day(true), wed: day(true), thu: day(true), fri: day(true), sat: day(true), sun: day(false) }
}

export function emptyForm(): RegisterForm {
  return {
    name: '',
    vertical: null,
    description: '',
    phone: '',
    line1: '',
    line2: '',
    suburbId: null,
    deliverySuburbIds: [],
    hours: defaultHours(),
    offers: { delivery: true, collection: false },
    acceptTerms: false,
  }
}

/** Prefills the form from a pending store, for Edit. Terms count as accepted only for the current version. */
export function formFromStore(store: Store): RegisterForm {
  const hours = {} as Record<Weekday, DayHours>
  for (const d of WEEKDAYS) {
    const h = store.hours?.[d]
    hours[d] = h ? { open: true, from: h.open, to: h.close } : { open: false, from: '08:00', to: '18:00' }
  }
  return {
    name: store.name,
    vertical: store.vertical,
    description: store.description ?? '',
    phone: store.phone ?? '',
    line1: store.address?.line1 ?? '',
    line2: store.address?.line2 ?? '',
    suburbId: store.address?.suburbId ?? null,
    deliverySuburbIds: store.deliverySuburbIds ?? [],
    hours,
    offers: storeOffers(store),
    acceptTerms: store.vendorTerms?.version === STORE_VENDOR_TERMS_VERSION,
  }
}

/** Does this store need to (re-)accept the vendor terms? */
export function needsTermsAcceptance(store: Pick<Store, 'vendorTerms'> | null): boolean {
  return store?.vendorTerms?.version !== STORE_VENDOR_TERMS_VERSION
}

// ── Small helpers ─────────────────────────────────────────────────────────────

/**
 * Tidies a South African phone number: "082 123 4567", "(011) 422-1234",
 * "+27 82 123 4567" and "27821234567" all work. Returns 0821234567 or
 * +27821234567 style, or null if it isn't a valid SA number.
 */
export function normalizePhone(text: string): string | null {
  const digits = text.replace(/[\s\-().]/g, '')
  if (/^0\d{9}$/.test(digits)) return digits
  if (/^\+27\d{9}$/.test(digits)) return digits
  if (/^27\d{9}$/.test(digits)) return `+${digits}`
  return null
}

/** "8", "8:00", "08:00", "8h00", "0800", "17.30" → "08:00" / "17:30". null if not a real time. */
export function parseTime(text: string): string | null {
  const t = text.trim().toLowerCase().replace('h', ':').replace('.', ':')
  let m = /^(\d{1,2}):(\d{2})$/.exec(t)
  if (!m && /^\d{3,4}$/.test(t)) m = /^(\d{1,2})(\d{2})$/.exec(t)
  if (!m && /^\d{1,2}$/.test(t)) m = [t, t, '00'] as unknown as RegExpExecArray
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

/** Opens Monday's times on every day (keeps each day's open/closed as Monday's). */
export function copyMondayToAll(hours: Record<Weekday, DayHours>): Record<Weekday, DayHours> {
  const mon = hours.mon
  const out = {} as Record<Weekday, DayHours>
  for (const d of WEEKDAYS) out[d] = { ...mon }
  return out
}

/** Ticks or unticks a delivery suburb, up to MAX_DELIVERY_SUBURBS. Returns the same list if full. */
export function toggleDeliverySuburb(list: string[], id: string): string[] {
  if (list.includes(id)) return list.filter((x) => x !== id)
  if (list.length >= MAX_DELIVERY_SUBURBS) return list
  return [...list, id]
}

/** Picking the store's own suburb also ticks it for delivery, if there's room. */
export function withOwnSuburb(form: RegisterForm, suburbId: string): RegisterForm {
  const delivery =
    form.deliverySuburbIds.includes(suburbId) || form.deliverySuburbIds.length >= MAX_DELIVERY_SUBURBS
      ? form.deliverySuburbIds
      : [suburbId, ...form.deliverySuburbIds]
  return { ...form, suburbId, deliverySuburbIds: delivery }
}

// ── Checking ──────────────────────────────────────────────────────────────────

/** Every problem with the form, in plain words. Empty object = ready to send. */
export function validateRegistration(form: RegisterForm, suburbs: Pick<Suburb, 'id'>[], termsRequired = true): RegisterErrors {
  const e: RegisterErrors = {}
  const name = form.name.trim()
  if (!name) e.name = 'Please enter your store’s name.'
  else if (name.length > STORE_NAME_MAX) e.name = `Please keep the name to ${STORE_NAME_MAX} characters.`

  if (!form.vertical) e.vertical = 'Please choose what kind of store you are.'
  if (form.description.trim().length > STORE_DESCRIPTION_MAX)
    e.description = `Please keep this to ${STORE_DESCRIPTION_MAX} characters.`

  if (!normalizePhone(form.phone)) e.phone = 'Please enter a South African number, like 082 123 4567 or 011 422 1234.'

  if (!form.line1.trim()) e.line1 = 'Please enter your street address.'
  else if (form.line1.trim().length > STORE_ADDRESS_LINE_MAX) e.line1 = 'That address is too long.'
  if (form.line2.trim().length > STORE_ADDRESS_LINE_MAX) e.line2 = 'That’s too long.'

  const known = new Set(suburbs.map((s) => s.id))
  if (!form.suburbId || !known.has(form.suburbId)) e.suburbId = 'Please choose your suburb.'

  const delivery = form.deliverySuburbIds.filter((id) => known.has(id))
  if (delivery.length === 0) {
    e.deliverySuburbIds = form.offers.delivery
      ? 'Please choose at least one suburb you deliver to.'
      : 'Please choose at least one suburb your customers come from.'
  }
  else if (form.deliverySuburbIds.length > MAX_DELIVERY_SUBURBS)
    e.deliverySuburbIds = `You can choose up to ${MAX_DELIVERY_SUBURBS} suburbs for now.`

  let anyOpen = false
  for (const d of WEEKDAYS) {
    const h = form.hours[d]
    if (!h.open) continue
    anyOpen = true
    const from = parseTime(h.from)
    const to = parseTime(h.to)
    if (!from || !to) e[`hours.${d}`] = 'Use times like 08:00 and 18:00.'
    else if (to <= from) e[`hours.${d}`] = 'Closing time must be after opening time.'
  }
  if (!anyOpen) e.hours = 'Please open on at least one day.'

  if (termsRequired && !form.acceptTerms) e.acceptTerms = 'Please agree to the vendor terms to continue.'
  return e
}

/** The tidied values to save. Call only after validateRegistration found nothing. */
export function toRegistrationInput(form: RegisterForm, suburbs: Pick<Suburb, 'id' | 'name'>[]): StoreRegistrationInput {
  const suburb = suburbs.find((s) => s.id === form.suburbId)!
  const known = new Set(suburbs.map((s) => s.id))
  const hours = {} as OpeningHours
  for (const d of WEEKDAYS) {
    const h = form.hours[d]
    hours[d] = h.open ? { open: parseTime(h.from)!, close: parseTime(h.to)! } : null
  }
  return {
    name: form.name.trim(),
    vertical: form.vertical!,
    description: form.description.trim(),
    phone: normalizePhone(form.phone)!,
    address: { line1: form.line1.trim(), line2: form.line2.trim() || null, suburbId: suburb.id, suburbName: suburb.name },
    deliverySuburbIds: form.deliverySuburbIds.filter((id) => known.has(id)),
    hours,
    offers: form.offers,
  }
}

/** One line for the waiting screen: "Mon–Sat 08:00–18:00 · Sun closed". */
export function hoursSummary(hours: OpeningHours): string {
  const short: Record<Weekday, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' }
  const key = (d: Weekday) => (hours[d] ? `${hours[d]!.open}–${hours[d]!.close}` : 'closed')
  const parts: string[] = []
  let start = 0
  for (let i = 1; i <= WEEKDAYS.length; i++) {
    if (i < WEEKDAYS.length && key(WEEKDAYS[i]!) === key(WEEKDAYS[start]!)) continue
    const first = short[WEEKDAYS[start]!]
    const last = short[WEEKDAYS[i - 1]!]
    parts.push(`${first === last ? first : `${first}–${last}`} ${key(WEEKDAYS[start]!)}`)
    start = i
  }
  return parts.join(' · ')
}

/** "benoni-central" → "Benoni Central", for showing delivery suburbs without an extra read. */
export function suburbLabel(id: string): string {
  return id
    .split('-')
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(' ')
}

/** "0821234567" → "082 123 4567"; "+27821234567" → "+27 82 123 4567". Anything else as is. */
export function formatPhone(phone: string): string {
  if (/^0\d{9}$/.test(phone)) return `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`
  if (/^\+27\d{9}$/.test(phone)) return `+27 ${phone.slice(3, 5)} ${phone.slice(5, 8)} ${phone.slice(8)}`
  return phone
}

/** How long the board shows "You're approved" (while the store is still closed). */
export const JUST_APPROVED_DAYS = 14

/**
 * Show the "You're approved" welcome? Only for a store K&K approved in the last
 * two weeks that hasn't opened yet (v0.13.0). Seed and console stores have no
 * review, so they never see it.
 */
export function showApprovedWelcome(store: Pick<Store, 'approval' | 'tradingStatus' | 'review'>, now: Date): boolean {
  if (store.approval !== 'approved' || store.tradingStatus === 'open') return false
  const at = store.review?.decidedAt?.toDate?.()
  if (!at) return false
  return now.getTime() - at.getTime() < JUST_APPROVED_DAYS * 24 * 60 * 60 * 1000
}

/**
 * Wording for the suburbs card (v0.15.0): a store that delivers picks where it
 * delivers; a collection-only store picks where its customers come from (the
 * same list decides which customers see it).
 */
export function suburbsWording(offers: StoreOffers): { heading: string; label: string; hint: string } {
  if (offers.delivery) {
    return {
      heading: 'Where you deliver',
      label: 'Suburbs you deliver to',
      hint: offers.collection
        ? 'Customers in these suburbs see your store, for delivery or to collect. Your own suburb is usually one.'
        : 'Customers in these suburbs will see your store. Your own suburb is usually one.',
    }
  }
  return {
    heading: 'Where your customers come from',
    label: 'Suburbs your customers come from',
    hint: 'Customers in these suburbs see your store and can order to collect. Your own suburb is usually one.',
  }
}
