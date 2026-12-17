import type { TimestampLike, Vertical } from './common'
import type { Address } from './location'

/** Has K&K approved this store to trade? Set by super admin only. */
export const STORE_APPROVALS = ['pending', 'approved', 'suspended'] as const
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
  /** Suburbs this store delivers to. Customers query with `array-contains`. */
  deliverySuburbIds: string[]
  approval: StoreApproval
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
