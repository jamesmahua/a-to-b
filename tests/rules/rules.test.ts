/**
 * Security rules tests. Needs the Firestore emulator (Java 21+).
 *   npm run test:rules
 * (starts the emulator, runs these, stops it)
 */
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  addDoc,
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  orderBy,
  limit,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  Timestamp,
  type Firestore,
} from 'firebase/firestore'
import { DEFAULT_PRICING, calculateOrderPricing } from '@repo/types'

let env: RulesTestEnvironment

const now = Timestamp.now()
const pricing = calculateOrderPricing([{ basePriceCents: 2000, quantity: 2 }], DEFAULT_PRICING)

const baseUser = (uid: string, role: string, extra: Record<string, unknown> = {}) => ({
  uid,
  role,
  displayName: `${uid} Test`,
  firstName: uid,
  email: `${uid}@test.kk`,
  phone: null,
  suburbId: 'benoni-central',
  storeId: null,
  consent: { termsVersion: '2026-11', acceptedAt: now, marketingOptIn: false },
  createdAt: now,
  updatedAt: now,
  ...extra,
})

const weekHours = {
  mon: { open: '08:00', close: '18:00' },
  tue: { open: '08:00', close: '18:00' },
  wed: { open: '08:00', close: '18:00' },
  thu: { open: '08:00', close: '18:00' },
  fri: { open: '08:00', close: '18:00' },
  sat: { open: '08:00', close: '18:00' },
  sun: null,
}

const baseStore = (extra: Record<string, unknown> = {}) => ({
  id: 'store1',
  name: 'Spaza One',
  nameLower: 'spaza one',
  vertical: 'essentials',
  description: '',
  ownerUid: 'storeAdmin',
  phone: '0110000000',
  address: { line1: '1 Main Rd', line2: null, suburbId: 'benoni-central', suburbName: 'Benoni Central' },
  deliverySuburbIds: ['benoni-central'],
  approval: 'approved',
  tradingStatus: 'open',
  hours: {},
  categories: [],
  imageUrl: null,
  vendorTerms: null,
  createdAt: now,
  updatedAt: now,
  ...extra,
})

const emptyStamps = {
  createdAt: now,
  paidAt: null,
  acceptedAt: null,
  readyAt: null,
  collectedAt: null,
  deliveredAt: null,
  rejectedAt: null,
  cancelledAt: null,
}

const baseOrder = (extra: Record<string, unknown> = {}) => ({
  id: 'order1',
  code: 'KK-4821',
  basketId: 'basket1',
  customerUid: 'customer',
  customerFirstName: 'customer',
  storeId: 'store1',
  storeName: 'Spaza One',
  storeVertical: 'essentials',
  storeAddress: baseStore().address,
  items: [
    { productId: 'p1', name: 'Bread', quantity: 2, unitBasePriceCents: 2000, unitPriceCents: 2240, lineTotalCents: 4480 },
  ],
  itemCount: 2,
  pricing,
  deliveryAddress: baseStore().address,
  deliveryInstructions: null,
  customerNote: null,
  status: 'awaiting_payment',
  driverUid: null,
  driverFirstName: null,
  collectionCode: '0472',
  payment: { provider: 'demo', status: 'unpaid', reference: null },
  rejectReason: null,
  cancellation: null,
  timestamps: emptyStamps,
  updatedAt: now,
  ...extra,
})

const as = (uid: string): Firestore => env.authenticatedContext(uid).firestore() as unknown as Firestore
const anon = (): Firestore => env.unauthenticatedContext().firestore() as unknown as Firestore

async function seed(fn: (db: Firestore) => Promise<void>) {
  await env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore() as unknown as Firestore))
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-kk',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})

afterAll(async () => {
  await env?.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(async (db) => {
    await setDoc(doc(db, 'config/pricing'), { ...DEFAULT_PRICING, updatedAt: now })
    await setDoc(doc(db, 'users/customer'), baseUser('customer', 'customer'))
    await setDoc(doc(db, 'users/other'), baseUser('other', 'customer'))
    await setDoc(doc(db, 'users/storeAdmin'), baseUser('storeAdmin', 'store_admin', { storeId: 'store1' }))
    await setDoc(doc(db, 'users/otherStoreAdmin'), baseUser('otherStoreAdmin', 'store_admin', { storeId: 'store2' }))
    await setDoc(doc(db, 'users/driver'), baseUser('driver', 'driver'))
    await setDoc(doc(db, 'users/otherDriver'), baseUser('otherDriver', 'driver'))
    await setDoc(doc(db, 'users/admin'), baseUser('admin', 'super_admin'))
    await setDoc(doc(db, 'stores/store1'), baseStore())
    await setDoc(doc(db, 'stores/store2'), baseStore({ id: 'store2', ownerUid: 'otherStoreAdmin' }))
    await setDoc(doc(db, 'users/pendingOwner'), baseUser('pendingOwner', 'store_admin', { storeId: 'pendingStore' }))
    await setDoc(doc(db, 'users/newOwner'), baseUser('newOwner', 'store_admin'))
    await setDoc(
      doc(db, 'stores/pendingStore'),
      baseStore({
        id: 'pendingStore',
        ownerUid: 'pendingOwner',
        approval: 'pending',
        tradingStatus: 'closed',
        hours: weekHours,
        vendorTerms: { version: '2026-12-17', acceptedAt: now, acceptedByUid: 'pendingOwner' },
      }),
    )
  })
})

// ── Users ────────────────────────────────────────────────────────────────────

describe('users', () => {
  it('lets someone sign up as a customer, driver or store admin', async () => {
    await assertSucceeds(setDoc(doc(as('new1'), 'users/new1'), baseUser('new1', 'customer')))
    await assertSucceeds(setDoc(doc(as('new2'), 'users/new2'), baseUser('new2', 'driver')))
    await assertSucceeds(setDoc(doc(as('new3'), 'users/new3'), baseUser('new3', 'store_admin')))
  })

  it('blocks signing up as super admin', async () => {
    await assertFails(setDoc(doc(as('sneaky'), 'users/sneaky'), baseUser('sneaky', 'super_admin')))
  })

  it('blocks creating someone else’s profile', async () => {
    await assertFails(setDoc(doc(as('new1'), 'users/new2'), baseUser('new2', 'customer')))
  })

  it('blocks changing your own role', async () => {
    await assertFails(updateDoc(doc(as('customer'), 'users/customer'), { role: 'super_admin' }))
    await assertFails(updateDoc(doc(as('driver'), 'users/driver'), { role: 'store_admin' }))
  })

  it('lets you edit your own name', async () => {
    await assertSucceeds(updateDoc(doc(as('customer'), 'users/customer'), { displayName: 'Thabo M' }))
  })

  it('keeps profiles private', async () => {
    await assertSucceeds(getDoc(doc(as('customer'), 'users/customer')))
    await assertFails(getDoc(doc(as('other'), 'users/customer')))
    await assertFails(getDoc(doc(as('storeAdmin'), 'users/customer')))
    await assertSucceeds(getDoc(doc(as('admin'), 'users/customer')))
  })

  it('blocks linking to a store you don’t own', async () => {
    await assertFails(updateDoc(doc(as('storeAdmin'), 'users/storeAdmin'), { storeId: 'store2' }))
  })

  it('lets super admin change roles', async () => {
    await assertSucceeds(updateDoc(doc(as('admin'), 'users/other'), { role: 'driver' }))
  })
})

// ── Stores and products ─────────────────────────────────────────────────────

