/**
 * The Stores section (spec §10.5 step 3, v0.13.0) as plain functions, so it
 * can be unit tested (stores.test.ts).
 */
import { STORE_REJECT_REASON_LABELS, WEEKDAYS, type OpeningHours, type Store, type TimestampLike, type Weekday } from '@repo/types'

export type StoreTab = 'waiting' | 'approved' | 'rejected'

export const STORE_TABS: { value: StoreTab; label: string }[] = [
  { value: 'waiting', label: 'Waiting' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

const millis = (ts: TimestampLike | null | undefined) => ts?.toDate?.().getTime() ?? 0

/**
 * Waiting: oldest first (first come, first served). Approved (suspended stores
 * included, tagged) and Rejected: most recent decision first.
 */
export function groupStores(stores: Store[]): Record<StoreTab, Store[]> {
  const byOldest = (a: Store, b: Store) => millis(a.updatedAt) - millis(b.updatedAt)
  const byDecision = (a: Store, b: Store) =>
    millis(b.review?.decidedAt ?? b.updatedAt) - millis(a.review?.decidedAt ?? a.updatedAt) || a.name.localeCompare(b.name)
  return {
    waiting: stores.filter((s) => s.approval === 'pending').sort(byOldest),
    approved: stores.filter((s) => s.approval === 'approved' || s.approval === 'suspended').sort(byDecision),
    rejected: stores.filter((s) => s.approval === 'rejected').sort(byDecision),
  }
}

/** Stores waiting for a decision, for the Stores count in the header. */
export const waitingStores = (stores: Store[]): number => stores.filter((s) => s.approval === 'pending').length

/** A pending store that was rejected before and sent again. */
export const isResent = (store: Pick<Store, 'approval' | 'review'>): boolean =>
  store.approval === 'pending' && !!store.review?.rejectReason

/** The last decision, for cards and the detail screen. Null if K&K never decided (seed stores). */
export function decisionLine(store: Pick<Store, 'approval' | 'review'>, when: (ts: TimestampLike | null | undefined) => string): string | null {
  const r = store.review
  if (!r) return null
  const verb = r.rejectReason ? `Rejected (${STORE_REJECT_REASON_LABELS[r.rejectReason]})` : 'Approved'
  return `${verb} by ${r.decidedByName}, ${when(r.decidedAt)}`
}

/** Plain-language errors for approve / reject. */
export function storeReviewError(error: unknown): string {
  const e = error as { problem?: string; code?: string; message?: string } | null
  switch (e?.problem) {
    case 'not_found':
      return 'This store no longer exists.'
    case 'not_waiting':
      return 'Someone has already decided on this store. The screen now shows their decision.'
    case 'note_too_long':
      return e.message ?? 'The note is too long.'
  }
  if (e?.code === 'unavailable' || e?.code === 'failed-precondition') {
    return 'No connection right now. This needs to be online, so check your data or Wi-Fi and try again.'
  }
  if (e?.code === 'permission-denied') return 'Only super admins can do this. Try logging out and in again.'
  return 'That didn’t save. Please try again.'
}

const DAY_LABELS: Record<Weekday, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' }

/** "Mon–Fri 08:00–17:00 · Sat 09:00–13:00 · Sun closed": days with the same hours run together. */
export function hoursLine(hours: OpeningHours): string {
  const text = (d: Weekday) => (hours[d] ? `${hours[d]!.open}–${hours[d]!.close}` : 'closed')
  const parts: string[] = []
  let start = 0
  for (let i = 1; i <= WEEKDAYS.length; i++) {
    if (i < WEEKDAYS.length && text(WEEKDAYS[i]!) === text(WEEKDAYS[start]!)) continue
    const first = DAY_LABELS[WEEKDAYS[start]!]
    const last = DAY_LABELS[WEEKDAYS[i - 1]!]
    parts.push(`${start === i - 1 ? first : `${first}–${last}`} ${text(WEEKDAYS[start]!)}`)
    start = i
  }
  return parts.join(' · ')
}
