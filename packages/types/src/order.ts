import type { Cents, TimestampLike, Vertical } from './common'
import type { Address } from './location'
import type { OrderPricing } from './pricing'
import type { Role } from './roles'

/**
 * Order lifecycle.
 *
 *   Delivery:   awaiting_payment → pending → preparing → ready → out_for_delivery → delivered
 *   Collection: awaiting_payment → pending → preparing → ready → collected   (v0.15.0, no driver)
 *
 * Other endings: `rejected` (store, from pending) and `cancelled`.
 * Driver assignment is the `driverUid` field, not a status, so super admin can
 * assign a driver while the store is still preparing.
 */
export const ORDER_STATUSES = [
  'awaiting_payment',
  'pending',
  'preparing',
  'ready',
  'out_for_delivery',
  'delivered',
  'collected',
  'rejected',
  'cancelled',
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const TERMINAL_STATUSES: readonly OrderStatus[] = ['delivered', 'collected', 'rejected', 'cancelled']

/** How the customer gets the order (v0.15.0). Orders from before v0.15.0 have no field: delivery. */
export const FULFILMENTS = ['delivery', 'collection'] as const
export type Fulfilment = (typeof FULFILMENTS)[number]

export const FULFILMENT_LABELS: Record<Fulfilment, string> = {
  delivery: 'Delivery',
  collection: 'Collect',
}

/** Delivery or collection, for any order (old orders count as delivery). */
export const orderFulfilment = (order: { fulfilment?: Fulfilment | null }): Fulfilment =>
  order.fulfilment === 'collection' ? 'collection' : 'delivery'

export const isCollectionOrder = (order: { fulfilment?: Fulfilment | null }): boolean =>
  orderFulfilment(order) === 'collection'

/** Plain-language labels. Each app can override wording, but these are the defaults. */
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_payment: 'Waiting for payment',
  pending: 'New order',
  preparing: 'Preparing',
  ready: 'Ready for collection',
  out_for_delivery: 'On the way',
  delivered: 'Delivered',
  collected: 'Collected',
  rejected: 'Declined by store',
  cancelled: 'Cancelled',
}

type TransitionTable = Record<OrderStatus, Partial<Record<OrderStatus, readonly Role[]>>>

/**
 * Who may move a DELIVERY order from one status to the next.
 * These tables are the single source of truth: the apps use them to show buttons,
 * and firestore.rules enforces the same tables (keep them in step).
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, Partial<Record<OrderStatus, readonly Role[]>>> = {
  awaiting_payment: {
    // DEMO: customer "pays" with the demo button. Real payments: a Cloud Function
    // handling the Peach webhook makes this move, and the customer permission goes.
    pending: ['customer', 'super_admin'],
    cancelled: ['customer', 'super_admin'],
  },
  pending: {
    preparing: ['store_admin', 'super_admin'],
    rejected: ['store_admin', 'super_admin'],
    cancelled: ['customer', 'super_admin'],
  },
  preparing: {
    ready: ['store_admin', 'super_admin'],
    cancelled: ['super_admin'],
  },
  ready: {
    out_for_delivery: ['driver', 'super_admin'],
    cancelled: ['super_admin'],
  },
  out_for_delivery: {
    delivered: ['driver', 'super_admin'],
    cancelled: ['super_admin'],
  },
  delivered: {},
  collected: {},
  rejected: {},
  cancelled: {},
}

/**
 * COLLECTION orders (v0.15.0): the same until `ready`; then the store hands the
 * order to the customer and marks it `collected`. No driver ever touches it.
 */
export const COLLECTION_TRANSITIONS: TransitionTable = {
  ...ORDER_TRANSITIONS,
  ready: {
    collected: ['store_admin', 'super_admin'],
    cancelled: ['super_admin'],
  },
  out_for_delivery: {},
}

export const transitionsFor = (fulfilment: Fulfilment = 'delivery'): TransitionTable =>
  fulfilment === 'collection' ? COLLECTION_TRANSITIONS : ORDER_TRANSITIONS

export function canTransition(role: Role, from: OrderStatus, to: OrderStatus, fulfilment: Fulfilment = 'delivery'): boolean {
  return transitionsFor(fulfilment)[from][to]?.includes(role) ?? false
}

