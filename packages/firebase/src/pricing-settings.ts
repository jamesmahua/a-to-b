/**
 * Pricing settings (spec §10.5 step 5, v0.13.0): super admin edits the default
 * rates in config/pricing. Each save is a new version, recorded in
 * pricingHistory/{version} in the same transaction (the rules insist).
 */
import { collection, doc, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, type Unsubscribe } from 'firebase/firestore'
import {
  COLLECTIONS,
  PRICING_FIELDS,
  pricingProblems,
  type PricingConfig,
  type PricingHistoryEntry,
  type PricingValues,
} from '@repo/types'
import { getDb } from './app'
import type { Checker } from './drivers'
import { pricingRef } from './refs'

/** Today's pricing, live: the customer app and the settings screen follow changes as they happen. */
export const watchPricingConfig = (
  onData: (config: PricingConfig | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe =>
  onSnapshot(
    pricingRef(),
    (snap) => onData(snap.exists() ? snap.data() : null),
    (err) => onError?.(err),
  )

/** The latest pricing versions, newest first (super admin only). */
export const watchPricingHistory = (
  onData: (entries: PricingHistoryEntry[]) => void,
  onError?: (error: Error) => void,
  max = 10,
): Unsubscribe =>
  onSnapshot(
    query(collection(getDb(), COLLECTIONS.pricingHistory), orderBy('version', 'desc'), limit(max)),
    (snap) => onData(snap.docs.map((d) => d.data() as PricingHistoryEntry)),
    (err) => onError?.(err),
  )

export type PricingSaveProblem = 'invalid' | 'changed' | 'missing'

export class PricingSaveError extends Error {
  constructor(
    readonly problem: PricingSaveProblem,
    message: string,
  ) {
    super(message)
    this.name = 'PricingSaveError'
  }
}

/**
 * Saves new default rates as the next version. `basedOnVersion` is the version
 * the admin was looking at: if someone saved in between, nothing is written and
 * the admin sees the newer numbers first.
 */
export async function savePricing(values: PricingValues, by: Checker, basedOnVersion: number): Promise<number> {
  if (Object.keys(pricingProblems(values)).length > 0) {
    throw new PricingSaveError('invalid', 'Some values are outside the allowed range.')
  }
  const clean = Object.fromEntries(PRICING_FIELDS.map((f) => [f, values[f]])) as PricingValues
  return runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(pricingRef())
    if (!snap.exists()) throw new PricingSaveError('missing', 'Pricing isn’t set up yet. Run the seed script.')
    const current = snap.data()
    if (current.version !== basedOnVersion) {
      throw new PricingSaveError('changed', 'Someone else changed the pricing a moment ago.')
    }
    const version = current.version + 1
    tx.set(pricingRef(), {
      version,
      ...clean,
      updatedAt: serverTimestamp(),
      updatedBy: by.uid,
      updatedByName: by.name,
    } as never)
    tx.set(doc(getDb(), COLLECTIONS.pricingHistory, String(version)), {
      version,
      ...clean,
      changedBy: by.uid,
      changedByName: by.name,
      changedAt: serverTimestamp(),
    })
    return version
  })
}
