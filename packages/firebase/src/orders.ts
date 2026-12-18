/**
 * Everything that changes an order. Screens call these; they never write
 * order docs directly, so the status rules live in one place.
 */
import {
  Timestamp,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Query,
  type Unsubscribe,
  type UpdateData,
} from 'firebase/firestore'
import {
  STATUS_TIMESTAMP_KEY,
  DRIVER_ASSIGNABLE_STATUSES,
  calculateOrderPricing,
  canTransition,
  customerUnitPriceFor,
  isCollectionOrder,
  orderFulfilment,
  storePrep,
  updatedPrepAverage,
  type Fulfilment,
  type PickupMode,
  driverDispatchState,
  needsDemoRefund,
  type AdminCancelReason,
  generateCollectionCode,
  generateOrderCode,
  type Address,
  type Driver,
  type Order,
  type OrderItem,
  type OrderStatus,
  type PricingConfig,
  type Product,
  type RejectReason,
  type Role,
  type Store,
  type UserProfile,
} from '@repo/types'
import { getDb } from './app'
import { driverRef, orderRef, ordersCol, pricingRef, storeRef } from './refs'

// ── Placing orders ────────────────────────────────────────────────────────────

export interface BasketLine {
  product: Pick<Product, 'id' | 'name' | 'basePriceCents' | 'storeId'>
  quantity: number
}

export interface PlaceOrderInput {
  customer: Pick<UserProfile, 'uid' | 'firstName'>
  store: Pick<Store, 'id' | 'name' | 'vertical' | 'address'>
  lines: BasketLine[]
  /** Delivery (default) or collection (v0.15.0). */
  fulfilment?: Fulfilment
  /** Delivery orders: where to. Collection orders: `null` (K&K doesn't need it). */
  deliveryAddress: Address | null
  /** Collection orders: ASAP or the chosen slot, and the prep time promised. */
  pickup?: { mode: PickupMode; readyBy: Date; promisedPrepMinutes: number } | null
  deliveryInstructions?: string | null
  customerNote?: string | null
  tipCents?: number
  /** Shared by all orders from one checkout. Use `newBasketId()` once per checkout. */
  basketId: string
  /**
   * The pricing version the customer saw their totals with (v0.13.0). If the
   * fees changed since, the order isn't placed (PricingChangedError), so nobody
   * is charged a total they didn't see.
   */
  expectedPricingVersion?: number
}

export class PricingChangedError extends Error {
  constructor() {
    super('The fees changed while you were checking out.')
    this.name = 'PricingChangedError'
  }
}

export async function getPricingConfig(): Promise<PricingConfig> {
  const snap = await getDoc(pricingRef())
  if (!snap.exists()) throw new Error('Pricing is not set up yet (config/pricing). Run the seed script.')
  return snap.data()
}

export function newBasketId(): string {
  return doc(ordersCol()).id
}

/**
 * Creates one order for one store, in `awaiting_payment`.
 * DEMO: priced on the device. Before real payments this moves to a Cloud Function.
 */
export async function placeOrder(input: PlaceOrderInput): Promise<string> {
  if (input.lines.length === 0) throw new Error('The basket is empty.')
  if (input.lines.some((l) => l.product.storeId !== input.store.id)) {
    throw new Error('Every item in one order must come from the same store.')
  }

  const fulfilment: Fulfilment = input.fulfilment ?? 'delivery'
  const collecting = fulfilment === 'collection'
  if (collecting && !input.pickup) throw new Error('Choose when you’ll collect.')
  if (!collecting && !input.deliveryAddress) throw new Error('Add a delivery address.')

  const config = await getPricingConfig()
  if (input.expectedPricingVersion !== undefined && input.expectedPricingVersion !== config.version) {
    throw new PricingChangedError()
  }
  const tipCents = collecting ? 0 : (input.tipCents ?? 0)
  const pricing = calculateOrderPricing(
    input.lines.map((l) => ({ basePriceCents: l.product.basePriceCents, quantity: l.quantity })),
    config,
    tipCents,
    fulfilment,
  )
  const items: OrderItem[] = input.lines.map((l) => {
    const unitPriceCents = customerUnitPriceFor(l.product.basePriceCents, config, fulfilment)
    return {
      productId: l.product.id,
      name: l.product.name,
      quantity: l.quantity,
      unitBasePriceCents: l.product.basePriceCents,
      unitPriceCents,
      lineTotalCents: unitPriceCents * l.quantity,
    }
  })

  const ref = doc(ordersCol())
  const order = {
    code: generateOrderCode(),
    basketId: input.basketId,
    customerUid: input.customer.uid,
    customerFirstName: input.customer.firstName,
    storeId: input.store.id,
    storeName: input.store.name,
    storeVertical: input.store.vertical,
    storeAddress: input.store.address,
    items,
    itemCount: items.reduce((n, i) => n + i.quantity, 0),
    pricing,
    fulfilment,
    pickup:
      collecting && input.pickup
        ? {
            mode: input.pickup.mode,
            readyBy: Timestamp.fromDate(input.pickup.readyBy),
            promisedPrepMinutes: input.pickup.promisedPrepMinutes,
          }
        : null,
    deliveryAddress: collecting ? null : input.deliveryAddress,
    deliveryInstructions: collecting ? null : input.deliveryInstructions?.trim() || null,
    customerNote: input.customerNote?.trim() || null,
    status: 'awaiting_payment' as const,
    driverUid: null,
    driverFirstName: null,
    collectionCode: generateCollectionCode(),
    payment: { provider: 'demo' as const, status: 'unpaid' as const, reference: null },
    rejectReason: null,
    cancellation: null,
    timestamps: {
      createdAt: serverTimestamp(),
      paidAt: null,
      acceptedAt: null,
      readyAt: null,
      collectedAt: null,
      deliveredAt: null,
      rejectedAt: null,
      cancelledAt: null,
    },
    updatedAt: serverTimestamp(),
  }
  await setDoc(ref, order as unknown as Order)
  return ref.id
}

