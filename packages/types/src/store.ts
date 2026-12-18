import type { TimestampLike, Vertical } from './common'
import type { Address } from './location'

/**
 * Has K&K approved this store to trade? Set by super admin, except that the
 * owner of a rejected store may fix it and send it again (back to pending).
 */
export const STORE_APPROVALS = ['pending', 'approved', 'rejected', 'suspended'] as const
export type StoreApproval = (typeof STORE_APPROVALS)[number]

/** The store's own switch: can customers order right now? */
export const TRADING_STATUSES = ['open', 'paused', 'closed'] as const
export type TradingStatus = (typeof TRADING_STATUSES)[number]

export const TRADING_STATUS_LABELS: Record<TradingStatus, string> = {
  open: 'Open',
  paused: 'Paused (too busy)',
  closed: 'Closed',
}

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Weekday = (typeof WEEKDAYS)[number]

/** "08:00"–"20:00" in SA time. `null` = closed that day. */
export type OpeningHours = Record<Weekday, { open: string; close: string } | null>

/** Product categories live on the store doc, so the store page loads in one read. */
export interface StoreCategory {
  id: string
  name: string
  sort: number
}

/**
 * stores/{storeId}
 * Public: anyone can read an approved store, even before logging in.
 */
export interface Store {
  id: string
  name: string
  /** Lowercase copy of `name`, for prefix search. */
  nameLower: string
  vertical: Vertical
  description: string
  /** uid of the store admin who owns it. */
  ownerUid: string
  phone: string
  address: Address
  /**
   * The suburbs whose customers see this store: where it delivers, and for a
   * collection-only store where its customers come from (v0.15.0). Customers
   * query with `array-contains`. The name stays for the existing index.
   */
  deliverySuburbIds: string[]
  /** Delivery, collection or both (v0.15.0). Missing on older stores = delivery only; use `storeOffers()`. */
  offers?: StoreOffers
  /** How long orders take, for collection pickup times (v0.15.0). Missing = the defaults; use `storePrep()`. */
  prep?: StorePrep | null
  /** No pickups in the last N minutes before closing (v0.15.0). Missing = 30. */
  pickupCutoffMinutes?: number
  approval: StoreApproval
  /**
   * What the store sees about K&K's last decision, e.g. why it was rejected.
   * Written by super admin only. Missing or `null` = nothing to show.
   */
  approvalNote?: string | null
  /** Who decided, when and why (super admin only). Kept when a rejected store sends again. */
  review?: StoreReview | null
  tradingStatus: TradingStatus
  hours: OpeningHours
  categories: StoreCategory[]
  /** Optional until Firebase Storage is set up. UI falls back to a tile in the vertical's colour. */
  imageUrl: string | null
  /**
   * The vendor terms the owner agreed to when registering (or last editing) the store.
   * `null` on stores created before in-app registration (seed, console).
   */
  vendorTerms: VendorTermsAcceptance | null
  createdAt: TimestampLike
  updatedAt: TimestampLike
}

/** What the store offers its customers (v0.15.0). At least one is on. */
export interface StoreOffers {
  delivery: boolean
  collection: boolean
}

/**
 * The hybrid prep time (v0.15.0, decision #68). The owner sets `usualMinutes`
 * in Settings; the store app keeps a running average of the last ~10 orders
 * (accept → ready) here, because customers can't read other people's orders.
 */
export interface StorePrep {
  /** "Usually ready in 15 min" (5–120). */
  usualMinutes: number
  /** Running average of recent accept → ready times (one decimal), or null before the first one. */
  avgMinutes: number | null
  /** How many orders the average covers (0–10). */
  avgCount: number
  /** "Busy: +15 min" until this time, or null. */
  busyUntil: TimestampLike | null
}

export interface VendorTermsAcceptance {
  version: string
  acceptedAt: TimestampLike
  acceptedByUid: string
}

// ── Store registration (spec §10.3, v0.12.0) ─────────────────────────────────

/**
 * Bump when the vendor terms summary on the registration form changes.
 * ⚠️ The full legal vendor agreement is still to be written (spec §9.3).
 */
export const STORE_VENDOR_TERMS_VERSION = '2026-12-17'

/** Most suburbs a store can deliver to. Same number in firestore.rules: change both, then deploy:rules. */
export const MAX_DELIVERY_SUBURBS = 5

