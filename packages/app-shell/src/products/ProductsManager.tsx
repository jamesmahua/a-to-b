import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { watchPricingConfig, watchStoreProducts, type ProductEditor } from '@repo/firebase'
import { groupProducts, stockSummary, type PricingConfig, type Product, type Store } from '@repo/types'
import { AppText, Button, Card, ChipTabs, Notice, theme } from '@repo/ui'
import { CategoriesSheet } from './CategoriesSheet'
import { PriceSheet } from './PriceSheet'
import { ProductEditorSheet } from './ProductEditorSheet'
import { ProductRow } from './ProductRow'

export interface ProductsManagerProps {
  store: Store
  /** Who is editing: the store's admin, or K&K. Null while the login loads. */
  editor: ProductEditor | null
  viewer: 'store' | 'admin'
}

const HIDDEN = '__hidden'

/**
 * The products editor (spec §10.3 step 9, v0.14.0), shared by the store admin
 * app (/products) and super admin (/stores/:id/products). Every product grouped
 * by category with the sold-out switch and tap-to-change price; **Add product**,
 * tap a name to edit, **Hide from customers**, a **Hidden** tab to show them
 * again, and **Categories** to add, rename and remove empty ones.
 */
export function ProductsManager({ store, editor, viewer }: ProductsManagerProps) {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [pricing, setPricing] = useState<PricingConfig | null>(null)
  const [tab, setTab] = useState<string>('all')
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [priceTarget, setPriceTarget] = useState<Product | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)

  useEffect(
    () =>
      watchStoreProducts(
        store.id,
        (list) => {
          setLoadError(null)
          setProducts(list)
        },
        () => setLoadError('We couldn’t load the products. Check your connection.'),
      ),
    [store.id],
  )
  // Only for "customers pay R…" hints; the screen works without it.
  useEffect(() => watchPricingConfig(setPricing, () => setPricing(null)), [])

  const all = products ?? []
  const groups = useMemo(() => groupProducts(all, store.categories), [all, store.categories])
  const hidden = useMemo(() => groupProducts(all, store.categories, { active: false }), [all, store.categories])
  const hiddenCount = hidden.reduce((n, g) => n + g.products.length, 0)
  const visible = tab === HIDDEN ? hidden : tab === 'all' ? groups : groups.filter((g) => g.id === tab)

  // If the picked tab disappears (category emptied, last hidden product shown), fall back to All.
  useEffect(() => {
    if (!products) return
    if (tab === HIDDEN ? hiddenCount === 0 : tab !== 'all' && !groups.some((g) => g.id === tab)) setTab('all')
  }, [tab, groups, hiddenCount, products])

  // Keep an open sheet on the live product (or close it if the product is gone).
  const liveEditing = editing === 'new' || editing === null ? editing : (all.find((p) => p.id === editing.id) ?? null)
  const livePricing = priceTarget ? (all.find((p) => p.id === priceTarget.id) ?? null) : null

  if (!products && !loadError) return <ActivityIndicator color={theme.color.textStrong} />

  const owner = viewer === 'store'

  return (
    <View style={{ gap: theme.space[4] }}>
      {loadError ? <Notice tone="danger">{loadError}</Notice> : null}
      {actionError ? <Notice tone="danger">{actionError}</Notice> : null}

      <View style={{ gap: theme.space[2] }}>
        <Button label="+ Add product" disabled={!editor} onPress={() => setEditing('new')} />
        <Button label="Categories" variant="secondary" onPress={() => setCategoriesOpen(true)} />
      </View>

      {products && groups.length === 0 && hiddenCount === 0 ? (
        <Card>
          <AppText variant="heading">{owner ? 'Add your first products' : 'No products yet'}</AppText>
          <AppText>
            {owner
              ? 'Start with your best sellers: a short menu is easier for customers and for you. Add a name, a category and your price; you can change them any time.'
              : `${store.name} has no products yet. You can add them here for the store; they'll see "Changed by K&K" on each one.`}
          </AppText>
        </Card>
      ) : null}

      {groups.length > 0 || hiddenCount > 0 ? (
        <>
          <AppText variant="small">
            {stockSummary(groups)}
            {hiddenCount > 0 ? ` · ${hiddenCount} hidden` : ''}. Tap a name to edit it. Switch a product off when it runs
            out; customers see “Out of stock”.
          </AppText>
          <ChipTabs
            accessibilityLabel="Product categories"
          wrap
            options={[
              { value: 'all', label: 'All' },
              ...groups.map((g) => ({ value: g.id, label: g.soldOut > 0 ? `${g.name} (${g.soldOut} out)` : g.name })),
              ...(hiddenCount > 0 ? [{ value: HIDDEN, label: `Hidden (${hiddenCount})` }] : []),
            ]}
            value={tab}
            onChange={setTab}
          />
        </>
      ) : null}

      {tab === HIDDEN ? (
        <AppText variant="small">Customers can’t see these. Show one again to put it back on your menu.</AppText>
      ) : null}

      {editor
        ? visible.map((group) => (
            <Card key={group.id}>
              <AppText variant="heading">{group.name}</AppText>
              <View>
                {group.products.map((product) => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    editor={editor}
                    viewer={viewer}
                    onEdit={setEditing}
                    onEditPrice={setPriceTarget}
                    onError={setActionError}
                  />
                ))}
              </View>
            </Card>
          ))
        : null}

      {editor ? (
        <>
          <ProductEditorSheet
            target={liveEditing}
            store={store}
            products={all}
            pricing={pricing}
            editor={editor}
            startCategoryId={tab !== 'all' && tab !== HIDDEN ? tab : undefined}
            onClose={() => setEditing(null)}
          />
          <PriceSheet product={livePricing} pricing={pricing} editor={editor} onClose={() => setPriceTarget(null)} />
        </>
      ) : null}
      <CategoriesSheet visible={categoriesOpen} store={store} products={all} onClose={() => setCategoriesOpen(false)} />
    </View>
  )
}