// ── Moving an order along ─────────────────────────────────────────────────────

export class OrderTransitionError extends Error {
  constructor(role: Role, from: OrderStatus, to: OrderStatus) {
    super(`A ${role} can't move an order from "${from}" to "${to}".`)
    this.name = 'OrderTransitionError'
  }
}

/**
 * The one function that changes an order's status. Checks the transition table
 * first (so the app fails fast with a clear message); the rules check it again.
 */
async function moveOrder(
  order: Pick<Order, 'id' | 'status' | 'fulfilment'>,
  to: OrderStatus,
  role: Role,
  extra: UpdateData<Order> = {},
): Promise<void> {
  await updateDoc(orderRef(order.id), statusUpdate(order, to, role, extra))
}

/** The fields a status move writes: new status, its timestamp, `updatedAt`. Throws if the role may not make the move. */
function statusUpdate(
  order: Pick<Order, 'status' | 'fulfilment'>,
  to: OrderStatus,
  role: Role,
  extra: UpdateData<Order> = {},
): UpdateData<Order> {
  if (!canTransition(role, order.status, to, orderFulfilment(order))) throw new OrderTransitionError(role, order.status, to)
  return {
    ...extra,
    status: to,
    [`timestamps.${STATUS_TIMESTAMP_KEY[to]}`]: serverTimestamp(),
    updatedAt: serverTimestamp(),
  } as UpdateData<Order>
}

type O = Pick<Order, 'id' | 'status' | 'fulfilment'>
/** Orders that may be ended after payment: the refund needs the payment and total. */
type Paid = O & Pick<Order, 'payment' | 'pricing'>

/**
 * DEMO refund (v0.13.0): ending a paid demo order records a refund of the full
 * total in the same write (the rules insist). No money moves. Peach orders are
 * left alone for the refund Cloud Function (not built).
 */
function demoRefund(order: Pick<Order, 'payment' | 'pricing'>): UpdateData<Order> {
  if (!needsDemoRefund(order)) return {}
  return {
    payment: {
      provider: order.payment.provider,
      status: 'refunded',
      reference: order.payment.reference,
      refundedCents: order.pricing.totalCents,
      refundedAt: serverTimestamp(),
    },
  } as UpdateData<Order>
}

// Customer
/** DEMO: stands in for Peach Payments until the payment Cloud Function exists. */
export const payOrderDemo = (order: O) =>
  moveOrder(order, 'pending', 'customer', { payment: { provider: 'demo', status: 'paid', reference: `DEMO-${order.id}` } })
export const cancelOrderAsCustomer = (order: Paid, reason: string | null = null) =>
  moveOrder(order, 'cancelled', 'customer', { cancellation: { by: 'customer', reason }, ...demoRefund(order) })

// Store admin
export const acceptOrder = (order: O) => moveOrder(order, 'preparing', 'store_admin')
export const rejectOrder = (order: Paid, reason: RejectReason) =>
  moveOrder(order, 'rejected', 'store_admin', { rejectReason: reason, ...demoRefund(order) })
/**
 * Marks the order ready. Then (v0.15.0) adds this order's accept → ready time to
 * the store's running prep average, which pickup times use. That second write is
 * best effort: if it fails, the order is still ready and only the average misses
 * one order.
 */