/** Field limits, matched in firestore.rules. */
export const STORE_NAME_MAX = 80
export const STORE_DESCRIPTION_MAX = 300
export const STORE_ADDRESS_LINE_MAX = 120

/**
 * The fields a store's owner fills in (and may edit while the store is pending).
 * Everything else (approval, ownerUid, and anything super admin adds later such
 * as an approval note) is out of the owner's reach in the rules.
 */
export const STORE_REGISTRATION_FIELDS = [
  'name',
  'nameLower',
  'vertical',
  'description',
  'phone',
  'address',
  'deliverySuburbIds',
  'hours',
  'categories',
  'vendorTerms',
  'offers',
] as const

/**
 * Starting product categories for each type of store, so products have
 * somewhere to go. The store can change them later (product management).
 */
export const DEFAULT_STORE_CATEGORIES: Record<Vertical, StoreCategory[]> = {
  food: cats(['meals', 'Meals'], ['sides', 'Sides & extras'], ['drinks', 'Drinks'], ['desserts', 'Desserts']),
  essentials: cats(
    ['bread', 'Bread & bakery'],
    ['dairy', 'Dairy & eggs'],
    ['pantry', 'Pantry'],
    ['snacks', 'Snacks & sweets'],
    ['drinks', 'Drinks'],
    ['household', 'Household'],
  ),
  retail: cats(['featured', 'Featured'], ['clothing', 'Clothing'], ['accessories', 'Accessories'], ['home', 'Home']),
  parcels: cats(['parcels', 'Parcels'], ['documents', 'Documents']),
  services: cats(['services', 'Services']),
}

function cats(...list: [string, string][]): StoreCategory[] {
  return list.map(([id, name], i) => ({ id, name, sort: i + 1 }))
}

/**
 * A new store's id: its name as a URL-friendly slug plus 4 random characters,
 * e.g. "bra-sizwes-kitchen-7k2f". Set once and never changed, so links and
 * printed QR codes keep working if the store is renamed. `random` is injectable
 * for tests.
 */
export function makeStoreId(name: string, random: () => number = Math.random): string {
  const slug =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '') // é → e
      .replace(/['’`]/g, '') // Sizwe's → sizwes
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/g, '') || 'store'
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789' // no 0/o, 1/l/i: easy to read aloud
  let suffix = ''
  for (let i = 0; i < 4; i++) suffix += alphabet[Math.floor(random() * alphabet.length)]
  return `${slug}-${suffix}`
}

// ── Store approvals (spec §10.5 step 3, v0.13.0) ─────────────────────────────

export interface StoreReview {
  decidedBy: string
  decidedByName: string
  decidedAt: TimestampLike
  /** `null` when approved. */
  rejectReason: StoreRejectReason | null
}

export const STORE_REJECT_REASONS = [
  'details_unclear',
  'area_not_covered',
  'business_unconfirmed',
  'unreachable',
  'not_listable',
  'other',
] as const
export type StoreRejectReason = (typeof STORE_REJECT_REASONS)[number]

/** Admin-facing labels. */
export const STORE_REJECT_REASON_LABELS: Record<StoreRejectReason, string> = {
  details_unclear: 'Details missing or unclear',
  area_not_covered: 'Not delivering in this area yet',
  business_unconfirmed: 'Couldn’t confirm the business',
  unreachable: 'Couldn’t reach the store',
  not_listable: 'Not something we can list',
  other: 'Other',
}

/** Store-facing sentence, the start of approvalNote. */
export const STORE_REJECT_REASON_TEXT: Record<StoreRejectReason, string> = {
  details_unclear: 'Some of your store details are missing or unclear.',
  area_not_covered: 'We don’t deliver in your area yet.',
  business_unconfirmed: 'We couldn’t confirm your business details.',
  unreachable: 'We couldn’t reach you on the phone number you gave.',
  not_listable: 'This isn’t something we can list on Klick&Kolleka right now.',
  other: 'We couldn’t approve your store this time.',
}

/** Longest note super admin can add to a rejection (rules match). */
export const STORE_APPROVAL_NOTE_MAX = 300

/** The store-facing note: the reason sentence plus admin's optional words. */
export function storeRejectNote(reason: StoreRejectReason, note: string | null | undefined): string {
  const extra = note?.trim()
  return extra ? `${STORE_REJECT_REASON_TEXT[reason]} ${extra}` : STORE_REJECT_REASON_TEXT[reason]
}