describe('stores', () => {
  it('shows approved stores to anyone, even logged out', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'stores/store1')))
  })

  it('hides pending stores from the public', async () => {
    await assertFails(getDoc(doc(anon(), 'stores/pendingStore')))
    await assertFails(getDoc(doc(as('customer'), 'stores/pendingStore')))
  })

  it('lets customers list approved stores in their suburb', async () => {
    const q = query(
      collection(as('customer'), 'stores'),
      where('approval', '==', 'approved'),
      where('deliverySuburbIds', 'array-contains', 'benoni-central'),
    )
    await assertSucceeds(getDocs(q))
  })

  it('lets the owner pause their store but not approve it', async () => {
    const db = as('storeAdmin')
    await assertSucceeds(updateDoc(doc(db, 'stores/store1'), { tradingStatus: 'paused' }))
    await assertSucceeds(updateDoc(doc(db, 'stores/store1'), { tradingStatus: 'open', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(db, 'stores/store1'), { approval: 'suspended' }))
    await assertFails(updateDoc(doc(db, 'stores/store1'), { ownerUid: 'other' }))
  })

  it('once approved, the owner can’t change their registration details', async () => {
    const db = as('storeAdmin')
    await assertFails(updateDoc(doc(db, 'stores/store1'), { name: 'New name', nameLower: 'new name' }))
    await assertFails(updateDoc(doc(db, 'stores/store1'), { deliverySuburbIds: ['benoni-central', 'boksburg'] }))
  })

  it('blocks other store admins from touching it', async () => {
    await assertFails(updateDoc(doc(as('otherStoreAdmin'), 'stores/store1'), { tradingStatus: 'closed' }))
  })

  it('blocks customers from creating stores', async () => {
    await assertFails(setDoc(doc(as('customer'), 'stores/x'), baseStore({ id: 'x', ownerUid: 'customer', approval: 'pending' })))
  })
})

describe('products', () => {
  // v0.14.0: every write is checked and says who made it (changedBy).
  const by = (uid: string, role = 'store_admin') => ({ uid, name: 'Thandi', role })
  const product = (extra: Record<string, unknown> = {}, who = by('storeAdmin')) => ({
    storeId: 'store1',
    vertical: 'essentials',
    categoryId: 'bread',
    name: 'Albany Brown Bread',
    nameLower: 'albany brown bread',
    keywords: ['albany', 'brown', 'bread'],
    description: '',
    basePriceCents: 2000,
    inStock: true,
    active: true,
    imageUrl: null,
    sort: 1,
    tags: null,
    changedBy: who,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...extra,
  })
  const ref = (who: string, id = 'p1') => doc(as(who), `stores/store1/products/${id}`)
  const edit = (who: string, change: Record<string, unknown>, role = 'store_admin') =>
    updateDoc(ref(who), { ...change, changedBy: by(who, role), updatedAt: serverTimestamp() })
  const seeded = () =>
    seed(async (db) => {
      await setDoc(doc(db, 'stores/store1/products/p1'), { ...product(), createdAt: now, updatedAt: now })
    })

  it('lets the store admin add a product', async () => {
    await assertSucceeds(setDoc(ref('storeAdmin'), product()))
  })

  it('lets the store admin change a price, stock, details and hide a product', async () => {
    await seeded()
    await assertSucceeds(edit('storeAdmin', { basePriceCents: 2450 }))
    await assertSucceeds(edit('storeAdmin', { inStock: false }))
    await assertSucceeds(edit('storeAdmin', { name: 'Albany Brown', nameLower: 'albany brown', tags: 'loaf' }))
    await assertSucceeds(edit('storeAdmin', { active: false }))
    await assertFails(edit('storeAdmin', { basePriceCents: 0 }))
    await assertFails(edit('storeAdmin', { basePriceCents: 1000001 }))
    await assertFails(edit('otherStoreAdmin', { basePriceCents: 1 }))
    await assertFails(edit('otherStoreAdmin', { inStock: false }))
  })

  it('every change must say who made it, with server time', async () => {
    await seeded()
    await assertFails(updateDoc(ref('storeAdmin'), { inStock: false })) // old-style write, no changedBy
    await assertFails(updateDoc(ref('storeAdmin'), { inStock: false, changedBy: by('someoneElse'), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref('storeAdmin'), { inStock: false, changedBy: by('storeAdmin', 'super_admin'), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref('storeAdmin'), { inStock: false, changedBy: by('storeAdmin'), updatedAt: now }))
  })

  it('super admin edits any store’s products, recorded as K&K', async () => {
    await seeded()
    await assertSucceeds(edit('admin', { basePriceCents: 1900 }, 'super_admin'))
    await assertFails(edit('admin', { basePriceCents: 1900 }, 'store_admin'))
    await assertSucceeds(setDoc(ref('admin', 'p9'), product({}, by('admin', 'super_admin'))))
  })

  it('checks every field', async () => {
    const bad = (extra: Record<string, unknown>) => assertFails(setDoc(ref('storeAdmin', 'p2'), product(extra)))
    await bad({ basePriceCents: 0 })
    await bad({ basePriceCents: -100 })
    await bad({ name: '' })
    await bad({ name: 'x'.repeat(81), nameLower: 'x'.repeat(81) })
    await bad({ nameLower: 'something else' })
    await bad({ description: 'x'.repeat(201) })
    await bad({ tags: 'x'.repeat(121) })
    await bad({ vertical: 'food' }) // the store is essentials
    await bad({ storeId: 'store2' })
    await bad({ imageUrl: 'https://example.com/x.jpg' })
    await bad({ createdAt: now })
    await bad({ id: 'p2' })
    await bad({ extra: true })
  })

  it('blocks a store admin adding products to another store', async () => {
    await assertFails(setDoc(doc(as('otherStoreAdmin'), 'stores/store1/products/p1'), product({}, by('otherStoreAdmin'))))
  })

  it('never deletes products, not even super admin', async () => {
    await seeded()
    await assertFails(deleteDoc(ref('storeAdmin')))
    await assertFails(deleteDoc(ref('admin')))
  })

  it('shows active products to anyone, hides inactive ones', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'stores/store1/products/p1'), { ...product(), createdAt: now, updatedAt: now })
      await setDoc(doc(db, 'stores/store1/products/hidden'), { ...product({ active: false }), createdAt: now, updatedAt: now })
    })
    await assertSucceeds(getDoc(doc(anon(), 'stores/store1/products/p1')))
    await assertFails(getDoc(doc(anon(), 'stores/store1/products/hidden')))
    await assertSucceeds(getDoc(doc(as('storeAdmin'), 'stores/store1/products/hidden')))
  })

  it('an approved store’s owner can edit its categories, nothing else alongside', async () => {
    const cats = [
      { id: 'bread', name: 'Bread', sort: 1 },
      { id: 'hot-meals', name: 'Hot meals', sort: 2 },
    ]
    await assertSucceeds(updateDoc(doc(as('storeAdmin'), 'stores/store1'), { categories: cats, updatedAt: serverTimestamp() }))
    await assertFails(
      updateDoc(doc(as('storeAdmin'), 'stores/store1'), { categories: cats, name: 'New name', updatedAt: serverTimestamp() }),
    )
    await assertFails(updateDoc(doc(as('otherStoreAdmin'), 'stores/store1'), { categories: cats, updatedAt: serverTimestamp() }))
  })
})

