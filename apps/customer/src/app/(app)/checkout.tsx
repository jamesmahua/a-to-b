import { useEffect, useState, type ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '@repo/firebase'
import { formatRand, type Fulfilment } from '@repo/types'
import { AppText, Button, Card, Notice, Screen, Stack, TextField, theme } from '@repo/ui'
import { FulfilmentPicker } from '../../components/FulfilmentPicker'
import { SuburbSheet } from '../../components/SuburbSheet'
import { Row, StoreOrderCard } from '../../components/StoreOrderCard'
import { TopBar, TopBarButton } from '../../components/TopBar'
import { useCart } from '../../lib/cart'
import { checkBasket, placeBasket, type BasketCheck, type StoreChoice } from '../../lib/checkout'
import { ASAP, defaultFulfilment, resolvePickup, storeOptions, type PickupChoice, type StoreOptions } from '../../lib/fulfilment'
import { useNow } from '../../lib/now'
import { usePricing } from '../../lib/pricing'
import { useSuburb } from '../../lib/suburb'
import { priceCart } from '../../lib/totals'

/**
 * Checkout (needs login: it's inside the (app) folder).
 * 1. Re-check the cart against Firestore  2. Per store: delivery or collection
 *    (v0.15.0), and a pickup time  3. Delivery address (only if something is
 *    delivered)  4. Totals  5. Demo payment.
 */
export default function Checkout() {
  const router = useRouter()
  const { profile } = useAuth()
  const cart = useCart()
  const { config } = usePricing()
  const { suburb } = useSuburb()
  const now = useNow()
  // Each store's delivery/collection choice and pickup time (v0.15.0). Missing = the default.
  const [choices, setChoices] = useState<Record<string, { fulfilment?: Fulfilment; pickup: PickupChoice }>>({})

  const [check, setCheck] = useState<BasketCheck | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [notices, setNotices] = useState<string[]>([])
  const [attempt, setAttempt] = useState(0)

  const [line1, setLine1] = useState('')
  const [line2, setLine2] = useState('')
  const [instructions, setInstructions] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [placing, setPlacing] = useState(false)
  // Set once orders are placed, so the now-empty cart doesn't flash "Your cart is empty" before we move on.
  const [done, setDone] = useState(false)
  const [placeErrors, setPlaceErrors] = useState<string[]>([])
  const [pickingSuburb, setPickingSuburb] = useState(false)

  // Step 1: re-check stores and products. Runs on open, when the suburb changes, or on "Try again".
  useEffect(() => {
    if (!cart.loaded || !suburb || cart.groups.length === 0) return
    let cancelled = false
    setCheck(null)
    setCheckError(null)
    checkBasket(cart.groups, suburb, new Date())
      .then((result) => {
        if (cancelled) return
        // Fix the cart first (new prices, sold-out items out), then show what changed.
        for (const fix of result.fixes) {
          if (fix.kind === 'remove') cart.removeLine(fix.storeId, fix.productId)
          else cart.updateLine(fix.storeId, fix.productId, { basePriceCents: fix.basePriceCents })
        }
        setNotices(result.fixes.map((f) => f.message))
        setCheck(result)
      })
      .catch(() => !cancelled && setCheckError('We couldn’t check your cart. Check your connection and try again.'))
    return () => {
      cancelled = true
    }
    // Deliberately not re-run on every cart change: the fixes above change the cart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.loaded, suburb?.id, attempt])

  // ── Early states ──
  if (cart.loaded && cart.groups.length === 0 && !placing && !done && placeErrors.length === 0) {
    return (
      <Shell>
        {notices.map((n) => (
          <Notice key={n}>{n}</Notice>
        ))}
        <Card>
          <AppText variant="heading">Your cart is empty</AppText>
          <Button label="Browse stores" onPress={() => router.replace('/')} />
        </Card>
      </Shell>
    )
  }
  if (done) {
    return (
      <Shell>
        <ActivityIndicator color={theme.color.textStrong} />
      </Shell>
    )
  }
  if (!suburb) {
    return (
      <Shell>
        <Card>
          <AppText variant="heading">Where should we deliver?</AppText>
          <Button label="Choose suburb" onPress={() => setPickingSuburb(true)} />
        </Card>
        <SuburbSheet visible={pickingSuburb} onClose={() => setPickingSuburb(false)} />
      </Shell>
    )
  }
  if (checkError) {
    return (
      <Shell>
        <Notice tone="danger">{checkError}</Notice>
        <Button label="Try again" onPress={() => setAttempt((n) => n + 1)} />
      </Shell>
    )
  }
  if (!check || !config || !profile) {
    return (
      <Shell>
        <ActivityIndicator color={theme.color.textStrong} />
        <AppText center variant="small">
          Checking prices and stock…
        </AppText>
      </Shell>
    )
  }

  // ── Main state ──
  // Each store's options right now (they move on with the clock: slots pass, last pickup comes).
  const optionsFor: Record<string, StoreOptions> = {}
  const fulfilmentFor: Record<string, Fulfilment | null> = {}
  for (const g of cart.groups) {
    const store = check.stores[g.store.id]?.store
    if (!store) continue
    const options = storeOptions(store, suburb, now)
    const chosen = choices[g.store.id]?.fulfilment
    const allowed = chosen && (chosen === 'delivery' ? options.delivery.ok : options.collection.ok)
    optionsFor[g.store.id] = options
    fulfilmentFor[g.store.id] = allowed ? chosen : defaultFulfilment(options)
  }
  // The pickup chosen, if its slot still exists; otherwise back to "as soon as possible".
  const pickupFor = (storeId: string): PickupChoice => {
    const p = choices[storeId]?.pickup ?? ASAP
    const c = optionsFor[storeId]?.collection
    if (p.mode === 'scheduled' && !(c?.ok && c.slots.some((s) => s.getTime() === p.slotMs))) return ASAP
    return p
  }

  // Only stores with no problem (and an option still open) can be ordered. The rest stay in the cart.
  const orderable = cart.groups.filter(
    (g) => check.stores[g.store.id] && !check.stores[g.store.id]!.problem && fulfilmentFor[g.store.id],
  )
  const problems = cart.groups
    .map((g) => {
      const c = check.stores[g.store.id]
      if (c?.problem) return c.problem
      if (c?.store && !fulfilmentFor[g.store.id]) return `${c.store.name} can’t take orders for delivery or collection right now.`
      return null
    })
    .filter((p): p is string => !!p)
  const { priced, grandTotalCents } = priceCart(orderable, config, (g) => fulfilmentFor[g.store.id] ?? 'delivery')
  const anyDelivery = priced.some((p) => p.fulfilment === 'delivery')

  const setChoice = (storeId: string, change: { fulfilment?: Fulfilment; pickup?: PickupChoice }) =>
    setChoices((prev) => ({
      ...prev,
      [storeId]: {
        fulfilment: change.fulfilment ?? prev[storeId]?.fulfilment,
        pickup: change.pickup ?? prev[storeId]?.pickup ?? ASAP,
      },
    }))

  async function handlePay() {
    if (!profile || !suburb || !check || !config) return
    setFormError(null)
    setPlaceErrors([])
    if (anyDelivery && line1.trim().length < 3) {
      setFormError('Please enter your street address, e.g. 22 Pretoria Rd.')
      return
    }
    // Check every pickup time again at the moment of paying: slots pass while people decide.
    const payNow = new Date()
    const storeChoices: Record<string, StoreChoice> = {}
    const pickupProblems: string[] = []
    for (const { group, fulfilment } of priced) {
      if (fulfilment === 'delivery') {
        storeChoices[group.store.id] = { fulfilment: 'delivery' }
        continue
      }
      const store = check.stores[group.store.id]!.store!
      const resolved = resolvePickup(store, pickupFor(group.store.id), payNow)
      if (resolved.ok) storeChoices[group.store.id] = { fulfilment: 'collection', pickup: resolved.pickup }
      else pickupProblems.push(resolved.problem)
    }
    if (pickupProblems.length > 0) {
      setPlaceErrors(pickupProblems)
      return
    }
    setPlacing(true)
    try {
      const { basketId, results } = await placeBasket({
        groups: orderable,
        stores: check.stores,
        customer: { uid: profile.uid, firstName: profile.firstName },
        choices: storeChoices,
        deliveryAddress: anyDelivery
          ? { line1: line1.trim(), line2: line2.trim() || null, suburbId: suburb.id, suburbName: suburb.name }
          : null,
        deliveryInstructions: instructions.trim() || null,
        pricingVersion: config.version,
      })
      // Take the stores that worked out of the cart; failed ones stay so they can try again.
      for (const r of results) if (r.orderId) cart.removeStore(r.storeId)
      const failed = results.filter((r) => r.error).map((r) => r.error!)
      if (results.some((r) => r.orderId)) {
        setDone(true)
        router.replace(`/orders/${basketId}`)
      } else {
        setPlaceErrors(failed.length ? failed : ['Nothing could be ordered. Please try again.'])
      }
    } finally {
      setPlacing(false)
    }
  }

  return (
    <Shell>
      {notices.map((n) => (
        <Notice key={n}>{n}</Notice>
      ))}
      {problems.map((p) => (
        <Notice key={p} tone="danger">
          {p} Its items stay in your cart for later.
        </Notice>
      ))}
      {placeErrors.map((p) => (
        <Notice key={p} tone="danger">
          {p}
        </Notice>
      ))}

      {priced.map(({ group, pricing, fulfilment }) => {
        const store = check.stores[group.store.id]!.store!
        return (
          <StoreOrderCard key={group.store.id} group={group} pricing={pricing} fulfilment={fulfilment}>
            <FulfilmentPicker
              store={store}
              options={optionsFor[group.store.id]!}
              fulfilment={fulfilment}
              onFulfilment={(f) => setChoice(group.store.id, { fulfilment: f })}
              pickup={pickupFor(group.store.id)}
              onPickup={(p) => setChoice(group.store.id, { pickup: p })}
              suburbName={suburb.name}
            />
          </StoreOrderCard>
        )
      })}

      {anyDelivery ? (
        <Card>
          <AppText variant="heading">Deliver to</AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <AppText style={{ flex: 1 }}>{suburb.name}</AppText>
            <TopBarButton label="Change" accessibilityLabel="Change suburb" onPress={() => setPickingSuburb(true)} />
          </View>
          <TextField label="Street address" placeholder="e.g. 22 Pretoria Rd" value={line1} onChangeText={setLine1} autoComplete="street-address" error={formError} />
          <TextField label="Complex, unit or building (optional)" value={line2} onChangeText={setLine2} />
          <TextField
            label="Notes for the driver (optional)"
            placeholder="e.g. Blue gate, ring twice"
            value={instructions}
            onChangeText={setInstructions}
            maxLength={200}
          />
        </Card>
      ) : priced.length > 0 ? (
        <Notice>You’re collecting, so we don’t need your address. Your collection code shows once you’ve paid.</Notice>
      ) : null}

      {priced.length > 0 ? (
        <Stack gap={3}>
          {priced.length > 1 ? (
            <Card>
              <Row label="Total to pay" value={grandTotalCents} strong />
            </Card>
          ) : null}
          <Notice>Demo payment: no money changes hands. Real payments (Peach Payments) come later.</Notice>
          <Button label={`Pay ${formatRand(grandTotalCents)} (demo)`} onPress={handlePay} loading={placing} />
        </Stack>
      ) : (
        <Button label="Back to cart" variant="secondary" onPress={() => router.replace('/cart')} />
      )}
      <SuburbSheet visible={pickingSuburb} onClose={() => setPickingSuburb(false)} />
    </Shell>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <View style={{ flex: 1 }}>
      <TopBar back title="Checkout" />
      <Screen>{children}</Screen>
    </View>
  )
}
