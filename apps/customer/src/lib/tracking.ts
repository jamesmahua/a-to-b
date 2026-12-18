/**
 * Order tracking, as a pure function: order in → what the customer should see out.
 *
 * Why keep this out of the screen? The screen only has to draw what this returns,
 * and every status can be tested here without Firebase or a phone.
 */
import {
  ADMIN_CANCEL_REASON_TEXT,
  REJECT_REASON_LABELS,
  formatClock,
  formatRand,
  isAdminCancelReason,
  isCollectionOrder,
  nextStatusesFor,
  type Order,
  type OrderStatus,
  type OrderTimestamps,
} from '@repo/types'

/** done = happened · current = happening now · upcoming = still to come · skipped = won't happen (order ended) */
export type StepState = 'done' | 'current' | 'upcoming' | 'skipped'

export interface TrackingStep {
  key: 'paid' | 'accepted' | 'ready' | 'collected' | 'delivered'
  label: string
  state: StepState
  /** When it happened, if it has. */
  at: Date | null
}

export interface Tracking {
  /** Big line at the top, e.g. "Kasi Kota Corner is preparing your order" */
  headline: string
  /** Smaller line under it, or null. */
  detail: string | null
  steps: TrackingStep[]
  /** True once nothing more will happen (delivered, rejected or cancelled). */
  finished: boolean
  /** True when it ended badly, so the screen can colour it differently. */
  problem: boolean
  /** "R89.50 refunded to you." once a paid order was cancelled or rejected (v0.13.0), else null. */
  refund: string | null
}

/** The refund line for a cancelled or rejected order that had been paid. */
export function refundLine(payment: Pick<Order['payment'], 'status' | 'refundedCents'> | undefined): string | null {
  if (payment?.status !== 'refunded') return null
  return payment.refundedCents ? `${formatRand(payment.refundedCents)} refunded to you.` : 'Your payment was refunded.'
}

/** Why the order was cancelled, in the customer's words. */
function cancelledDetail(cancellation: Order['cancellation']): string {
  if (cancellation?.by === 'customer') return 'You cancelled this order.'
  if (isAdminCancelReason(cancellation?.reason)) {
    return `Klick&Kolleka cancelled this order. ${ADMIN_CANCEL_REASON_TEXT[cancellation.reason]}`
  }
  return 'Klick&Kolleka cancelled this order.'
}

/**
 * The five milestones, in order. Each has two labels: `label` once it has happened,
 * `now` while it's the current step, so the timeline never claims something happened early.
 */
const MILESTONES: { key: TrackingStep['key']; label: string; now: string; stamp: keyof OrderTimestamps }[] = [
  { key: 'paid', label: 'Order placed', now: 'Waiting for payment', stamp: 'paidAt' },
  { key: 'accepted', label: 'Store accepted', now: 'Waiting for the store', stamp: 'acceptedAt' },
  { key: 'ready', label: 'Packed and ready', now: 'Being prepared', stamp: 'readyAt' },
  { key: 'collected', label: 'Collected by the driver', now: 'Waiting for the driver', stamp: 'collectedAt' },
  { key: 'delivered', label: 'Delivered', now: 'On the way to you', stamp: 'deliveredAt' },
]

/** Collection orders (v0.15.0): no driver; the customer collects at the counter. */
const COLLECTION_MILESTONES: typeof MILESTONES = [
  { key: 'paid', label: 'Order placed', now: 'Waiting for payment', stamp: 'paidAt' },
  { key: 'accepted', label: 'Store accepted', now: 'Waiting for the store', stamp: 'acceptedAt' },
  { key: 'ready', label: 'Ready to collect', now: 'Being prepared', stamp: 'readyAt' },
  { key: 'collected', label: 'Collected by you', now: 'Waiting for you at the counter', stamp: 'collectedAt' },
]

/**
 * Short status words for the customer (tags on order cards).
 * The shared ORDER_STATUS_LABELS in @repo/types are worded for the store ("New order").
 */
export const CUSTOMER_STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_payment: 'Not paid',
  pending: 'Waiting for store',
  preparing: 'Preparing',
  ready: 'Waiting for driver',
  out_for_delivery: 'On the way',
  delivered: 'Delivered',
  collected: 'Collected',
  rejected: 'Declined',
  cancelled: 'Cancelled',
}

/** The tag on an order card, worded for delivery or collection. */
export function customerStatusLabel(order: Pick<Order, 'status'> & Pick<Partial<Order>, 'fulfilment'>): string {
  if (isCollectionOrder(order) && order.status === 'ready') return 'Ready to collect'
  return CUSTOMER_STATUS_LABELS[order.status]
}

/** True while the customer may still cancel: same transition table the security rules use. */
export function customerCanCancel(status: OrderStatus): boolean {
  return nextStatusesFor('customer', status).includes('cancelled')
}

