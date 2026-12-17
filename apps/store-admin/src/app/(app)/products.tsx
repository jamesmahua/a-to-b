import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { getPricingConfig, watchStoreProducts } from '@repo/firebase'
import type { PricingConfig, Product } from '@repo/types'
import { AppText, Card, ChipTabs, Notice, Screen, theme } from '@repo/ui'
import { PriceSheet } from '../../components/PriceSheet'
import { ProductStockRow } from '../../components/ProductStockRow'
import { RegisterStoreCard } from '../../components/RegisterStoreCard'
import { ScreenHeader } from '../../components/ScreenHeader'
import { useMyStore } from '../../lib/hooks'
import { groupProducts, stockSummary } from '../../lib/products'

/**
 * Products: every product grouped by category, with an In stock / Sold out
 * switch and a tap-to-change price. URL: /products
 */
export default function Products() {
  const myStore = useMyStore()
  const store = myStore.status === 'ready' ? myStore.store : null

  const [products, setProducts] = useState<Product[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [pricing, setPricing] = useState<PricingConfig | null>(null)
  const [category, setCategory] = useState<string>('all')
  const [editing, setEditing] = useState<Product | null>(null)

  useEffect(() => {
    if (!store?.id) return
    return watchStoreProducts(store.id, setProducts, () =>
      setLoadError('We couldn’t load your products. Check your connection.'),
    )
  }, [store?.id])

  // Only for the "customers pay R…" hint in the price sheet; the screen works without it.
  useEffect(() => {
    getPricingConfig().then(setPricing, () => setPricing(null))
  }, [])

  const groups = useMemo(() => groupProducts(products ?? [], store?.categories ?? []), [products, store?.categories])
  const visible = category === 'all' ? groups : groups.filter((g) => g.id === category)

  // If the store edits its categories while this tab is picked, fall back to All.
  useEffect(() => {
    if (category !== 'all' && products && !groups.some((g) => g.id === category)) setCategory('all')
  }, [category, groups, products])

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Products" />
      <Screen maxWidth={640}>
        {myStore.status === 'no_store' ? <RegisterStoreCard /> : null}
        {myStore.status === 'error' || loadError ? (
          <Notice tone="danger">{loadError ?? 'We couldn’t load your store. Check your connection.'}</Notice>
        ) : null}
        {actionError ? <Notice tone="danger">{actionError}</Notice> : null}

        {!products && !loadError && myStore.status !== 'no_store' ? (
          <ActivityIndicator color={theme.color.textStrong} />
        ) : null}

        {products && groups.length === 0 ? (
          <Card>
            <AppText>No products yet. Adding products comes in a later update; for now Klick&Kolleka sets them up for you.</AppText>
          </Card>
        ) : null}

        {groups.length > 0 ? (
          <>
            <AppText variant="small">
              {stockSummary(groups)}. Switch a product off when it runs out; customers see “Out of stock” and can’t
              order it.
            </AppText>
            <ChipTabs
              accessibilityLabel="Product categories"
              options={[
                { value: 'all', label: 'All' },
                ...groups.map((g) => ({ value: g.id, label: g.soldOut > 0 ? `${g.name} (${g.soldOut} out)` : g.name })),
              ]}
              value={category}
              onChange={setCategory}
            />
          </>
        ) : null}

        {visible.map((group) => (
          <Card key={group.id}>
            <AppText variant="heading">{group.name}</AppText>
            <View>
              {group.products.map((product) => (
                <ProductStockRow
                  key={product.id}
                  product={product}
                  onEditPrice={setEditing}
                  onError={setActionError}
                />
              ))}
            </View>
          </Card>
        ))}
      </Screen>

      <PriceSheet product={editing} pricing={pricing} onClose={() => setEditing(null)} />
    </View>
  )
}
