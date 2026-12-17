/**
 * Branding kit requests (spec §10.3, "Your brand"). The store asks; Klick&Kolleka
 * follows up with a price before anything is printed.
 */
import { addDoc, doc, limit, onSnapshot, query, serverTimestamp, updateDoc, where, type Unsubscribe } from 'firebase/firestore'
import { BRANDING_ADMIN_NOTE_MAX, type BrandingItem, type BrandingRequest, type BrandingRequestStatus } from '@repo/types'
import type { Checker } from './drivers'
import { brandingRequestsCol } from './refs'

export interface BrandingRequestInput {
  storeId: string
  storeName: string
  requestedByUid: string
  item: BrandingItem
  quantity: number
  note: string | null
}

/** Saves a request with status "requested". Returns the new request's id. */
export async function requestBranding(input: BrandingRequestInput): Promise<string> {
  const note = input.note?.trim() || null
  const ref = await addDoc(brandingRequestsCol(), {
    ...input,
    note,
    status: 'requested',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  } as unknown as BrandingRequest)
  return ref.id
}

/**
 * The store's own requests, live, newest first. Sorted on the device, so no
 * extra Firestore index is needed (a store has a handful of requests).
 */
export const watchStoreBrandingRequests = (
  storeId: string,
  onData: (requests: BrandingRequest[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe =>
  onSnapshot(
    query(brandingRequestsCol(), where('storeId', '==', storeId)),
    (snap) => {
      const list = snap.docs.map((d) => d.data())
      const ms = (r: BrandingRequest) => r.createdAt?.toDate().getTime() ?? Number.MAX_SAFE_INTEGER
      onData(list.sort((a, b) => ms(b) - ms(a)))
    },
    (err) => onError?.(err),
  )

// ── Super admin follow-up (spec §10.5 step 6, v0.13.0) ───────────────────────

/** Every store's requests, live, newest first (sorted on the device; no extra index). */
export const watchAllBrandingRequests = (
  onData: (requests: BrandingRequest[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe =>
  onSnapshot(
    query(brandingRequestsCol(), limit(300)),
    (snap) => {
      const list = snap.docs.map((d) => d.data())
      const ms = (r: BrandingRequest) => r.createdAt?.toDate().getTime() ?? Number.MAX_SAFE_INTEGER
      onData(list.sort((a, b) => ms(b) - ms(a)))
    },
    (err) => onError?.(err),
  )

/** Moves a request on and/or sets K&K's note to the store. */
export function updateBrandingRequest(
  id: string,
  change: { status: BrandingRequestStatus; adminNote: string | null },
  by: Checker,
): Promise<void> {
  const adminNote = change.adminNote?.trim() || null
  if (adminNote && adminNote.length > BRANDING_ADMIN_NOTE_MAX) {
    return Promise.reject(new Error(`Keep the note under ${BRANDING_ADMIN_NOTE_MAX} characters.`))
  }
  return updateDoc(doc(brandingRequestsCol(), id), {
    status: change.status,
    adminNote,
    updatedByName: by.name,
    updatedAt: serverTimestamp(),
  } as never)
}