/** How many milestones each status has completed. */
const DONE_COUNT: Record<OrderStatus, number> = {
  awaiting_payment: 0,
  pending: 1,
  preparing: 2,
  ready: 3,
  out_for_delivery: 4,
  delivered: 5,
  collected: 4, // collection orders (v0.15.0); their own timeline comes with the customer step
  rejected: 1, // the store said no after payment
  cancelled: 0, // worked out from the timestamps below
}

export function getTracking(
  order: Pick<Order, 'status' | 'storeName' | 'driverFirstName' | 'rejectReason' | 'cancellation' | 'timestamps'> &
    Partial<Pick<Order, 'payment' | 'fulfilment' | 'pickup' | 'collectionCode'>>,
): Tracking {
  const { status, storeName, timestamps } = order
  const ended = status === 'rejected' || status === 'cancelled'
  const collecting = isCollectionOrder(order)
  const milestones = collecting ? COLLECTION_MILESTONES : MILESTONES

  // A cancelled order could have stopped at any point: count the milestones that really happened.
  const doneCount =
    status === 'cancelled' ? milestones.filter((m) => timestamps[m.stamp] != null).length : DONE_COUNT[status]

  const steps: TrackingStep[] = milestones.map((m, i) => {
    let state: StepState
    if (i < doneCount) state = 'done'
    else if (ended) state = 'skipped'
    else if (i === doneCount) state = 'current'
    else state = 'upcoming'
    const stamp = timestamps[m.stamp]
    return { key: m.key, label: state === 'current' ? m.now : m.label, state, at: stamp ? stamp.toDate() : null }
  })

  const driver = order.driverFirstName ?? 'Your driver'
  const copy: Record<OrderStatus, [string, string | null]> = {
    awaiting_payment: ['Waiting for payment', 'Your order is saved. Finish paying to send it to the store.'],
    pending: [`Waiting for ${storeName} to accept`, 'This usually takes a few minutes.'],
    preparing: [`${storeName} is preparing your order`, order.driverFirstName ? `${driver} will collect it.` : null],
    ready: ['Packed and waiting for the driver', order.driverFirstName ? `${driver} is on the way to the store.` : null],
    out_for_delivery: [`${driver} is on the way`, 'Keep your phone nearby.'],
    delivered: ['Delivered. Enjoy! 🎉', null],
    collected: ['Collected. Enjoy! 🎉', null],
    rejected: [
      `${storeName} couldn’t take this order`,
      order.rejectReason ? `Reason: ${REJECT_REASON_LABELS[order.rejectReason]}.` : null,
    ],
    cancelled: ['Order cancelled', cancelledDetail(order.cancellation)],
  }
  if (collecting) {
    const at = order.pickup ? formatClock(order.pickup.readyBy) : null
    const chosen = order.pickup?.mode === 'scheduled'
    copy.pending = [
      `Waiting for ${storeName} to accept`,
      at ? (chosen ? `You’re collecting at ${at}.` : `Once accepted, it should be ready by about ${at}.`) : null,
    ]
    copy.preparing = [`${storeName} is preparing your order`, at ? (chosen ? `Ready for ${at} at ${storeName}.` : `Should be ready by about ${at}.`) : null]
    copy.ready = ['Ready to collect! 🎉', `Show your code ${order.collectionCode ?? ''} at the counter at ${storeName}.`.replace('  ', ' ')]
    copy.collected = ['Collected. Enjoy! 🎉', null]
  }
  const [headline, detail] = copy[status]

  return {
    headline,
    detail,
    steps,
    finished: ended || status === 'delivered' || status === 'collected',
    problem: ended,
    refund: ended ? refundLine(order.payment) : null,
  }
}

/**
 * The "Order placed" headline (v0.15.0): delivery orders are "on their way";
 * collection orders are waiting for the customer at the store; a basket with
 * both says so.
 */
export function placedMessage(
  orders: (Pick<Order, 'storeName'> & Pick<Partial<Order>, 'fulfilment' | 'pickup'>)[],
): { title: string; detail: string } {
  const collecting = orders.filter((o) => isCollectionOrder(o))
  const live = 'This page updates by itself.'
  if (collecting.length === 0) {
    return {
      title: 'Sharp, it’s on its way! 🎉',
      detail: `We’ve sent your order to ${orders.length === 1 ? 'the store' : `${orders.length} stores`}. ${live}`,
    }
  }
  if (collecting.length < orders.length) {
    return {
      title: 'Sharp, your orders are in! 🎉',
      detail: `Some come to you and some you collect: each order below says which. ${live}`,
    }
  }
  if (orders.length === 1) {
    const o = orders[0]!
    const at = o.pickup ? formatClock(o.pickup.readyBy) : null
    const when = !at ? '' : o.pickup?.mode === 'scheduled' ? ` for ${at}` : ` by about ${at}`
    return {
      title: 'Sharp, your order is in! 🎉',
      detail: `${o.storeName} will have it ready${when}. We’ll show “Ready to collect” here when it is. Bring your collection code.`,
    }
  }
  return {
    title: 'Sharp, your orders are in! 🎉',
    detail: `We’ll show “Ready to collect” on each order when it’s ready. Bring your collection codes. ${live}`,
  }
}
