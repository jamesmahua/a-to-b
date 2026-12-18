/**
 * Fills Firestore + Auth with demo data: accounts for every role (incl. store3@ and store4@ for store registration) (every role, three drivers), two stores,
 * ~37 products, suburbs, pricing, and orders in every status for the store board.
 *
 *   Local emulators (safe, free):   npm run emulators      (one terminal)
 *                                   npm run seed:emulator  (another terminal)
 *
 *   Real project (a-two-b):         npm run seed:real   (with SEED_DEMO_PASSWORD set)
 *     Needs a service-account key: Firebase console → Project settings → Service accounts
 *     → Generate new private key. Save it OUTSIDE the repo and set
 *     GOOGLE_APPLICATION_CREDENTIALS to its path. Never commit it.
 *
 * Safe to run again: it updates the same demo docs rather than duplicating them.
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import {
  DEFAULT_STORE_CATEGORIES,
  STORE_VENDOR_TERMS_VERSION,
  DEFAULT_PRICING,
  buildKeywords,
  calculateOrderPricing,
  customerUnitPriceFor,
  CURRENT_TERMS_VERSION,
  type OrderStatus,
  type Role,
} from '@repo/types'
import { LOCAL_DEMO_PASSWORD, KOTA, PENDING, SPAZA, SUBURBS, cats, slug, type SeedStore } from './data'

const real = process.argv.includes('--real')
const projectId = real ? (process.env.FIREBASE_PROJECT_ID ?? 'a-two-b') : 'demo-kk'

if (!real) {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'
} else if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('✖ Set GOOGLE_APPLICATION_CREDENTIALS to your service-account key file first (see the top of this file).')
  process.exit(1)
}

const DEMO_PASSWORD = real ? (process.env.SEED_DEMO_PASSWORD ?? '') : LOCAL_DEMO_PASSWORD
if (real && (DEMO_PASSWORD.length < 10 || DEMO_PASSWORD === LOCAL_DEMO_PASSWORD)) {
  console.error('✖ Set SEED_DEMO_PASSWORD to a new password (10+ characters) for the live demo accounts.')
  process.exit(1)
}

initializeApp(real ? { projectId, credential: applicationDefault() } : { projectId })
const db: Firestore = getFirestore()
const auth = getAuth()
const now = Timestamp.now()
const minutesAgo = (m: number) => Timestamp.fromMillis(Date.now() - m * 60_000)
const suburbName = (id: string) => SUBURBS.find((s) => slug(s.name) === id)?.name ?? id

// ── Accounts ──────────────────────────────────────────────────────────────────

interface Account {
  key: string
  role: Role
  email: string
  displayName: string
  phone: string
  suburb: string
  storeId: string | null
}

const ACCOUNTS: Account[] = [
  { key: 'customer', role: 'customer', email: 'customer@demo.kandk.co.za', displayName: 'Demo Customer', phone: '0820000001', suburb: 'Northmead', storeId: null },
  { key: 'storeAdmin', role: 'store_admin', email: 'store@demo.kandk.co.za', displayName: 'Demo StoreAdmin', phone: '0820000002', suburb: 'Benoni Central', storeId: SPAZA.id },
  { key: 'kotaAdmin', role: 'store_admin', email: 'kota@demo.kandk.co.za', displayName: 'Demo KotaAdmin', phone: '0820000005', suburb: 'Wattville', storeId: KOTA.id },
  // Store registration testing (v0.12.0): store3@ has no store yet (register one in the app);
  // store4@ has a store waiting for approval (Edit, and super admin approvals in chat #5).
  { key: 'store3', role: 'store_admin', email: 'store3@demo.kandk.co.za', displayName: 'Nandi NewStore', phone: '0820000010', suburb: 'Northmead', storeId: null },
  { key: 'store4', role: 'store_admin', email: 'store4@demo.kandk.co.za', displayName: 'Sizwe PendingStore', phone: '0820000011', suburb: 'Actonville', storeId: PENDING.id },
  { key: 'driver', role: 'driver', email: 'driver@demo.kandk.co.za', displayName: 'Demo Driver', phone: '0820000003', suburb: 'Benoni Central', storeId: null },
  { key: 'driver2', role: 'driver', email: 'driver2@demo.kandk.co.za', displayName: 'Thandi Driver', phone: '0820000006', suburb: 'Northmead', storeId: null },
  { key: 'driver3', role: 'driver', email: 'driver3@demo.kandk.co.za', displayName: 'Kagiso Driver', phone: '0820000007', suburb: 'Wattville', storeId: null },
  { key: 'driver4', role: 'driver', email: 'driver4@demo.kandk.co.za', displayName: 'Lindiwe Applicant', phone: '0820000008', suburb: 'Northmead', storeId: null },
  { key: 'driver5', role: 'driver', email: 'driver5@demo.kandk.co.za', displayName: 'Sello Applicant', phone: '0820000009', suburb: 'Benoni Central', storeId: null },
  {
    key: 'superAdmin',
    role: 'super_admin',
    email: process.env.SEED_SUPER_ADMIN_EMAIL ?? 'admin@demo.kandk.co.za',
    displayName: 'Super Admin',
    phone: '0820000004',
    suburb: 'Benoni Central',
    storeId: null,
  },
]

async function upsertAccount(a: Account): Promise<string> {
  let uid: string
  try {
    uid = (await auth.getUserByEmail(a.email)).uid
    // Re-running on the real project resets the demo password to SEED_DEMO_PASSWORD.
    if (real) await auth.updateUser(uid, { password: DEMO_PASSWORD })
  } catch {
    uid = (await auth.createUser({ email: a.email, password: DEMO_PASSWORD, displayName: a.displayName, emailVerified: true })).uid
  }
  await db.doc(`users/${uid}`).set({
    uid,
    role: a.role,
    displayName: a.displayName,
    firstName: a.displayName.split(' ')[0],
    email: a.email,
    phone: a.phone,
    suburbId: slug(a.suburb),
    storeId: a.storeId,
    consent: { termsVersion: CURRENT_TERMS_VERSION, acceptedAt: now, marketingOptIn: false },
    createdAt: now,
    updatedAt: now,
  })
  return uid
}

// ── Stores and products ───────────────────────────────────────────────────────

async function seedStore(s: SeedStore, ownerUid: string) {
  const categories = cats(s.categories)
  await db.doc(`stores/${s.id}`).set({
    name: s.name,
    nameLower: s.name.toLowerCase(),
    vertical: s.vertical,
    description: s.description,
    ownerUid,
    phone: s.phone,
    address: { line1: s.line1, line2: null, suburbId: slug(s.suburb), suburbName: s.suburb },
    deliverySuburbIds: s.deliversTo.map(slug),
    approval: 'approved',
    tradingStatus: 'open',
    hours: s.hours,
    offers: s.offers ?? { delivery: true, collection: false },
    prep: s.prep ? { ...s.prep, busyUntil: null } : null,
    pickupCutoffMinutes: 30,
    categories,
    imageUrl: null,
    vendorTerms: null, // demo stores were set up by K&K, not registered in the app
    createdAt: now,
    updatedAt: now,
  })
  const batch = db.batch()
  s.products.forEach((p, i) => {
    const id = slug(p.name)
    batch.set(db.doc(`stores/${s.id}/products/${id}`), {
      storeId: s.id,
      vertical: s.vertical,
      categoryId: slug(p.category),
      name: p.name,
      nameLower: p.name.toLowerCase(),
      keywords: buildKeywords(p.name, p.category, p.tags ?? ''),
      description: '',
      basePriceCents: Math.round(p.price * 100),
      inStock: p.inStock ?? true,
      active: true,
      imageUrl: null,
      sort: i + 1,
      createdAt: now,
      updatedAt: now,
    })
  })
  await batch.commit()
}

// ── Orders: one in every status, for the store admin board ────────────────────

/**
 * Store registration demo (v0.12.0). Re-running the seed puts both back:
 * store3@ loses any store it registered in an earlier test; store4@'s store
 * goes back to pending with its original details.
 */