describe('placing an order', () => {
  const create = (db: Firestore, extra: Record<string, unknown> = {}) =>
    setDoc(doc(db, 'orders/order1'), {
      ...baseOrder(extra),
      timestamps: { ...emptyStamps, createdAt: serverTimestamp() },
      updatedAt: serverTimestamp(),
    })

  it('lets a customer order from an open, approved store', async () => {
    await assertSucceeds(create(as('customer')))
  })

  it('blocks ordering for someone else', async () => {
    await assertFails(create(as('other')))
  })

  it('blocks drivers and store admins from placing orders', async () => {
    await assertFails(create(as('driver'), { customerUid: 'driver' }))
    await assertFails(create(as('storeAdmin'), { customerUid: 'storeAdmin' }))
  })

  it('blocks ordering from a closed or unapproved store', async () => {
    await seed(async (db) => updateDoc(doc(db, 'stores/store1'), { tradingStatus: 'closed' }))
    await assertFails(create(as('customer')))
    await assertFails(create(as('customer'), { storeId: 'pendingStore' }))
  })

  it('blocks skipping payment', async () => {
    await assertFails(create(as('customer'), { status: 'pending' }))
    await assertFails(create(as('customer'), { payment: { provider: 'demo', status: 'paid', reference: null } }))
  })

  it('blocks fiddled totals and fees', async () => {
    await assertFails(create(as('customer'), { pricing: { ...pricing, totalCents: 100 } }))
    await assertFails(create(as('customer'), { pricing: { ...pricing, serviceFeeCents: 0, totalCents: pricing.totalCents - 1500 } }))
  })

  it('blocks picking your own driver', async () => {
    await assertFails(create(as('customer'), { driverUid: 'driver' }))
  })
})

describe('order lifecycle', () => {
  const put = (extra: Record<string, unknown>) =>
    seed(async (db) => setDoc(doc(db, 'orders/order1'), baseOrder(extra)))

  const move = (db: Firestore, status: string, stampKey: string, extra: Record<string, unknown> = {}) =>
    updateDoc(doc(db, 'orders/order1'), {
      status,
      [`timestamps.${stampKey}`]: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...extra,
    })

  it('customer: demo payment moves it to pending', async () => {
    await put({})
    await assertSucceeds(
      move(as('customer'), 'pending', 'paidAt', { payment: { provider: 'demo', status: 'paid', reference: null } }),
    )
  })

  it('customer: can’t mark someone else’s order paid', async () => {
    await put({})
    await assertFails(
      move(as('other'), 'pending', 'paidAt', { payment: { provider: 'demo', status: 'paid', reference: null } }),
    )
  })

  it('customer: can cancel while pending, not once preparing', async () => {
    await put({ status: 'pending' })
    await assertSucceeds(move(as('customer'), 'cancelled', 'cancelledAt', { cancellation: { by: 'customer', reason: null } }))
    await put({ status: 'preparing' })
    await assertFails(move(as('customer'), 'cancelled', 'cancelledAt', { cancellation: { by: 'customer', reason: null } }))
  })

  it('store admin: accept, then mark ready', async () => {
    await put({ status: 'pending' })
    await assertSucceeds(move(as('storeAdmin'), 'preparing', 'acceptedAt'))
    await assertSucceeds(move(as('storeAdmin'), 'ready', 'readyAt'))
  })

  it('store admin: reject with a listed reason only', async () => {
    await put({ status: 'pending' })
    await assertFails(move(as('storeAdmin'), 'rejected', 'rejectedAt', { rejectReason: 'dont_feel_like_it' }))
    await assertSucceeds(move(as('storeAdmin'), 'rejected', 'rejectedAt', { rejectReason: 'out_of_stock' }))
  })

  it('store admin: can’t skip steps', async () => {
    await put({ status: 'pending' })
    await assertFails(move(as('storeAdmin'), 'ready', 'readyAt'))
    await put({ status: 'ready' })
    await assertFails(move(as('storeAdmin'), 'out_for_delivery', 'collectedAt'))
  })

  it('store admin: can’t touch another store’s orders', async () => {
    await put({ status: 'pending' })
    await assertFails(move(as('otherStoreAdmin'), 'preparing', 'acceptedAt'))
    await assertFails(getDoc(doc(as('otherStoreAdmin'), 'orders/order1')))
  })

  it('store admin: can’t change the money while updating status', async () => {
    await put({ status: 'pending' })
    await assertFails(move(as('storeAdmin'), 'preparing', 'acceptedAt', { 'pricing.storePayoutCents': 999999 }))
  })

  it('store admin: must use a server timestamp', async () => {
    await put({ status: 'pending' })
    await assertFails(
      updateDoc(doc(as('storeAdmin'), 'orders/order1'), {
        status: 'preparing',
        'timestamps.acceptedAt': Timestamp.fromDate(new Date('2020-01-01')),
      }),
    )
  })

  it('driver: only the assigned driver can collect and deliver', async () => {
    await put({ status: 'ready', driverUid: 'driver' })
    await assertFails(move(as('otherDriver'), 'out_for_delivery', 'collectedAt'))
    await assertSucceeds(move(as('driver'), 'out_for_delivery', 'collectedAt'))
    await assertSucceeds(move(as('driver'), 'delivered', 'deliveredAt'))
  })

  it('driver: can’t collect before it’s ready', async () => {
    await put({ status: 'preparing', driverUid: 'driver' })
    await assertFails(move(as('driver'), 'out_for_delivery', 'collectedAt'))
  })

  it('driver: can’t assign themselves', async () => {
    await put({ status: 'ready' })
    await assertFails(updateDoc(doc(as('driver'), 'orders/order1'), { driverUid: 'driver' }))
  })

  it('super admin: assigns drivers and cancels', async () => {
    await put({ status: 'preparing' })
    await assertSucceeds(updateDoc(doc(as('admin'), 'orders/order1'), { driverUid: 'driver', driverFirstName: 'driver' }))
    await assertSucceeds(move(as('admin'), 'cancelled', 'cancelledAt', { cancellation: { by: 'super_admin', reason: 'test' } }))
  })

  // ── Demo refunds (v0.13.0) ──
  const paid = { provider: 'demo', status: 'paid', reference: 'DEMO-order1' }
  const refunded = (extra: Record<string, unknown> = {}) => ({
    payment: { ...paid, status: 'refunded', refundedCents: pricing.totalCents, refundedAt: serverTimestamp(), ...extra },
  })

  it('customer: cancelling a paid order must record the full refund', async () => {
    await put({ status: 'pending', payment: paid })
    const cancel = { cancellation: { by: 'customer', reason: null } }
    await assertFails(move(as('customer'), 'cancelled', 'cancelledAt', cancel))
    await assertFails(move(as('customer'), 'cancelled', 'cancelledAt', { ...cancel, ...refunded({ refundedCents: 1 }) }))
    await assertFails(move(as('customer'), 'cancelled', 'cancelledAt', { ...cancel, ...refunded({ refundedAt: now }) }))
    await assertFails(move(as('customer'), 'cancelled', 'cancelledAt', { ...cancel, ...refunded({ reference: 'MINE' }) }))
    await assertSucceeds(move(as('customer'), 'cancelled', 'cancelledAt', { ...cancel, ...refunded() }))
  })

  it('customer: an unpaid order can’t be marked refunded', async () => {
    await put({ status: 'awaiting_payment' })
    await assertFails(
      move(as('customer'), 'cancelled', 'cancelledAt', { cancellation: { by: 'customer', reason: null }, ...refunded() }),
    )
  })

  it('store admin: rejecting a paid order must record the full refund', async () => {
    await put({ status: 'pending', payment: paid })
    await assertFails(move(as('storeAdmin'), 'rejected', 'rejectedAt', { rejectReason: 'too_busy' }))
    await assertSucceeds(move(as('storeAdmin'), 'rejected', 'rejectedAt', { rejectReason: 'too_busy', ...refunded() }))
  })

  it('store admin: can’t refund while accepting', async () => {
    await put({ status: 'pending', payment: paid })
    await assertFails(move(as('storeAdmin'), 'preparing', 'acceptedAt', refunded()))
  })

  it('nobody deletes orders, not even super admin', async () => {
    await put({ status: 'delivered' })
    await assertFails(deleteDoc(doc(as('admin'), 'orders/order1')))
    await assertFails(deleteDoc(doc(as('customer'), 'orders/order1')))
  })

  it('order visibility: customer, store, assigned driver and admin only', async () => {
    await put({ status: 'ready', driverUid: 'driver' })
    await assertSucceeds(getDoc(doc(as('customer'), 'orders/order1')))
    await assertSucceeds(getDoc(doc(as('storeAdmin'), 'orders/order1')))
    await assertSucceeds(getDoc(doc(as('driver'), 'orders/order1')))
    await assertSucceeds(getDoc(doc(as('admin'), 'orders/order1')))
    await assertFails(getDoc(doc(as('other'), 'orders/order1')))
    await assertFails(getDoc(doc(as('otherDriver'), 'orders/order1')))
    await assertFails(getDoc(doc(anon(), 'orders/order1')))
  })

  it('store admin can list their live orders board', async () => {
    await put({ status: 'pending' })
    const q = query(collection(as('storeAdmin'), 'orders'), where('storeId', '==', 'store1'), where('status', '==', 'pending'))
    await assertSucceeds(getDocs(q))
    const all = query(collection(as('storeAdmin'), 'orders'))
    await assertFails(getDocs(all))
  })

  it('store admin can list their order history by date, not another store’s', async () => {
    await put({ status: 'delivered' })
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const history = (who: string, storeId: string) =>
      query(
        collection(as(who), 'orders'),
        where('storeId', '==', storeId),
        where('timestamps.createdAt', '>=', since),
        orderBy('timestamps.createdAt', 'desc'),
        limit(100),
      )
    await assertSucceeds(getDocs(history('storeAdmin', 'store1')))
    await assertFails(getDocs(history('otherStoreAdmin', 'store1')))
    await assertFails(getDocs(history('customer', 'store1')))
  })
})