/** The statuses a given role can move this order to right now. Use it to decide which buttons to show. */
export function nextStatusesFor(role: Role, from: OrderStatus, fulfilment: Fulfilment = 'delivery'): OrderStatus[] {
  return (Object.entries(transitionsFor(fulfilment)[from]) as [OrderStatus, readonly Role[]][])
    .filter(([, roles]) => roles.includes(role))
    .map(([to]) => to)
}

/** Which timestamp gets stamped when an order enters each status. */
export const STATUS_TIMESTAMP_KEY: Record<OrderStatus, keyof OrderTimestamps> = {
  awaiting_payment: 'createdAt',
  pending: 'paidAt',
  preparing: 'acceptedAt',
  ready: 'readyAt',
  out_for_delivery: 'collectedAt',
  delivered: 'deliveredAt',
  /** Collection orders: when the customer took the order (delivery orders use it for the driver's pickup). */
  collected: 'collectedAt',
  rejected: 'rejectedAt',
  cancelled: 'cancelledAt',
}

/** Super admin can assign or change a driver while the order is in one of these. */
export const DRIVER_ASSIGNABLE_STATUSES: readonly OrderStatus[] = ['pending', 'preparing', 'ready']

/** Delivery orders only: collection orders never get a driver (v0.15.0). */
export const needsDriver = (order: { fulfilment?: Fulfilment | null; status: OrderStatus }): boolean =>
  !isCollectionOrder(order) && DRIVER_ASSIGNABLE_STATUSES.includes(order.status)

/** Tap-to-choose reasons, so store admins don't have to type. */
export const REJECT_REASONS = ['out_of_stock', 'too_busy', 'closing_soon', 'other'] as const
export type RejectReason = (typeof REJECT_REASONS)[number]

export const REJECT_REASON_LABELS: Record<RejectReason, string> = {
  out_of_stock: 'Out of stock',
  too_busy: 'Too busy right now',
  closing_soon: 'Closing soon',
  other: 'Other reason',
}

/** A snapshot of the product at the time of ordering. Later price changes don't affect it. */
export interface OrderItem {
  productId: string
  name: string
  quantity: number
  unitBasePriceCents: Cents
  /** What the customer paid per unit (store price + markup). */
  unitPriceCents: Cents
  lineTotalCents: Cents
}

export interface OrderTimestamps {
  createdAt: TimestampLike
  paidAt: TimestampLike | null
  acceptedAt: TimestampLike | null
  readyAt: TimestampLike | null
  /** Delivery: the driver picked it up. Collection: the customer took it. */
  collectedAt: TimestampLike | null
  deliveredAt: TimestampLike | null
  rejectedAt: TimestampLike | null
  cancelledAt: TimestampLike | null
}

export type PaymentProvider = 'peach' | 'demo'
export type PaymentStatus = 'unpaid' | 'paid' | 'failed' | 'refunded'

/** Reference only. Card details never touch Firestore (spec §9.3). */
export interface OrderPayment {
  provider: PaymentProvider
  status: PaymentStatus
  reference: string | null
  /**
   * Set when a paid order is cancelled or rejected (v0.13.0). DEMO: a record
   * only, no money moves. With Peach, a Cloud Function makes the real refund.
   */
  refundedCents?: Cents | null
  refundedAt?: TimestampLike | null
}

/**
 * orders/{orderId}
 *
 * One order = one store. A multi-store basket becomes several orders sharing a `basketId`.
 * Store, customer and driver details are copied in, so each screen needs one read.
 */
export interface Order {
  id: string
  /** Human-friendly code shown everywhere, e.g. "KK-4821". Not unique forever; `id` is. */
  code: string
  /** Shared by all orders from one checkout. */
  basketId: string

  customerUid: string
  /** First name only: all the store and driver need. */
  customerFirstName: string

  storeId: string
  storeName: string
  storeVertical: Vertical
  /** Where the driver collects. */
  storeAddress: Address

  items: OrderItem[]
  itemCount: number
  pricing: OrderPricing