async function seedRegistrationAccounts(store3Uid: string, store4Uid: string) {
  const old = await db.collection('stores').where('ownerUid', '==', store3Uid).get()
  for (const d of old.docs) await db.recursiveDelete(d.ref)

  const categories = DEFAULT_STORE_CATEGORIES[PENDING.vertical]
  await db.doc(`stores/${PENDING.id}`).set({
    id: PENDING.id,
    name: PENDING.name,
    nameLower: PENDING.name.toLowerCase(),
    vertical: PENDING.vertical,
    description: PENDING.description,
    ownerUid: store4Uid,
    phone: PENDING.phone,
    address: { line1: PENDING.line1, line2: null, suburbId: slug(PENDING.suburb), suburbName: PENDING.suburb },
    deliverySuburbIds: PENDING.deliversTo.map(slug),
    approval: 'pending',
    tradingStatus: 'closed',
    hours: PENDING.hours,
    offers: PENDING.offers,
    categories,
    imageUrl: null,
    vendorTerms: { version: STORE_VENDOR_TERMS_VERSION, acceptedAt: minutesAgo(60 * 3), acceptedByUid: store4Uid },
    createdAt: minutesAgo(60 * 3),
    updatedAt: minutesAgo(60 * 3),
  })
}

async function seedOrders(customerUid: string, driverUid: string) {
  const store = SPAZA
  const pick = (names: [string, number][]) =>
    names.map(([name, quantity]) => {
      const p = store.products.find((x) => x.name.startsWith(name))
      if (!p) throw new Error(`No product starting "${name}"`)
      return { p, quantity }
    })

  const scenarios: {
    id: string
    code: string
    status: OrderStatus
    ageMin: number
    items: [string, number][]
    driver?: boolean
    note?: string
    /** Collection orders (v0.15.0): ASAP or a chosen time, `inMin` minutes from now. */
    collect?: { mode: 'asap' | 'scheduled'; inMin: number }
  }[] = [
    { id: 'demo-order-1', code: 'KK-4821', status: 'pending', ageMin: 2, items: [['Albany', 2], ['Clover Full Cream', 1], ['Large Eggs', 1]], note: 'Please check the eggs aren’t cracked' },
    { id: 'demo-order-2', code: 'KK-4822', status: 'pending', ageMin: 6, items: [['Coca-Cola', 1], ['Simba', 2]] },
    { id: 'demo-order-3', code: 'KK-4817', status: 'preparing', ageMin: 14, items: [['Iwisa', 1], ['Lucky Star', 2], ['Sunfoil', 1]] },
    { id: 'demo-order-4', code: 'KK-4810', status: 'ready', ageMin: 25, items: [['Joko', 1], ['Selati', 1]] }, // no driver yet: dispatch shows it red
    { id: 'demo-order-5', code: 'KK-4802', status: 'out_for_delivery', ageMin: 40, items: [['Household Candles', 2], ['Twinsaver', 1]], driver: true },
    { id: 'demo-order-6', code: 'KK-4790', status: 'delivered', ageMin: 180, items: [['Sasko', 1], ['Rama', 1], ['Clover Amasi', 1]], driver: true },
    { id: 'demo-order-7', code: 'KK-4788', status: 'rejected', ageMin: 240, items: [['Lion Matches', 3]] },
    { id: 'demo-order-8', code: 'KK-4785', status: 'cancelled', ageMin: 300, items: [['Bar One', 4]] },
    // Collection orders (v0.15.0): the board shows "For …" / "ASAP · by …"; dispatch ignores them.
    { id: 'demo-order-9', code: 'KK-4830', status: 'pending', ageMin: 1, items: [['Albany', 1], ['Clover Full Cream', 1]], collect: { mode: 'asap', inMin: 19 } },
    { id: 'demo-order-10', code: 'KK-4831', status: 'preparing', ageMin: 10, items: [['Coca-Cola', 2], ['Simba', 3]], collect: { mode: 'scheduled', inMin: 45 } },
    { id: 'demo-order-11', code: 'KK-4832', status: 'ready', ageMin: 22, items: [['Iwisa', 1], ['Sunfoil', 1]], collect: { mode: 'asap', inMin: -2 } },
    { id: 'demo-order-12', code: 'KK-4826', status: 'collected', ageMin: 150, items: [['Sasko', 2]], collect: { mode: 'scheduled', inMin: -120 } },
  ]

  const order: OrderStatus[] = ['awaiting_payment', 'pending', 'preparing', 'ready', 'out_for_delivery', 'delivered']
  // `collected` ends a collection order where `out_for_delivery` would come.
  const rank = (s: OrderStatus) => order.indexOf(s === 'collected' ? 'out_for_delivery' : s)
  const reached = (s: OrderStatus, step: OrderStatus) => rank(s) >= rank(step)

  const address = { line1: '22 Pretoria Rd', line2: null, suburbId: 'northmead', suburbName: suburbName('northmead') }
  const storeAddress = { line1: store.line1, line2: null, suburbId: slug(store.suburb), suburbName: store.suburb }

  for (const [i, sc] of scenarios.entries()) {
    const lines = pick(sc.items)
    const fulfilment = sc.collect ? 'collection' : 'delivery'
    const pricing = calculateOrderPricing(
      lines.map(({ p, quantity }) => ({ basePriceCents: Math.round(p.price * 100), quantity })),
      DEFAULT_PRICING,
      0,
      fulfilment,
    )
    const t = (offset: number) => minutesAgo(Math.max(sc.ageMin - offset, 0))
    const paid = sc.status !== 'awaiting_payment'
    await db.doc(`orders/${sc.id}`).set({
      code: sc.code,
      basketId: `demo-basket-${i + 1}`,
      customerUid,
      customerFirstName: 'Demo',
      storeId: store.id,
      storeName: store.name,
      storeVertical: store.vertical,
      storeAddress,
      items: lines.map(({ p, quantity }) => {
        const base = Math.round(p.price * 100)
        const unit = customerUnitPriceFor(base, DEFAULT_PRICING, fulfilment)
        return { productId: slug(p.name), name: p.name, quantity, unitBasePriceCents: base, unitPriceCents: unit, lineTotalCents: unit * quantity }
      }),
      itemCount: lines.reduce((n, l) => n + l.quantity, 0),
      pricing,
      fulfilment,
      pickup: sc.collect
        ? { mode: sc.collect.mode, readyBy: Timestamp.fromMillis(Date.now() + sc.collect.inMin * 60_000), promisedPrepMinutes: 20 }
        : null,
      deliveryAddress: sc.collect ? null : address,
      deliveryInstructions: sc.collect ? null : 'Blue gate, ring twice',
      customerNote: sc.note ?? null,
      status: sc.status,
      driverUid: sc.driver ? driverUid : null,
      driverFirstName: sc.driver ? 'Demo' : null,
      collectionCode: String(1000 + i * 1111 + (i > 7 ? 37 : 0)).slice(-4),
      payment: { provider: 'demo', status: paid ? 'paid' : 'unpaid', reference: paid ? `DEMO-${sc.id}` : null },
      rejectReason: sc.status === 'rejected' ? 'out_of_stock' : null,
      cancellation: sc.status === 'cancelled' ? { by: 'customer', reason: 'Ordered by mistake' } : null,
      timestamps: {
        createdAt: t(0),
        paidAt: paid ? t(0) : null,
        acceptedAt: reached(sc.status, 'preparing') ? t(3) : null,
        readyAt: reached(sc.status, 'ready') ? t(12) : null,
        collectedAt: reached(sc.status, 'out_for_delivery') ? t(18) : null,
        deliveredAt: sc.status === 'delivered' ? t(35) : null,
        rejectedAt: sc.status === 'rejected' ? t(2) : null,
        cancelledAt: sc.status === 'cancelled' ? t(1) : null,
      },
      updatedAt: now,
    })
  }
}