// ── Drivers ──────────────────────────────────────────────────────────────────

describe('drivers', () => {
  const driverDoc = (extra: Record<string, unknown> = {}) => ({
    uid: 'driver',
    displayName: 'Driver Test',
    firstName: 'Driver',
    phone: '0820000000',
    verificationPath: 'sa_id',
    permitType: null,
    verification: { status: 'not_started', provider: null, reference: null, checkedAt: null },
    approval: 'applied',
    approvalNote: null,
    availability: 'offline',
    vehicle: { type: 'motorbike', registration: null },
    operatingSuburbIds: ['benoni-central'],
    activeOrderId: null,
    createdAt: now,
    updatedAt: now,
    ...extra,
  })

  it('lets a driver apply, but not pre-approved', async () => {
    await assertSucceeds(setDoc(doc(as('driver'), 'drivers/driver'), driverDoc()))
    await assertFails(setDoc(doc(as('otherDriver'), 'drivers/otherDriver'), driverDoc({ uid: 'otherDriver', approval: 'approved' })))
  })

  // The application form (spec §10.2 step 2): submitDriverApplication / updateDriverApplication.
  const application = {
    email: 'driver@example.com',
    dateOfBirth: '1998-04-23',
    documentType: 'zep',
    documentExpiry: '2027-05-28',
    licenceCode: 'A1',
    licenceExpiry: '2029-01-31',
    consentVersion: '2026-12-11',
    consentedAt: serverTimestamp(),
    submittedAt: serverTimestamp(),
  }

  it('lets a driver send the application form, and change it before a decision', async () => {
    await assertSucceeds(setDoc(doc(as('driver'), 'drivers/driver'), driverDoc({ application })))
    await assertSucceeds(
      updateDoc(doc(as('driver'), 'drivers/driver'), {
        'application.licenceCode': 'A',
        operatingSuburbIds: ['northmead'],
        updatedAt: serverTimestamp(),
      }),
    )
  })

  it('locks the application once K&K has decided', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc({ application, approval: 'rejected' })))
    await assertFails(updateDoc(doc(as('driver'), 'drivers/driver'), { 'application.licenceCode': 'A' }))
  })

  it('only super admin lists waiting applications', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc({ application })))
    const waiting = (db: Firestore) => query(collection(db, 'drivers'), where('approval', 'in', ['applied', 'in_review']))
    await assertSucceeds(getDocs(waiting(as('admin'))))
    await assertFails(getDocs(waiting(as('driver'))))
  })

  // Super admin's manual document check (spec §10.5 step 2): drivers can't fake it.
  const checks = {
    method: 'video_call',
    startedBy: 'admin',
    startedByName: 'Admin',
    startedAt: now,
    items: { identity: { by: 'admin', byName: 'Admin', at: now, expiry: null }, rightToWork: null, licence: null, licenceDisc: null },
    decidedBy: null,
    decidedByName: null,
    decidedAt: null,
    rejectReason: null,
  }

  it('blocks a driver applying with a check record or decision note already filled in', async () => {
    await assertFails(setDoc(doc(as('driver'), 'drivers/driver'), driverDoc({ application, checks })))
    await assertFails(setDoc(doc(as('driver'), 'drivers/driver'), driverDoc({ application, approvalNote: 'Approved by me' })))
  })

  it('blocks a driver ticking their own check or writing their own decision note', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc({ application, approval: 'in_review', checks })))
    const db = as('driver')
    await assertFails(updateDoc(doc(db, 'drivers/driver'), { 'checks.items.rightToWork': { by: 'driver', byName: 'Me', at: serverTimestamp(), expiry: null } }))
    await assertFails(updateDoc(doc(db, 'drivers/driver'), { checks: null }))
    await assertFails(updateDoc(doc(db, 'drivers/driver'), { approvalNote: 'All good' }))
    // …but can still correct the application while it's being checked.
    await assertSucceeds(updateDoc(doc(db, 'drivers/driver'), { 'application.licenceExpiry': '2030-01-31', updatedAt: serverTimestamp() }))
  })

  it('super admin starts a check, ticks items, then approves or rejects', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc({ application })))
    const db = as('admin')
    await assertSucceeds(updateDoc(doc(db, 'drivers/driver'), { approval: 'in_review', checks, updatedAt: serverTimestamp() }))
    await assertSucceeds(
      updateDoc(doc(db, 'drivers/driver'), {
        'checks.items.rightToWork': { by: 'admin', byName: 'Admin', at: serverTimestamp(), expiry: '2027-05-28' },
      }),
    )
    await assertSucceeds(
      updateDoc(doc(db, 'drivers/driver'), {
        approval: 'rejected',
        approvalNote: 'We couldn’t reach you to check your documents.',
        'checks.rejectReason': 'unreachable',
        'checks.decidedBy': 'admin',
        'checks.decidedAt': serverTimestamp(),
      }),
    )
  })

  it('blocks a driver approving or verifying themselves', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc()))
    await assertFails(updateDoc(doc(as('driver'), 'drivers/driver'), { approval: 'approved' }))
    await assertFails(updateDoc(doc(as('driver'), 'drivers/driver'), { 'verification.status': 'passed' }))
  })

  it('approved driver: go online, but not edit anything else', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc({ approval: 'approved' })))
    await assertSucceeds(updateDoc(doc(as('driver'), 'drivers/driver'), { availability: 'available' }))
    await assertFails(updateDoc(doc(as('driver'), 'drivers/driver'), { 'vehicle.type': 'car' }))
  })

  it('approved driver: clears their finished order, can’t pick one', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc({ approval: 'approved', activeOrderId: 'order1' })))
    await assertSucceeds(updateDoc(doc(as('driver'), 'drivers/driver'), { activeOrderId: null, availability: 'available' }))
    await assertFails(updateDoc(doc(as('driver'), 'drivers/driver'), { activeOrderId: 'order9' }))
  })

  it('approved driver: goes offline and back online, but can’t mark themselves on a job', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc({ approval: 'approved', availability: 'available' })))
    await assertSucceeds(updateDoc(doc(as('driver'), 'drivers/driver'), { availability: 'offline', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(as('driver'), 'drivers/driver'), { availability: 'available', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(as('driver'), 'drivers/driver'), { availability: 'on_delivery' }))
  })

  it('a driver who isn’t approved can’t go online', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc({ approval: 'suspended' })))
    await assertFails(updateDoc(doc(as('driver'), 'drivers/driver'), { availability: 'available' }))
  })

  // markOrderDelivered(): the order and the driver doc change in one batch.
  it('assigned driver: delivers and frees themselves in one batch', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'drivers/driver'), driverDoc({ approval: 'approved', availability: 'on_delivery', activeOrderId: 'order1' }))
      await setDoc(doc(db, 'orders/order1'), baseOrder({ status: 'out_for_delivery', driverUid: 'driver' }))
    })
    const db = as('driver')
    const batch = writeBatch(db)
    batch.update(doc(db, 'orders/order1'), {
      status: 'delivered',
      'timestamps.deliveredAt': serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    batch.update(doc(db, 'drivers/driver'), { activeOrderId: null, availability: 'available', updatedAt: serverTimestamp() })
    await assertSucceeds(batch.commit())
  })

  it('the batch fails as a whole if the order isn’t theirs any more', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'drivers/driver'), driverDoc({ approval: 'approved', availability: 'on_delivery', activeOrderId: 'order1' }))
      await setDoc(doc(db, 'orders/order1'), baseOrder({ status: 'out_for_delivery', driverUid: 'otherDriver' }))
    })
    const db = as('driver')
    const batch = writeBatch(db)
    batch.update(doc(db, 'orders/order1'), {
      status: 'delivered',
      'timestamps.deliveredAt': serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    batch.update(doc(db, 'drivers/driver'), { activeOrderId: null, availability: 'available', updatedAt: serverTimestamp() })
    await assertFails(batch.commit())
  })

  it('driver lists their own jobs, not anyone else’s', async () => {
    await seed(async (db) => setDoc(doc(db, 'orders/order1'), baseOrder({ status: 'ready', driverUid: 'driver' })))
    const mine = (db: Firestore, uid: string) => query(collection(db, 'orders'), where('driverUid', '==', uid))
    await assertSucceeds(getDocs(mine(as('driver'), 'driver')))
    await assertFails(getDocs(mine(as('driver'), 'otherDriver')))
  })

  it('super admin lists approved drivers (dispatch); drivers can’t list each other', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'drivers/driver'), driverDoc({ approval: 'approved' }))
      await setDoc(doc(db, 'drivers/otherDriver'), driverDoc({ uid: 'otherDriver', approval: 'approved' }))
    })
    const approved = (db: Firestore) => query(collection(db, 'drivers'), where('approval', '==', 'approved'))
    await assertSucceeds(getDocs(approved(as('admin'))))
    await assertFails(getDocs(approved(as('driver'))))
    await assertFails(getDocs(approved(as('storeAdmin'))))
  })

  it('super admin approves drivers', async () => {
    await seed(async (db) => setDoc(doc(db, 'drivers/driver'), driverDoc()))
    await assertSucceeds(updateDoc(doc(as('admin'), 'drivers/driver'), { approval: 'approved' }))
  })
})