export async function markOrderReady(
  order: O & Pick<Order, 'storeId' | 'timestamps'>,
  store?: Pick<Store, 'id'> & Pick<Partial<Store>, 'prep'>,
): Promise<void> {
  await moveOrder(order, 'ready', 'store_admin')
  const acceptedAt = order.timestamps.acceptedAt?.toDate()
  if (!store || store.id !== order.storeId || !acceptedAt) return
  const minutes = (Date.now() - acceptedAt.getTime()) / 60_000
  try {
    await updateDoc(storeRef(store.id), {
      prep: updatedPrepAverage(storePrep(store), minutes),
      updatedAt: serverTimestamp(),
    } as never)
  } catch {
    // The average is a nicety; the order is ready either way.
  }
}

/**
 * Collection orders: the customer has the order (v0.15.0). The screen checks
 * the 4-digit code the store types before calling this.
 */
export const markOrderHandedOver = (order: O) => {
  if (!isCollectionOrder(order)) throw new Error('Only collection orders are handed over at the counter.')
  return moveOrder(order, 'collected', 'store_admin')
}

// Driver
export const markOrderCollected = (order: O) => moveOrder(order, 'out_for_delivery', 'driver')
/**
 * Marks delivered and frees the driver for the next job, in one batch: either
 * both happen or neither does, so a dropped connection can't leave the order
 * delivered while the driver still looks busy.
 */
export async function markOrderDelivered(order: O, driverUid: string): Promise<void> {
  const batch = writeBatch(getDb())
  batch.update(orderRef(order.id), statusUpdate(order, 'delivered', 'driver'))
  batch.update(driverRef(driverUid), { activeOrderId: null, availability: 'available', updatedAt: serverTimestamp() })
  await batch.commit()
}

// Super admin
export type CancelProblem = 'order_missing' | 'order_closed'

export class CancelError extends Error {
  constructor(
    readonly problem: CancelProblem,
    message: string,
  ) {
    super(message)
    this.name = 'CancelError'
  }
}

/**
 * Super admin cancels any open order (spec §10.5 step 4, v0.13.0), with a
 * listed reason. In one transaction: re-reads the order (it may have moved on
 * since the screen loaded), records a demo refund if it was paid, and frees
 * the assigned driver if this was their current job.
 */
export async function cancelOrderAsAdmin(order: Pick<Order, 'id'>, reason: AdminCancelReason): Promise<void> {
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(orderRef(order.id))
    if (!snap.exists()) throw new CancelError('order_missing', 'This order no longer exists.')
    const fresh = snap.data()
    if (!canTransition('super_admin', fresh.status, 'cancelled')) {
      throw new CancelError('order_closed', 'This order has already finished.')
    }
    const driverSnap = fresh.driverUid ? await tx.get(driverRef(fresh.driverUid)) : null

    tx.update(
      orderRef(order.id),
      statusUpdate(fresh, 'cancelled', 'super_admin', {
        cancellation: { by: 'super_admin', reason },
        ...demoRefund(fresh),
      }),
    )
    if (driverSnap?.exists() && driverSnap.data().activeOrderId === order.id) {
      tx.update(driverRef(driverSnap.id), { activeOrderId: null, availability: 'available', updatedAt: serverTimestamp() })
    }
  })
}

/** Why an assignment was refused. The super admin app turns these into plain language. */
export type DispatchProblem = 'order_missing' | 'order_closed' | 'order_collection' | 'driver_missing' | 'driver_not_approved' | 'driver_busy' | 'driver_offline'

export class DispatchError extends Error {
  constructor(
    readonly problem: DispatchProblem,
    message: string,
  ) {
    super(message)
    this.name = 'DispatchError'
  }
}

/**
 * v1 dispatch: super admin picks the driver (spec §9). Updates the order, the new
 * driver and (when reassigning) the previous driver together.
 *
 * Runs as a transaction: it re-reads the order and the driver at the moment of
 * saving, so two admins (or two tabs) can't give one driver two jobs, and a
 * driver can't be put on an order that was cancelled a second ago.
 */