// ── Run ───────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`Seeding ${real ? `REAL project "${projectId}"` : 'local emulators (demo-kk)'}…`)

  await db.doc('config/pricing').set({ ...DEFAULT_PRICING, updatedAt: now })
  // Pricing history (v0.13.0): pricing restarts at version 1, so clear the old
  // versions (history docs can't be overwritten through the app) and record v1.
  const oldHistory = await db.collection('pricingHistory').get()
  for (const d of oldHistory.docs) await d.ref.delete()
  const { version, ...values } = DEFAULT_PRICING
  await db.doc(`pricingHistory/${version}`).set({ version, ...values, changedBy: 'seed', changedByName: 'Seed', changedAt: now })
  const sb = db.batch()
  for (const s of SUBURBS) sb.set(db.doc(`suburbs/${slug(s.name)}`), s)
  await sb.commit()
  console.log(`✔ pricing + ${SUBURBS.length} suburbs`)

  const uids: Record<string, string> = {}
  for (const a of ACCOUNTS) uids[a.key] = await upsertAccount(a)
  console.log(`✔ ${ACCOUNTS.length} accounts`)

  await seedStore(SPAZA, uids.storeAdmin!)
  await seedStore(KOTA, uids.kotaAdmin!)
  console.log(`✔ 2 stores, ${SPAZA.products.length + KOTA.products.length} products`)

  await seedRegistrationAccounts(uids.store3!, uids.store4!)
  console.log('✔ store registration: store3@ has no store, store4@ is waiting for approval')

  // Three approved drivers, so dispatch has a real choice:
  //   driver@  (Demo)   on the way with KK-4802 → busy
  //   driver2@ (Thandi) online, no job           → free, covers Northmead
  //   driver3@ (Kagiso) offline                  → hidden unless you show offline drivers
  const drivers = [
    { key: 'driver', availability: 'on_delivery', activeOrderId: 'demo-order-5', vehicle: { type: 'motorbike', registration: 'ND 123-456 GP' }, areas: SPAZA.deliversTo },
    { key: 'driver2', availability: 'available', activeOrderId: null, vehicle: { type: 'scooter', registration: 'HT 22 KL GP' }, areas: ['Northmead', 'Benoni Central'] },
    { key: 'driver3', availability: 'offline', activeOrderId: null, vehicle: { type: 'car', registration: 'BB 45 ZZ GP' }, areas: KOTA.deliversTo },
  ] as const
  for (const d of drivers) {
    const a = ACCOUNTS.find((x) => x.key === d.key)!
    await db.doc(`drivers/${uids[d.key]}`).set({
      uid: uids[d.key],
      displayName: a.displayName,
      firstName: a.displayName.split(' ')[0],
      phone: a.phone,
      verificationPath: 'sa_id',
      permitType: null,
      verification: { status: 'passed', provider: 'demo', reference: 'DEMO-VERIFY', checkedAt: now },
      approval: 'approved',
      approvalNote: null,
      availability: d.availability,
      vehicle: d.vehicle,
      operatingSuburbIds: d.areas.map(slug),
      activeOrderId: d.activeOrderId,
      createdAt: now,
      updatedAt: now,
    })
  }
  console.log(`✔ ${drivers.length} approved drivers`)

  // One application waiting for a decision, so super admin's approvals list has
  // something to show (spec §10.2 step 2, §10.5 step 2).
  const applicant = ACCOUNTS.find((x) => x.key === 'driver4')!
  await db.doc(`drivers/${uids.driver4}`).set({
    uid: uids.driver4,
    displayName: applicant.displayName,
    firstName: applicant.displayName.split(' ')[0],
    phone: applicant.phone,
    verificationPath: 'passport_permit',
    permitType: 'other',
    verification: { status: 'not_started', provider: null, reference: null, checkedAt: null },
    approval: 'applied',
    approvalNote: null,
    availability: 'offline',
    vehicle: { type: 'motorbike', registration: 'LW 77 AP GP' },
    operatingSuburbIds: ['Northmead', 'Benoni Central'].map(slug),
    activeOrderId: null,
    application: {
      email: applicant.email,
      dateOfBirth: '1999-06-14',
      documentType: 'zep',
      documentExpiry: '2027-05-28',
      licenceCode: 'A1',
      licenceExpiry: '2029-03-31',
      consentVersion: '2026-12-11',
      consentedAt: now,
      submittedAt: now,
    },
    createdAt: now,
    updatedAt: now,
  })
  // A second application already being checked (super admin step 2): video call
  // started, identity and right to work ticked, licence and disc still to do.
  const checking = ACCOUNTS.find((x) => x.key === 'driver5')!
  const admin = ACCOUNTS.find((x) => x.key === 'superAdmin')!
  const tick = (expiry: string | null) => ({ by: uids.superAdmin, byName: admin.displayName.split(' ')[0], at: minutesAgo(20), expiry })
  await db.doc(`drivers/${uids.driver5}`).set({
    uid: uids.driver5,
    displayName: checking.displayName,
    firstName: checking.displayName.split(' ')[0],
    phone: checking.phone,
    verificationPath: 'sa_id',
    permitType: null,
    verification: { status: 'not_started', provider: null, reference: null, checkedAt: null },
    approval: 'in_review',
    approvalNote: null,
    availability: 'offline',
    vehicle: { type: 'car', registration: 'SM 12 BB GP' },
    operatingSuburbIds: ['Benoni Central', 'Rynfield'].map(slug),
    activeOrderId: null,
    application: {
      email: checking.email,
      dateOfBirth: '1994-09-02',
      documentType: 'sa_id',
      documentExpiry: null,
      licenceCode: 'B',
      licenceExpiry: new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10), // 20 days away: shows the "expires soon" tag
      consentVersion: '2026-12-11',
      consentedAt: minutesAgo(60 * 24),
      submittedAt: minutesAgo(60 * 24),
    },
    checks: {
      method: 'video_call',
      startedBy: uids.superAdmin,
      startedByName: admin.displayName.split(' ')[0],
      startedAt: minutesAgo(30),
      items: { identity: tick(null), rightToWork: tick(null), licence: null, licenceDisc: null },
      decidedBy: null,
      decidedByName: null,
      decidedAt: null,
      rejectReason: null,
    },
    createdAt: minutesAgo(60 * 24),
    updatedAt: minutesAgo(20),
  })
  console.log('✔ 2 driver applications: driver4@ waiting, driver5@ being checked')

  await seedOrders(uids.customer!, uids.driver!)
  console.log('✔ 12 orders (one in every status, plus 4 collection orders)')

  console.log('\nDemo logins (password for all: ' + (real ? 'the SEED_DEMO_PASSWORD you set' : DEMO_PASSWORD) + ')')
  for (const a of ACCOUNTS) console.log(`  ${a.role.padEnd(12)} ${a.email}`)
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error('✖ Seed failed:', err)
    process.exit(1)
  },
)