  /** Delivery or collection (v0.15.0). Missing on older orders = delivery; use `orderFulfilment()`. */
  fulfilment?: Fulfilment
  /** Collection orders only: when the customer comes. `null` for delivery. */
  pickup?: OrderPickup | null

  /** Where the driver delivers. `null` on collection orders: K&K doesn't need the address (POPIA). */
  deliveryAddress: Address | null
  /** "Gate code 1234", "Leave with the neighbour" */
  deliveryInstructions: string | null
  /** Note to the store: "No onions please" */
  customerNote: string | null

  status: OrderStatus
  driverUid: string | null
  driverFirstName: string | null
  /**
   * 4 digits, made by the system when the order is placed. Delivery: the driver
   * shows it at pickup. Collection: the customer shows it at the counter and the
   * store types it before Collected unlocks (app check, v0.15.0).
   */
  collectionCode: string

  payment: OrderPayment
  rejectReason: RejectReason | null
  cancellation: { by: Role; reason: string | null } | null

  timestamps: OrderTimestamps
  updatedAt: TimestampLike
}

/**
 * When a collection order will be collected (v0.15.0).
 * `asap`: as soon as it's ready; `readyBy` is the time promised at checkout.
 * `scheduled`: the customer picked a 15-minute slot; `readyBy` is that slot.
 */
export interface OrderPickup {
  mode: PickupMode
  readyBy: TimestampLike
  /** The prep time promised at checkout, in minutes (the hybrid prep time). */
  promisedPrepMinutes: number
}

export const PICKUP_MODES = ['asap', 'scheduled'] as const
export type PickupMode = (typeof PICKUP_MODES)[number]

/** Does the typed collection code match the order's? Spaces and dashes are ignored. */
export const collectionCodeMatches = (order: Pick<Order, 'collectionCode'>, typed: string): boolean =>
  typed.replace(/[\s-]/g, '') === order.collectionCode

/** "KK-4821" */
export function generateOrderCode(random: () => number = Math.random): string {
  return `KK-${Math.floor(1000 + random() * 9000)}`
}

/** "0472" */
export function generateCollectionCode(random: () => number = Math.random): string {
  return Math.floor(random() * 10000)
    .toString()
    .padStart(4, '0')
}

// ── Cancelling and refunds (spec §10.5 step 4, v0.13.0) ─────────────────────

/** Why super admin cancelled an order. Stored as `cancellation.reason`. */
export const ADMIN_CANCEL_REASONS = [
  'customer_asked',
  'store_cannot_fulfil',
  'no_driver',
  'delivery_problem',
  'duplicate_or_test',
  'other',
] as const
export type AdminCancelReason = (typeof ADMIN_CANCEL_REASONS)[number]

/** Admin-facing labels. */
export const ADMIN_CANCEL_REASON_LABELS: Record<AdminCancelReason, string> = {
  customer_asked: 'Customer asked to cancel',
  store_cannot_fulfil: 'Store can’t make the order',
  no_driver: 'No driver available',
  delivery_problem: 'Delivery problem',
  duplicate_or_test: 'Duplicate or test order',
  other: 'Other',
}

/** Customer-facing sentence on the tracking screen. */
export const ADMIN_CANCEL_REASON_TEXT: Record<AdminCancelReason, string> = {
  customer_asked: 'We cancelled it as you asked.',
  store_cannot_fulfil: 'The store couldn’t make your order.',
  no_driver: 'We couldn’t find a driver in time.',
  delivery_problem: 'There was a problem with the delivery.',
  duplicate_or_test: 'It was a duplicate or test order.',
  other: 'Sorry for the trouble.',
}

export const isAdminCancelReason = (reason: string | null | undefined): reason is AdminCancelReason =>
  (ADMIN_CANCEL_REASONS as readonly string[]).includes(reason ?? '')

/**
 * Does ending this order mean a refund? Only when it was paid. DEMO orders get
 * the refund recorded on the order; Peach orders will be refunded by a Cloud
 * Function (not built), so the app leaves their payment alone.
 */
export function needsDemoRefund(order: Pick<Order, 'payment'>): boolean {
  return order.payment.status === 'paid' && order.payment.provider === 'demo'
}