describe('config', () => {
  // Pricing settings (v0.13.0): new version + history record in one batch.
  const values = { markupBps: 1000, serviceFeeCents: 1200, deliveryFeeCents: 1500, commissionBps: 0, driverDeliveryShareBps: 10000 }
  const save = (who: string, change: Record<string, unknown> = {}, history: Record<string, unknown> = {}, version = 2) => {
    const db = as(who)
    const batch = writeBatch(db)
    batch.set(doc(db, 'config/pricing'), {
      version,
      ...values,
      updatedAt: serverTimestamp(),
      updatedBy: who,
      updatedByName: 'Tumi',
      ...change,
    })
    batch.set(doc(db, `pricingHistory/${version}`), {
      version,
      ...values,
      changedBy: who,
      changedByName: 'Tumi',
      changedAt: serverTimestamp(),
      ...change,
      ...history,
    })
    return batch.commit()
  }

  it('anyone reads pricing; only super admin changes it', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'config/pricing')))
    await assertFails(updateDoc(doc(as('storeAdmin'), 'config/pricing'), { markupBps: 0 }))
    await assertFails(save('storeAdmin'))
    await assertSucceeds(save('admin'))
    await assertSucceeds(getDoc(doc(as('admin'), 'pricingHistory/2')))
    await assertFails(getDoc(doc(as('storeAdmin'), 'pricingHistory/2')))
  })

  it('pricing: version +1, with a history record, every value in range', async () => {
    await assertFails(updateDoc(doc(as('admin'), 'config/pricing'), { markupBps: 1000 })) // no version, no history
    await assertFails(save('admin', {}, {}, 3)) // skips a version
    await assertFails(save('admin', { markupBps: 6000 }))
    await assertFails(save('admin', { deliveryFeeCents: -100 }))
    await assertFails(save('admin', { serviceFeeCents: 12.5 }))
    await assertFails(save('admin', { extra: true }))
    await assertFails(save('admin', { updatedBy: 'someoneElse' }))
    await assertFails(save('admin', {}, { changedAt: now }))
  })

  it('pricing history can’t be edited or deleted', async () => {
    await assertSucceeds(save('admin'))
    await assertFails(updateDoc(doc(as('admin'), 'pricingHistory/2'), { markupBps: 0 }))
    await assertFails(deleteDoc(doc(as('admin'), 'pricingHistory/2')))
  })

  it('other config docs stay super admin only', async () => {
    await assertSucceeds(setDoc(doc(as('admin'), 'config/flags'), { demo: true }))
    await assertFails(setDoc(doc(as('storeAdmin'), 'config/flags'), { demo: true }))
  })
})

// ── Branding kit requests ──────────────────────────────────────────────────

