/**
 * Store admin: registering and running the store. Registration (v0.12.0),
 * products (sold out, price) and the Open / Paused / Closed switch. The security
 * rules allow exactly these changes for the store's own admin
 * (firestore.rules: stores, products, users).
 */
import { Timestamp, onSnapshot, serverTimestamp, updateDoc, writeBatch, type Unsubscribe } from 'firebase/firestore'
import {
  BUSY_FOR_MINUTES,
  DEFAULT_STORE_CATEGORIES,
  storePrep,
  type Store,
  type StoreOffers,
  STORE_VENDOR_TERMS_VERSION,
  makeStoreId,
  type Address,
  type Cents,
  type OpeningHours,
  type Product,
  type TradingStatus,
  type Vertical,
} from '@repo/types'
import { getDb } from './app'
import { productRef, productsCol, storeRef, userRef } from './refs'

// ── Registration (spec §10.3, v0.12.0) ────────────────────────────────────────

/** What the registration form collects. Checked again by the rules. */
export interface StoreRegistrationInput {
  name: string
  vertical: Vertical
  description: string
  /** Already tidied: 0821234567 or +27821234567. */
  phone: string
  address: Address
  deliverySuburbIds: string[]
  hours: OpeningHours
  /** Delivery, collection or both (v0.15.0). */
  offers: StoreOffers
}

/**
 * Sends a new store for approval and links it to the account, in ONE batch:
 * either both are saved or neither, so no store is ever left without its owner.
 * The store starts pending and closed, with the default product categories for
 * its type. Returns the new store's id.
 */
export async function registerStore(uid: string, input: StoreRegistrationInput): Promise<string> {
  const storeId = makeStoreId(input.name)
  const batch = writeBatch(getDb())
  batch.set(storeRef(storeId), {
    id: storeId,
    ...profileFields(input),
    ownerUid: uid,
    approval: 'pending',
    tradingStatus: 'closed',
    categories: DEFAULT_STORE_CATEGORIES[input.vertical],
    imageUrl: null,
    vendorTerms: { version: STORE_VENDOR_TERMS_VERSION, acceptedAt: serverTimestamp(), acceptedByUid: uid },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  } as never)
  batch.update(userRef(uid), { storeId, updatedAt: serverTimestamp() } as never)
  await batch.commit()
  return storeId
}

/**
 * Edits a registration while it's still pending (the rules refuse it once
 * K&K has approved). With `resend`, fixes a rejected store and sends it for
 * approval again: back to pending (v0.13.0). If the store type changed, the starting categories follow,
 * since no products can exist yet. Re-accepts the terms if the store agreed to
 * an older version (or none).
 */
export function updateStoreRegistration(
  uid: string,
  storeId: string,
  input: StoreRegistrationInput,
  opts: { verticalChanged: boolean; acceptTerms: boolean; resend?: boolean },
): Promise<void> {
  return updateDoc(storeRef(storeId), {
    ...profileFields(input),
    ...(opts.resend ? { approval: 'pending' } : {}),
    ...(opts.verticalChanged ? { categories: DEFAULT_STORE_CATEGORIES[input.vertical] } : {}),
    ...(opts.acceptTerms
      ? { vendorTerms: { version: STORE_VENDOR_TERMS_VERSION, acceptedAt: serverTimestamp(), acceptedByUid: uid } }
      : {}),
    updatedAt: serverTimestamp(),
  } as never)
}

function profileFields(input: StoreRegistrationInput) {
  const name = input.name.trim()
  return {
    name,
    nameLower: name.toLowerCase(),
    vertical: input.vertical,
    description: input.description.trim(),
    phone: input.phone,
    address: {
      line1: input.address.line1.trim(),
      line2: input.address.line2?.trim() || null,
      suburbId: input.address.suburbId,
      suburbName: input.address.suburbName,
    },
    deliverySuburbIds: input.deliverySuburbIds,
    hours: input.hours,
    offers: { delivery: input.offers.delivery, collection: input.offers.collection },
  }
}

/**
 * Every product of one store, live, including sold-out ones and (for the owner)
 * hidden ones. A switch flipped on one phone shows on the store's other devices
 * straight away. Small list (a store has tens of products), so no paging.
 */
export const watchStoreProducts = (
  storeId: string,
  onData: (products: Product[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe =>
  onSnapshot(
    productsCol(storeId),
    (snap) => onData(snap.docs.map((d) => d.data())),
    (err) => onError?.(err),
  )

// setProductInStock / setProductPrice moved to products.ts in v0.14.0 (they now record who changed them).

/** Open / Paused / Closed. Paused and Closed stop new orders; open orders carry on. */
export const setTradingStatus = (storeId: string, tradingStatus: TradingStatus): Promise<void> =>
  updateDoc(storeRef(storeId), { tradingStatus, updatedAt: serverTimestamp() })

// ── Delivery and collection settings (v0.15.0) ───────────────────────────────

export interface CollectionSettingsInput {
  offers: StoreOffers
  /** "Usually ready in" (5–120 min). */
  usualPrepMinutes: number
  /** Last pickup this many minutes before closing. */
  pickupCutoffMinutes: number
}

/**
 * The store's Settings: what it offers, its usual prep time and the last-pickup
 * cut-off. Keeps the running average and Busy as they are. The rules allow the
 * owner these fields at any time (an everyday choice, like Open / Paused).
 */
export function saveCollectionSettings(
  store: Pick<Store, 'id'> & Pick<Partial<Store>, 'prep'>,
  input: CollectionSettingsInput,
): Promise<void> {
  if (!input.offers.delivery && !input.offers.collection) throw new Error('Choose delivery, collection or both.')
  return updateDoc(storeRef(store.id), {
    offers: { delivery: input.offers.delivery, collection: input.offers.collection },
    prep: { ...storePrep(store), usualMinutes: input.usualPrepMinutes },
    pickupCutoffMinutes: input.pickupCutoffMinutes,
    updatedAt: serverTimestamp(),
  } as never)
}

/** "Busy: +15 min" for the next hour, or off again. */
export function setStoreBusy(store: Pick<Store, 'id'> & Pick<Partial<Store>, 'prep'>, busy: boolean): Promise<void> {
  const busyUntil = busy ? Timestamp.fromMillis(Date.now() + BUSY_FOR_MINUTES * 60_000) : null
  return updateDoc(storeRef(store.id), {
    prep: { ...storePrep(store), busyUntil },
    updatedAt: serverTimestamp(),
  } as never)
}

