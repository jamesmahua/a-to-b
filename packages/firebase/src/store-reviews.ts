/**
 * Super admin's store approvals (spec §10.5 step 3, v0.13.0). The owner's
 * "fix and send again" is updateStoreRegistration(..., { resend: true }).
 */
import { limit, onSnapshot, query, runTransaction, serverTimestamp, type Unsubscribe } from 'firebase/firestore'
import {
  STORE_APPROVAL_NOTE_MAX,
  storeRejectNote,
  type Store,
  type StoreRejectReason,
} from '@repo/types'
import { getDb } from './app'
import type { Checker } from './drivers'
import { storeRef, storesCol } from './refs'

/**
 * Super admin: every store, live, for the Waiting / Approved / Rejected lists.
 * Small list in the pilot, so no paging; revisit past a few hundred stores.
 */
export const watchAllStores = (
  onData: (stores: Store[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe =>
  onSnapshot(
    query(storesCol(), limit(500)),
    (snap) => onData(snap.docs.map((d) => d.data())),
    (err) => onError?.(err),
  )

export type StoreReviewProblem = 'not_found' | 'not_waiting' | 'note_too_long'

export class StoreReviewError extends Error {
  constructor(
    readonly problem: StoreReviewProblem,
    message: string,
  ) {
    super(message)
    this.name = 'StoreReviewError'
  }
}

/** Re-reads the store in a transaction, so two admins can't both decide. */
async function decide(storeId: string, run: (store: Store) => Record<string, unknown>): Promise<void> {
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(storeRef(storeId))
    if (!snap.exists()) throw new StoreReviewError('not_found', 'This store no longer exists.')
    const store = snap.data()
    if (store.approval !== 'pending') {
      throw new StoreReviewError('not_waiting', 'Someone has already decided on this store.')
    }
    tx.update(storeRef(storeId), { ...run(store), updatedAt: serverTimestamp() })
  })
}

/** Approve: the store starts Closed, so the owner opens it once products are in. */
export const approveStore = (storeId: string, by: Checker): Promise<void> =>
  decide(storeId, () => ({
    approval: 'approved',
    approvalNote: null,
    tradingStatus: 'closed',
    review: { decidedBy: by.uid, decidedByName: by.name, decidedAt: serverTimestamp(), rejectReason: null },
  }))

/** Reject with a reason and an optional note; the store sees both and can fix and send again. */
export function rejectStore(storeId: string, by: Checker, reason: StoreRejectReason, note: string | null): Promise<void> {
  if ((note?.trim().length ?? 0) > STORE_APPROVAL_NOTE_MAX) {
    return Promise.reject(new StoreReviewError('note_too_long', `Keep the note under ${STORE_APPROVAL_NOTE_MAX} characters.`))
  }
  return decide(storeId, () => ({
    approval: 'rejected',
    approvalNote: storeRejectNote(reason, note),
    tradingStatus: 'closed',
    review: { decidedBy: by.uid, decidedByName: by.name, decidedAt: serverTimestamp(), rejectReason: reason },
  }))
}