describe('brandingRequests', () => {
  const request = (extra: Record<string, unknown> = {}) => ({
    storeId: 'store1',
    storeName: 'Spaza One',
    requestedByUid: 'storeAdmin',
    item: 'window_poster',
    quantity: 5,
    note: null,
    status: 'requested',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...extra,
  })

  it('lets a store admin request branding for their own store', async () => {
    await assertSucceeds(addDoc(collection(as('storeAdmin'), 'brandingRequests'), request({ note: 'Two windows' })))
  })

  it('refuses requests for another store, by another role, or with bad values', async () => {
    const col = (who: string) => collection(as(who), 'brandingRequests')
    await assertFails(addDoc(col('otherStoreAdmin'), request({ requestedByUid: 'otherStoreAdmin' })))
    await assertFails(addDoc(col('customer'), request({ requestedByUid: 'customer' })))
    await assertFails(addDoc(col('storeAdmin'), request({ requestedByUid: 'someoneElse' })))
    await assertFails(addDoc(col('storeAdmin'), request({ item: 'billboard' })))
    await assertFails(addDoc(col('storeAdmin'), request({ quantity: 0 })))
    await assertFails(addDoc(col('storeAdmin'), request({ quantity: 501 })))
    await assertFails(addDoc(col('storeAdmin'), request({ status: 'delivered' })))
    await assertFails(addDoc(col('storeAdmin'), request({ note: 'x'.repeat(501) })))
    await assertFails(addDoc(col('storeAdmin'), request({ priceCents: 100 })))
  })

  it('shows requests only to their store and super admin', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'brandingRequests/r1'), { ...request(), createdAt: now, updatedAt: now })
    })
    await assertSucceeds(getDoc(doc(as('storeAdmin'), 'brandingRequests/r1')))
    await assertSucceeds(getDoc(doc(as('admin'), 'brandingRequests/r1')))
    await assertFails(getDoc(doc(as('otherStoreAdmin'), 'brandingRequests/r1')))
    await assertFails(getDoc(doc(as('customer'), 'brandingRequests/r1')))
    await assertSucceeds(getDocs(query(collection(as('storeAdmin'), 'brandingRequests'), where('storeId', '==', 'store1'))))
    await assertFails(getDocs(query(collection(as('otherStoreAdmin'), 'brandingRequests'), where('storeId', '==', 'store1'))))
  })

  it('lets only super admin move a request on', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'brandingRequests/r1'), { ...request(), createdAt: now, updatedAt: now })
    })
    await assertFails(updateDoc(doc(as('storeAdmin'), 'brandingRequests/r1'), { status: 'delivered', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(as('admin'), 'brandingRequests/r1'), { status: 'quoted', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(as('admin'), 'brandingRequests/r1'), { quantity: 50, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(as('admin'), 'brandingRequests/r1')))
  })

  it('super admin can add a short note the store reads (v0.13.0)', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'brandingRequests/r1'), { ...request(), createdAt: now, updatedAt: now })
    })
    const ref = (who: string) => doc(as(who), 'brandingRequests/r1')
    await assertSucceeds(
      updateDoc(ref('admin'), { status: 'quoted', adminNote: 'Quote sent by email', updatedByName: 'Tumi', updatedAt: serverTimestamp() }),
    )
    await assertSucceeds(getDoc(ref('storeAdmin')))
    await assertFails(updateDoc(ref('admin'), { adminNote: 'x'.repeat(301), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref('admin'), { adminNote: 'no timestamp' }))
    await assertFails(updateDoc(ref('storeAdmin'), { adminNote: 'mine', updatedAt: serverTimestamp() }))
  })
})

// ── Store registration (v0.12.0) ─────────────────────────────────────────────

describe('store registration', () => {
  // No `id` field: the app's converter keeps the id in the document path only.
  const registration = (owner: string, _id: string, extra: Record<string, unknown> = {}) => ({
    name: 'Bra Sizwe’s Kitchen',
    nameLower: 'bra sizwe’s kitchen',
    vertical: 'food',
    description: 'Kotas and chips, made fresh.',
    ownerUid: owner,
    phone: '0821234567',
    address: { line1: '5 Main Rd', line2: null, suburbId: 'benoni-central', suburbName: 'Benoni Central' },
    deliverySuburbIds: ['benoni-central'],
    approval: 'pending',
    tradingStatus: 'closed',
    hours: weekHours,
    categories: [{ id: 'meals', name: 'Meals', sort: 1 }],
    imageUrl: null,
    vendorTerms: { version: '2026-12-17', acceptedAt: serverTimestamp(), acceptedByUid: owner },
    offers: { delivery: true, collection: true },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...extra,
  })

  const register = (owner: string, id: string, extra: Record<string, unknown> = {}) => {
    const db = as(owner)
    const batch = writeBatch(db)
    batch.set(doc(db, `stores/${id}`), registration(owner, id, extra))
    batch.update(doc(db, `users/${owner}`), { storeId: id, updatedAt: serverTimestamp() })
    return batch.commit()
  }

  it('registers the store and links the account in one batch', async () => {
    await assertSucceeds(register('newOwner', 'bra-sizwes-kitchen-7k2f'))
    await assertSucceeds(getDoc(doc(as('newOwner'), 'stores/bra-sizwes-kitchen-7k2f')))
    // Still hidden from the public until approved.
    await assertFails(getDoc(doc(anon(), 'stores/bra-sizwes-kitchen-7k2f')))
  })

  it('only as pending and closed, with the listed fields and server times', async () => {
    await assertFails(register('newOwner', 's1', { approval: 'approved' }))
    await assertFails(register('newOwner', 's2', { tradingStatus: 'open' }))
    await assertFails(register('newOwner', 's3', { approvalNote: 'please approve' }))
    await assertFails(register('newOwner', 's4', { review: { by: 'newOwner' } }))
    await assertFails(register('newOwner', 's5', { createdAt: now }))
    await assertFails(register('newOwner', 's6', { id: 's6' })) // not a store field
    await assertFails(register('newOwner', 's7', { imageUrl: 'https://example.com/x.png' }))
  })

  it('checks the details: phone, suburbs (1 to 5), hours, terms', async () => {
    await assertFails(register('newOwner', 's1', { phone: '082 123' }))
    await assertFails(register('newOwner', 's2', { deliverySuburbIds: [] }))
    await assertFails(register('newOwner', 's3', { deliverySuburbIds: ['a', 'b', 'c', 'd', 'e', 'f'] }))
    await assertSucceeds(register('newOwner', 's4', { deliverySuburbIds: ['a', 'b', 'c', 'd', 'e'] }))
  })

  it('refuses bad hours, missing terms or someone else as owner', async () => {
    await assertFails(register('newOwner', 's1', { hours: { mon: null } }))
    await assertFails(register('newOwner', 's2', { vendorTerms: null }))
    await assertFails(
      register('newOwner', 's3', { vendorTerms: { version: '2026-12-17', acceptedAt: serverTimestamp(), acceptedByUid: 'other' } }),
    )
    await assertFails(setDoc(doc(as('newOwner'), 'stores/s4'), registration('other', 's4')))
  })

  it('asks what the store offers: delivery, collection or both, at least one (v0.15.0)', async () => {
    await assertSucceeds(register('newOwner', 's1', { offers: { delivery: false, collection: true } }))
  })

  it('refuses a store that offers nothing, or no answer at all', async () => {
    await assertFails(register('newOwner', 's1', { offers: { delivery: false, collection: false } }))
    await assertFails(register('newOwner', 's2', { offers: { delivery: true } }))
    const { offers: _o, ...withoutOffers } = registration('newOwner', 's3')
    void _o
    const db = as('newOwner')
    const batch = writeBatch(db)
    batch.set(doc(db, 'stores/s3'), withoutOffers)
    batch.update(doc(db, 'users/newOwner'), { storeId: 's3', updatedAt: serverTimestamp() })
    await assertFails(batch.commit())
  })

  it('one store per account: no second store once linked', async () => {
    await assertFails(register('storeAdmin', 'second-store'))
    await assertFails(setDoc(doc(as('storeAdmin'), 'stores/second-store'), registration('storeAdmin', 'second-store')))
  })

  it('only store admins can register', async () => {
    await assertFails(register('customer', 'cust-store'))
    await assertFails(register('driver', 'driver-store'))
  })

  it('links only once, and only to a store you own', async () => {
    // Someone else's store
    await assertFails(updateDoc(doc(as('newOwner'), 'users/newOwner'), { storeId: 'store1' }))
    // Already linked: can't move to another store, even one you own
    await seed(async (db) => {
      await setDoc(doc(db, 'stores/mine2'), baseStore({ id: 'mine2', ownerUid: 'storeAdmin', approval: 'pending' }))
    })
    await assertFails(updateDoc(doc(as('storeAdmin'), 'users/storeAdmin'), { storeId: 'mine2' }))
  })

  it('a store saved without the link can be linked afterwards', async () => {
    await assertSucceeds(setDoc(doc(as('newOwner'), 'stores/solo'), registration('newOwner', 'solo')))
    await assertSucceeds(updateDoc(doc(as('newOwner'), 'users/newOwner'), { storeId: 'solo' }))
  })

  it('while pending, the owner edits their details but can’t open, approve or add admin fields', async () => {
    const ref = (who = 'pendingOwner') => doc(as(who), 'stores/pendingStore')
    const edit = (change: Record<string, unknown>) => ({ ...change, updatedAt: serverTimestamp() })
    await assertSucceeds(updateDoc(ref(), edit({ name: 'Spaza Two', nameLower: 'spaza two', description: 'Open early' })))
    await assertSucceeds(updateDoc(ref(), edit({ deliverySuburbIds: ['benoni-central', 'boksburg'] })))
    await assertSucceeds(
      updateDoc(ref(), edit({ vendorTerms: { version: '2026-12-18', acceptedAt: serverTimestamp(), acceptedByUid: 'pendingOwner' } })),
    )
    await assertFails(updateDoc(ref(), edit({ tradingStatus: 'open' })))
    await assertFails(updateDoc(ref(), edit({ approval: 'approved' })))
    await assertFails(updateDoc(ref(), edit({ approvalNote: 'hi' })))
    await assertFails(updateDoc(ref(), edit({ deliverySuburbIds: ['a', 'b', 'c', 'd', 'e', 'f'] })))
    await assertFails(updateDoc(ref(), { name: 'No timestamp', nameLower: 'no timestamp' }))
    await assertFails(updateDoc(ref('otherStoreAdmin'), edit({ name: 'Hijack', nameLower: 'hijack' })))
  })

  it('super admin can still approve', async () => {
    await assertSucceeds(updateDoc(doc(as('admin'), 'stores/pendingStore'), { approval: 'approved' }))
  })
})