/** Can the owner edit the registration form? While waiting, or to fix a rejection. */
export const canEditRegistration = (approval: StoreApproval): boolean => approval === 'pending' || approval === 'rejected'

/**
 * Things worth a look before approving. Hints only, never blockers: K&K
 * checks the store by phone, and the owner can fix most of these later.
 */
export function storeReadinessHints(
  store: Pick<Store, 'description' | 'hours' | 'vendorTerms' | 'deliverySuburbIds'> & Pick<Partial<Store>, 'offers'>,
): string[] {
  const hints: string[] = []
  if (!store.vendorTerms) hints.push('No vendor terms on record (added before in-app registration).')
  else if (store.vendorTerms.version !== STORE_VENDOR_TERMS_VERSION) hints.push('Agreed to an older version of the vendor terms.')
  if (!store.description?.trim()) hints.push('No description for customers.')
  if (!Object.values(store.hours).some((d) => d !== null)) hints.push('Closed every day in its opening hours.')
  if (store.deliverySuburbIds.length === 0) {
    hints.push(storeOffers(store).delivery ? 'No delivery suburbs.' : 'No suburbs for its customers.')
  }
  return hints
}

// ── Delivery and collection (spec §12.2, v0.15.0) ────────────────────────────

/** What a store offers. Stores from before v0.15.0 deliver only. */
export function storeOffers(store: Pick<Partial<Store>, 'offers'>): StoreOffers {
  const o = store.offers
  if (!o || (!o.delivery && !o.collection)) return { delivery: true, collection: false }
  return { delivery: o.delivery === true, collection: o.collection === true }
}

export type StoreOfferChoice = 'both' | 'delivery' | 'collection'

export const STORE_OFFER_CHOICES: StoreOfferChoice[] = ['both', 'delivery', 'collection']

export const STORE_OFFER_LABELS: Record<StoreOfferChoice, string> = {
  both: 'Delivery and collection',
  delivery: 'Delivery only',
  collection: 'Collection only',
}

export const STORE_OFFER_HINTS: Record<StoreOfferChoice, string> = {
  both: 'A Klick&Kolleka driver delivers, or customers order ahead and collect.',
  delivery: 'A Klick&Kolleka driver brings the order to the customer.',
  collection: 'Customers order ahead and collect at your counter. No driver.',
}

export const offerChoiceOf = (offers: StoreOffers): StoreOfferChoice =>
  offers.delivery && offers.collection ? 'both' : offers.collection ? 'collection' : 'delivery'

export const offersFromChoice = (choice: StoreOfferChoice): StoreOffers => ({
  delivery: choice !== 'collection',
  collection: choice !== 'delivery',
})

/** "Delivery · Collect", for store cards. */
export function storeOffersLabel(store: Pick<Partial<Store>, 'offers'>): string {
  const o = storeOffers(store)
  return [o.delivery && 'Delivery', o.collection && 'Collect'].filter(Boolean).join(' · ')
}

/** Choices and limits for the store's Settings (rules match). */
export const PREP_MINUTE_CHOICES = [5, 10, 15, 20, 30, 45, 60, 90] as const
export const PREP_MINUTES_MIN = 5
export const PREP_MINUTES_MAX = 120
export const DEFAULT_PREP_MINUTES = 15
/** How many recent orders the running average covers. */
export const PREP_AVERAGE_ORDERS = 10
export const PICKUP_CUTOFF_CHOICES = [15, 30, 45, 60] as const
export const DEFAULT_PICKUP_CUTOFF_MINUTES = 30
/** "Busy: +15 min" adds this, for this long. */
export const BUSY_EXTRA_MINUTES = 15
export const BUSY_FOR_MINUTES = 60

export function storePrep(store: Pick<Partial<Store>, 'prep'>): StorePrep {
  const p = store.prep
  return {
    usualMinutes: p?.usualMinutes ?? DEFAULT_PREP_MINUTES,
    avgMinutes: p?.avgMinutes ?? null,
    avgCount: p?.avgCount ?? 0,
    busyUntil: p?.busyUntil ?? null,
  }
}

export const storePickupCutoff = (store: Pick<Partial<Store>, 'pickupCutoffMinutes'>): number =>
  store.pickupCutoffMinutes ?? DEFAULT_PICKUP_CUTOFF_MINUTES
