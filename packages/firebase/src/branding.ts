/**
 * Branding kit requests (spec §10.3, "Your brand"). The store asks; Klick&Kolleka
 * follows up with a price before anything is printed.
 */
import { addDoc, onSnapshot, query, serverTimestamp, where, type Unsubscribe } from 'firebase/firestore'
import type { BrandingItem, BrandingRequest } from '@repo/types'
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