// ── Store approvals (v0.13.0) ────────────────────────────────────────────────

describe('store approvals', () => {
  const reject = () =>
    updateDoc(doc(as('admin'), 'stores/pendingStore'), {
      approval: 'rejected',
      approvalNote: 'We couldn’t reach you on the phone number you gave.',
      review: { decidedBy: 'admin', decidedByName: 'Admin', decidedAt: serverTimestamp(), rejectReason: 'unreachable' },
      updatedAt: serverTimestamp(),
    })
  const ownerRef = (who = 'pendingOwner') => doc(as(who), 'stores/pendingStore')
  const resend = (change: Record<string, unknown> = {}) => ({
    phone: '0821112222',
    approval: 'pending',
    ...change,
    updatedAt: serverTimestamp(),
  })

  it('super admin rejects with a note and review the owner can read', async () => {
    await assertSucceeds(reject())
    await assertSucceeds(getDoc(ownerRef()))
  })

  it('the owner can’t write the note, the review or a decision', async () => {
    await assertFails(updateDoc(ownerRef(), { approvalNote: null, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ownerRef(), { review: null, updatedAt: serverTimestamp() }))
    await assertSucceeds(reject())
    await assertFails(updateDoc(ownerRef(), { approval: 'approved', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ownerRef(), { approvalNote: null, approval: 'pending', updatedAt: serverTimestamp() }))
  })

  it('once rejected, the owner fixes their details and sends again (back to pending)', async () => {
    await assertSucceeds(reject())
    await assertSucceeds(updateDoc(ownerRef(), resend()))
    const snap = await getDoc(doc(as('admin'), 'stores/pendingStore'))
    expect(snap.data()?.approval).toBe('pending')
    expect(snap.data()?.review?.rejectReason).toBe('unreachable') // kept, so admin sees it's a second try
  })

  it('a rejected store can’t be edited without sending it again, or opened', async () => {
    await assertSucceeds(reject())
    await assertFails(updateDoc(ownerRef(), { phone: '0821112222', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ownerRef(), { tradingStatus: 'open', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ownerRef(), resend({ tradingStatus: 'open' })))
    await assertFails(updateDoc(ownerRef(), resend({ phone: '082' })))
    await assertFails(updateDoc(ownerRef('otherStoreAdmin'), resend()))
  })

  it('approved stores start closed; only the owner opens them', async () => {
    await assertSucceeds(
      updateDoc(doc(as('admin'), 'stores/pendingStore'), {
        approval: 'approved',
        approvalNote: null,
        tradingStatus: 'closed',
        review: { decidedBy: 'admin', decidedByName: 'Admin', decidedAt: serverTimestamp(), rejectReason: null },
        updatedAt: serverTimestamp(),
      }),
    )
    await assertSucceeds(updateDoc(ownerRef(), { tradingStatus: 'open', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ownerRef(), { approval: 'pending', updatedAt: serverTimestamp() }))
  })
})

// ── Collection orders (v0.15.0) ──────────────────────────────────────────────

describe('collection orders', () => {
  const collectPricing = calculateOrderPricing([{ basePriceCents: 2000, quantity: 2 }], DEFAULT_PRICING, 0, 'collection')
  const inMinutes = (m: number) => Timestamp.fromMillis(Date.now() + m * 60_000)
  const pickup = (extra: Record<string, unknown> = {}) => ({ mode: 'scheduled', readyBy: inMinutes(60), promisedPrepMinutes: 15, ...extra })
  const collectionOrder = (extra: Record<string, unknown> = {}) => ({
    ...baseOrder(),
    fulfilment: 'collection',
    pickup: pickup(),
    deliveryAddress: null,
    deliveryInstructions: null,
    pricing: collectPricing,
    ...extra,
  })
  const create = (db: Firestore, extra: Record<string, unknown> = {}, id = 'order1') =>
    setDoc(doc(db, `orders/${id}`), {
      ...collectionOrder(extra),
      timestamps: { ...emptyStamps, createdAt: serverTimestamp() },
      updatedAt: serverTimestamp(),
    })
  const offers = (delivery: boolean, collection: boolean) =>
    seed(async (db) => updateDoc(doc(db, 'stores/store1'), { offers: { delivery, collection } }))

  it('a customer orders for collection from a store that offers it', async () => {
    await offers(true, true)
    await assertSucceeds(create(as('customer')))
    // A second order needs its own id: writing over order1 would be an update, which customers can't do.
    await assertSucceeds(create(as('customer'), { pickup: pickup({ mode: 'asap', readyBy: inMinutes(15) }) }, 'order2'))
  })

  it('not from a store that only delivers (older stores without the field count as delivery only)', async () => {
    await assertFails(create(as('customer')))
    await offers(true, false)
    await assertFails(create(as('customer')))
  })

  it('a collection-only store refuses delivery orders', async () => {
    await offers(false, true)
    await assertFails(
      setDoc(doc(as('customer'), 'orders/order1'), {
        ...baseOrder(),
        timestamps: { ...emptyStamps, createdAt: serverTimestamp() },
        updatedAt: serverTimestamp(),
      }),
    )
  })

  it('collection orders carry no address and a pickup time later today', async () => {
    await offers(true, true)
    await assertFails(create(as('customer'), { deliveryAddress: baseStore().address }))
    await assertFails(create(as('customer'), { deliveryInstructions: 'Gate 2' }))
    await assertFails(create(as('customer'), { pickup: null }))
    await assertFails(create(as('customer'), { pickup: pickup({ readyBy: inMinutes(-5) }) }))
    await assertFails(create(as('customer'), { pickup: pickup({ readyBy: inMinutes(60 * 24) }) }))
    await assertFails(create(as('customer'), { pickup: pickup({ mode: 'tomorrow' }) }))
    await assertFails(create(as('customer'), { pickup: pickup({ extra: 1 }) }))
    await assertFails(create(as('customer'), { fulfilment: 'drone' }))
  })

  it('delivery orders can’t carry a pickup time', async () => {
    await offers(true, true)
    await assertFails(
      setDoc(doc(as('customer'), 'orders/order1'), {
        ...baseOrder({ fulfilment: 'delivery', pickup: pickup() }),
        timestamps: { ...emptyStamps, createdAt: serverTimestamp() },
        updatedAt: serverTimestamp(),
      }),
    )
  })

  it('collection orders use the collection fee: no delivery fee, tip or driver pay', async () => {
    await offers(true, true)
    expect(collectPricing.serviceFeeCents).toBe(500)
    await assertFails(create(as('customer'), { pricing: pricing })) // delivery fees
    await assertFails(
      create(as('customer'), {
        pricing: { ...collectPricing, serviceFeeCents: 0, totalCents: collectPricing.totalCents - 500, platformRevenueCents: collectPricing.platformRevenueCents - 500 },
      }),
    )
    await assertFails(
      create(as('customer'), {
        pricing: { ...collectPricing, tipCents: 1000, totalCents: collectPricing.totalCents + 1000, driverPayoutCents: 1000 },
      }),
    )
  })

  it('follows the collection service fee saved in pricing', async () => {
    await offers(true, true)
    await seed(async (db) => updateDoc(doc(db, 'config/pricing'), { collectionServiceFeeCents: 300 }))
    await assertFails(create(as('customer')))
    const cheaper = calculateOrderPricing([{ basePriceCents: 2000, quantity: 2 }], { ...DEFAULT_PRICING, collectionServiceFeeCents: 300 }, 0, 'collection')
    await assertSucceeds(create(as('customer'), { pricing: cheaper }))
  })

  const put = (extra: Record<string, unknown>) =>
    seed(async (db) => setDoc(doc(db, 'orders/order1'), collectionOrder(extra)))
  const move = (db: Firestore, status: string, stampKey: string) =>
    updateDoc(doc(db, 'orders/order1'), {
      status,
      [`timestamps.${stampKey}`]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })

  it('the store hands it over: ready → collected', async () => {
    await put({ status: 'ready', payment: { provider: 'demo', status: 'paid', reference: 'DEMO-1' } })
    await assertFails(move(as('otherStoreAdmin'), 'collected', 'collectedAt'))
    await assertFails(move(as('customer'), 'collected', 'collectedAt'))
    await assertSucceeds(move(as('storeAdmin'), 'collected', 'collectedAt'))
  })

  it('a delivery order can’t be marked collected by the store', async () => {
    await seed(async (db) => setDoc(doc(db, 'orders/order1'), baseOrder({ status: 'ready' })))
    await assertFails(move(as('storeAdmin'), 'collected', 'collectedAt'))
  })

  it('no driver can move a collection order, even if one were assigned', async () => {
    await put({ status: 'ready', driverUid: 'driver' })
    await assertFails(move(as('driver'), 'out_for_delivery', 'collectedAt'))
  })

  it('collected is the end: nothing moves it on', async () => {
    await put({ status: 'collected' })
    await assertFails(move(as('storeAdmin'), 'ready', 'readyAt'))
    await assertFails(move(as('customer'), 'cancelled', 'cancelledAt'))
  })
})

describe('store delivery and collection settings', () => {
  const settings = (who: string, change: Record<string, unknown>, storeId = 'store1') =>
    updateDoc(doc(as(who), `stores/${storeId}`), { ...change, updatedAt: serverTimestamp() })
  const prep = (extra: Record<string, unknown> = {}) => ({ usualMinutes: 15, avgMinutes: null, avgCount: 0, busyUntil: null, ...extra })

  it('the owner sets what they offer, their prep time and last pickup', async () => {
    await assertSucceeds(
      settings('storeAdmin', { offers: { delivery: true, collection: true }, prep: prep(), pickupCutoffMinutes: 30 }),
    )
    await assertSucceeds(settings('storeAdmin', { offers: { delivery: false, collection: true } }))
  })

  it('the store app keeps the running average and Busy', async () => {
    await assertSucceeds(settings('storeAdmin', { prep: prep({ avgMinutes: 18.4, avgCount: 3 }) }))
    await assertSucceeds(settings('storeAdmin', { prep: prep({ busyUntil: Timestamp.fromMillis(Date.now() + 60 * 60_000) }) }))
  })

  it('checks the values', async () => {
    await assertFails(settings('storeAdmin', { offers: { delivery: false, collection: false } }))
    await assertFails(settings('storeAdmin', { offers: { delivery: 'yes', collection: true } }))
    await assertFails(settings('storeAdmin', { prep: prep({ usualMinutes: 2 }) }))
    await assertFails(settings('storeAdmin', { prep: prep({ usualMinutes: 300 }) }))
    await assertFails(settings('storeAdmin', { prep: prep({ avgCount: 11 }) }))
    await assertFails(settings('storeAdmin', { prep: prep({ busyUntil: Timestamp.fromMillis(Date.now() + 24 * 3600_000) }) }))
    await assertFails(settings('storeAdmin', { prep: prep({ extra: 1 }) }))
    await assertFails(settings('storeAdmin', { pickupCutoffMinutes: 500 }))
    await assertFails(updateDoc(doc(as('storeAdmin'), 'stores/store1'), { pickupCutoffMinutes: 30, updatedAt: now }))
  })

  it('nothing else alongside, and only the owner', async () => {
    await assertFails(settings('storeAdmin', { prep: prep(), approval: 'approved', name: 'New name' }))
    await assertFails(settings('storeAdmin', { prep: prep(), tradingStatus: 'paused' })) // the store is open: a real change
    await assertFails(settings('otherStoreAdmin', { prep: prep() }))
    await assertFails(settings('customer', { prep: prep() }))
  })

  it('pricing: the collection rates are saved and checked with the rest', async () => {
    const save = (extra: Record<string, unknown>) => {
      const db = as('admin')
      const batch = writeBatch(db)
      const values = { ...DEFAULT_PRICING, version: 2, ...extra }
      batch.set(doc(db, 'config/pricing'), { ...values, updatedAt: serverTimestamp(), updatedBy: 'admin', updatedByName: 'Tumi' })
      batch.set(doc(db, 'pricingHistory/2'), { ...values, changedBy: 'admin', changedByName: 'Tumi', changedAt: serverTimestamp() })
      return batch.commit()
    }
    await assertFails(save({ collectionServiceFeeCents: 6000 }))
    await assertFails(save({ collectionMarkupBps: -1 }))
    await assertSucceeds(save({ collectionServiceFeeCents: 300 }))
  })
})
