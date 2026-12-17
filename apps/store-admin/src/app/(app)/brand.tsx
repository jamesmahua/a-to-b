import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { useAuth, watchStoreBrandingRequests, watchStoreProducts } from '@repo/firebase'
import {
  BRANDING_ITEMS,
  BRANDING_ITEM_LABELS,
  BRANDING_ITEM_SIZES,
  BRANDING_REQUEST_STATUS_LABELS,
  type BrandingItem,
  type BrandingRequest,
  type Product,
} from '@repo/types'
import { AppText, Button, Card, ChipTabs, Notice, Screen, theme } from '@repo/ui'
import { BrandMockup } from '../../components/brand/Mockups'
import { RequestSheet } from '../../components/brand/RequestSheet'
import { StorePreview } from '../../components/brand/StorePreview'
import { RegisterStoreCard } from '../../components/RegisterStoreCard'
import { ScreenHeader } from '../../components/ScreenHeader'
import { customerStoreUrl, menuSections, printableUrl } from '../../lib/brand'
import { useMyStore } from '../../lib/hooks'
import { formatClock } from '../../lib/order-detail'
import { groupProducts } from '../../lib/products'

/** How wide each mockup may get on screen (the screen may be narrower). */
const MAX_WIDTH: Record<BrandingItem, number> = {
  window_poster: 300,
  counter_card: 360,
  menu: 300,
  bag_sticker: 220,
}

/**
 * Your brand: how customers see the store, and the printed marketing kit
 * (poster, counter card, menu, bag sticker) with a QR code to the store's page.
 * URL: /brand
 */
export default function Brand() {
  const { user } = useAuth()
  const myStore = useMyStore()
  const store = myStore.status === 'ready' ? myStore.store : null

  const [products, setProducts] = useState<Product[]>([])
  const [requests, setRequests] = useState<BrandingRequest[] | null>(null)
  const [item, setItem] = useState<BrandingItem>('window_poster')
  const [requesting, setRequesting] = useState<BrandingItem | null>(null)
  const [sent, setSent] = useState<BrandingItem | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [paperWidth, setPaperWidth] = useState(0)

  useEffect(() => {
    if (!store?.id) return
    const stopProducts = watchStoreProducts(store.id, setProducts)
    const stopRequests = watchStoreBrandingRequests(store.id, setRequests, () =>
      setLoadError('We couldn’t load your requests. Check your connection.'),
    )
    return () => {
      stopProducts()
      stopRequests()
    }
  }, [store?.id])

  const menu = useMemo(() => menuSections(groupProducts(products, store?.categories ?? []), 3, 5), [products, store?.categories])

  if (!store) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenHeader title="Your brand" />
        <Screen maxWidth={640}>
          {myStore.status === 'loading' ? <ActivityIndicator color={theme.color.textStrong} /> : null}
          {myStore.status === 'no_store' ? <RegisterStoreCard /> : null}
          {myStore.status === 'error' ? <Notice tone="danger">We couldn’t load your store. Check your connection.</Notice> : null}
        </Screen>
      </View>
    )
  }

  const url = customerStoreUrl(store.id)
  const width = Math.min(MAX_WIDTH[item], paperWidth || MAX_WIDTH[item])

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Your brand" />
      <Screen maxWidth={640}>
        {sent ? (
          <Notice tone="success">
            {BRANDING_ITEM_LABELS[sent]} requested. We’ll contact you with a price before anything is printed.
          </Notice>
        ) : null}

        <Card>
          <AppText variant="heading">How customers see you</AppText>
          <StorePreview store={store} />
        </Card>

        <Card>
          <AppText variant="heading">Your marketing kit</AppText>
          <AppText>
            Printed items with your name and a QR code. Customers who scan it land straight on your store in the
            Klick&Kolleka app, ready to order.
          </AppText>
          <ChipTabs
            accessibilityLabel="Marketing kit items"
            options={BRANDING_ITEMS.map((i) => ({ value: i, label: BRANDING_ITEM_LABELS[i] }))}
            value={item}
            onChange={(i) => setItem(i)}
          />

          <View
            style={{ alignItems: 'center', paddingVertical: theme.space[4], backgroundColor: theme.color.surfaceSunken, borderRadius: theme.radius.md }}
            onLayout={(e) => setPaperWidth(e.nativeEvent.layout.width - theme.space[4] * 2)}
          >
            <BrandMockup item={item} store={store} url={url} width={width} sections={menu.sections} moreSections={menu.moreSections} />
          </View>

          <AppText variant="small" center>
            {BRANDING_ITEM_SIZES[item]}
            {item === 'menu' ? '. Names only: prices are on the app, so the menu never goes out of date.' : ''}
          </AppText>
          <Button
            label={`Request ${BRANDING_ITEM_LABELS[item].toLowerCase()}`}
            onPress={() => {
              setSent(null)
              setRequesting(item)
            }}
          />
          <AppText variant="small" center selectable>
            Your QR code opens {printableUrl(url)}
          </AppText>
        </Card>

        <Card>
          <AppText variant="heading">Your requests</AppText>
          {loadError ? <Notice tone="danger">{loadError}</Notice> : null}
          {requests === null && !loadError ? <ActivityIndicator color={theme.color.textStrong} /> : null}
          {requests && requests.length === 0 ? <AppText variant="small">No requests yet.</AppText> : null}
          {requests?.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', gap: theme.space[3], alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <AppText>
                  {r.quantity} × {BRANDING_ITEM_LABELS[r.item]}
                </AppText>
                <AppText variant="small">
                  {r.createdAt ? formatClock(r.createdAt.toDate()) : 'Sending…'}
                  {r.note ? ` · ${r.note}` : ''}
                </AppText>
                {r.adminNote ? <AppText variant="small">Klick&Kolleka: {r.adminNote}</AppText> : null}
              </View>
              <AppText variant="small" style={{ maxWidth: 160, textAlign: 'right' }}>
                {BRANDING_REQUEST_STATUS_LABELS[r.status]}
              </AppText>
            </View>
          ))}
        </Card>
      </Screen>

      <RequestSheet
        item={requesting}
        storeId={store.id}
        storeName={store.name}
        uid={user?.uid ?? ''}
        onClose={() => setRequesting(null)}
        onSent={(i) => {
          setRequesting(null)
          setSent(i)
        }}
      />
    </View>
  )
}