export async function assignDriver(order: Pick<Order, 'id'>, driver: Pick<Driver, 'uid'>): Promise<void> {
  await runTransaction(getDb(), async (tx) => {
    // Firestore transactions need every read before the first write.
    const orderSnap = await tx.get(orderRef(order.id))
    if (!orderSnap.exists()) throw new DispatchError('order_missing', 'This order no longer exists.')
    const current = orderSnap.data()
    if (isCollectionOrder(current)) {
      throw new DispatchError('order_collection', 'This is a collection order: the customer collects it, so it doesn’t need a driver.')
    }
    if (!DRIVER_ASSIGNABLE_STATUSES.includes(current.status)) {
      throw new DispatchError('order_closed', `Drivers can only be assigned while an order is ${DRIVER_ASSIGNABLE_STATUSES.join(', ')}.`)
    }
    if (current.driverUid === driver.uid) return // already theirs

    const driverSnap = await tx.get(driverRef(driver.uid))
    if (!driverSnap.exists()) throw new DispatchError('driver_missing', 'This driver no longer exists.')
    const next = driverSnap.data()

    let activeStatus: OrderStatus | null = null
    if (next.activeOrderId && next.activeOrderId !== current.id) {
      const activeSnap = await tx.get(orderRef(next.activeOrderId))
      activeStatus = activeSnap.exists() ? activeSnap.data().status : null
    }
    const state = driverDispatchState(next, activeStatus)
    if (state !== 'free') throw new DispatchError(`driver_${state}`, `${next.firstName} can't take this job (${state}).`)

    // Only free the previous driver if this order is still the job they're on.
    const previousUid = current.driverUid
    let freePrevious = false
    if (previousUid) {
      const prevSnap = await tx.get(driverRef(previousUid))
      freePrevious = prevSnap.exists() && prevSnap.data().activeOrderId === current.id
    }

    tx.update(orderRef(current.id), {
      driverUid: next.uid,
      driverFirstName: next.firstName,
      updatedAt: serverTimestamp(),
    })
    tx.update(driverRef(next.uid), { activeOrderId: current.id, availability: 'on_delivery', updatedAt: serverTimestamp() })
    if (previousUid && freePrevious) {
      tx.update(driverRef(previousUid), { activeOrderId: null, availability: 'available', updatedAt: serverTimestamp() })
    }
  })
}

// ── Live lists (real-time) ────────────────────────────────────────────────────

type Listener = (orders: Order[]) => void
type ErrorListener = (error: Error) => void

const listen = (q: Query<Order>, onData: Listener, onError?: ErrorListener): Unsubscribe =>
  onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data())),
    (err) => onError?.(err),
  )

/** Store admin's live board. Pass the statuses for the tab, e.g. ['pending']. */
export const watchStoreOrders = (storeId: string, statuses: OrderStatus[], onData: Listener, onError?: ErrorListener) =>
  listen(
    query(
      ordersCol(),
      where('storeId', '==', storeId),
      where('status', 'in', statuses),
      orderBy('timestamps.createdAt', 'desc'),
      limit(50),
    ),
    onData,
    onError,
  )

/**
 * Store admin's order history: every order of the store created in [since, until),
 * newest first, live. Uses the existing (storeId, timestamps.createdAt desc) index.
 * `until` null = up to now. The screen filters out orders the store never saw.
 */
export const watchStoreOrderHistory = (
  storeId: string,
  range: { since: Date; until: Date | null; max: number },
  onData: Listener,
  onError?: ErrorListener,
) =>
  listen(
    query(
      ordersCol(),
      where('storeId', '==', storeId),
      where('timestamps.createdAt', '>=', range.since),
      ...(range.until ? [where('timestamps.createdAt', '<', range.until)] : []),
      orderBy('timestamps.createdAt', 'desc'),
      limit(range.max),
    ),
    onData,
    onError,
  )

/** Customer's orders, newest first. */
export const watchCustomerOrders = (customerUid: string, onData: Listener, onError?: ErrorListener) =>
  listen(
    query(ordersCol(), where('customerUid', '==', customerUid), orderBy('timestamps.createdAt', 'desc'), limit(20)),
    onData,
    onError,
  )

/** Driver's jobs, newest first. */
export const watchDriverOrders = (driverUid: string, onData: Listener, onError?: ErrorListener) =>
  listen(
    query(ordersCol(), where('driverUid', '==', driverUid), orderBy('timestamps.createdAt', 'desc'), limit(20)),
    onData,
    onError,
  )

/** Super admin: everything in the given statuses (e.g. ready orders needing a driver). */
export const watchOrdersByStatus = (statuses: OrderStatus[], onData: Listener, onError?: ErrorListener, max = 100) =>
  listen(
    query(ordersCol(), where('status', 'in', statuses), orderBy('timestamps.createdAt', 'desc'), limit(max)),
    onData,
    onError,
  )

/** One order, live (tracking screen). */
export const watchOrder = (orderId: string, onData: (order: Order | null) => void, onError?: ErrorListener) =>
  onSnapshot(
    orderRef(orderId),
    (snap) => onData(snap.exists() ? snap.data() : null),
    (err) => onError?.(err),
  )
