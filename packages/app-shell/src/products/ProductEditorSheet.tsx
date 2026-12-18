import { useEffect, useState } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { createProduct, saveStoreCategories, setProductActive, updateProduct, type ProductEditor } from '@repo/firebase'
import {
  PRODUCT_DESCRIPTION_MAX,
  addCategory,
  emptyProductForm,
  formatRand,
  getCustomerUnitPrice,
  isBigPriceChange,
  nextProductSort,
  parsePriceInput,
  productFormFrom,
  validateProductForm,
  type PricingConfig,
  type Product,
  type ProductForm,
  type Store,
} from '@repo/types'
import { AppText, Button, ChipTabs, Notice, Sheet, TextField, theme } from '@repo/ui'
import { productSaveError } from './errors'

export interface ProductEditorSheetProps {
  /** 'new' to add, a product to edit, null = closed. */
  target: Product | 'new' | null
  store: Store
  /** All the store's products (for sort order). */
  products: Product[]
  pricing: PricingConfig | null
  editor: ProductEditor
  /** Category to start a new product in (the tab the user was on). */
  startCategoryId?: string
  onClose: () => void
}

const NEW_CATEGORY = '__new'

/**
 * Add or edit a product (v0.14.0): name, category (or a new one), the store's
 * price with what customers pay, a short description, search words and in
 * stock. Editing adds **Hide from customers**. No photos until image storage.
 */
export function ProductEditorSheet({ target, store, products, pricing, editor, startCategoryId, onClose }: ProductEditorSheetProps) {
  const editing = target && target !== 'new' ? target : null
  const [form, setForm] = useState<ProductForm>(emptyProductForm())
  const [newCategory, setNewCategory] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmPrice, setConfirmPrice] = useState<number | null>(null)
  const [confirmHide, setConfirmHide] = useState(false)

  const key = target === 'new' ? 'new' : (target?.id ?? null)
  useEffect(() => {
    if (!target) return
    const first = [...store.categories].sort((a, b) => a.sort - b.sort)[0]?.id ?? NEW_CATEGORY
    const start = startCategoryId && store.categories.some((c) => c.id === startCategoryId) ? startCategoryId : first
    setForm(target === 'new' ? emptyProductForm(start) : productFormFrom(target))
    setNewCategory('')
    setTouched(false)
    setError(null)
    setConfirmPrice(null)
    setConfirmHide(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (!target) return null

  const set = (patch: Partial<ProductForm>) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }

  // A new category typed on the form is added to the store first, then used.
  const addingCategory = form.categoryId === NEW_CATEGORY
  const categoryPlan = addingCategory ? addCategory(store.categories, newCategory) : null
  const categories = categoryPlan?.ok ? categoryPlan.categories : store.categories
  const checked = validateProductForm(
    { ...form, categoryId: categoryPlan?.ok ? categoryPlan.id : form.categoryId },
    categories,
  )
  const errors = !checked.ok && touched ? checked.errors : {}
  const categoryError = touched && addingCategory && categoryPlan && !categoryPlan.ok ? categoryPlan.error : null

  const price = parsePriceInput(form.price)
  const bigJump = !!editing && price.ok && isBigPriceChange(editing.basePriceCents, price.cents)

  const save = async () => {
    setTouched(true)
    if (!checked.ok || (addingCategory && !categoryPlan?.ok)) return
    if (bigJump && confirmPrice !== checked.values.basePriceCents) {
      setConfirmPrice(checked.values.basePriceCents)
      return
    }
    setBusy(true)
    setError(null)
    try {
      let current = store
      if (categoryPlan?.ok) {
        await saveStoreCategories(store.id, categoryPlan.categories)
        current = { ...store, categories: categoryPlan.categories }
      }
      if (editing) await updateProduct(current, editing.id, checked.values, editor)
      else await createProduct(current, checked.values, nextProductSort(products, checked.values.categoryId), editor)
      onClose()
    } catch (e) {
      setError(productSaveError(e))
    } finally {
      setBusy(false)
    }
  }

  const hide = async () => {
    if (!editing) return
    if (!confirmHide) return setConfirmHide(true)
    setBusy(true)
    try {
      await setProductActive(store.id, editing.id, false, editor)
      onClose()
    } catch (e) {
      setError(productSaveError(e))
    } finally {
      setBusy(false)
    }
  }

  const ordered = [...store.categories].sort((a, b) => a.sort - b.sort)

  return (
    <Sheet
      visible
      onClose={onClose}
      title={editing ? `Edit ${editing.name}` : 'Add a product'}
      footer={
        <View style={{ gap: theme.space[2] }}>
          <Button
            label={
              bigJump && checked.ok && confirmPrice === checked.values.basePriceCents
                ? `Yes, save ${formatRand(checked.values.basePriceCents)}`
                : editing
                  ? 'Save changes'
                  : 'Add product'
            }
            loading={busy}
            onPress={save}
          />
          {editing ? (
            <Button
              label={confirmHide ? 'Yes, hide it from customers' : 'Hide from customers'}
              variant={confirmHide ? 'danger' : 'ghost'}
              disabled={busy}
              onPress={hide}
            />
          ) : null}
        </View>
      }
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <TextField
        label="Product name"
        value={form.name}
        onChangeText={(t) => set({ name: t })}
        placeholder="e.g. Full house kota"
        error={errors.name ?? null}
      />

      <View style={{ gap: theme.space[2] }}>
        <AppText variant="label">Category</AppText>
        <ChipTabs
          accessibilityLabel="Category"
          wrap
          options={[...ordered.map((c) => ({ value: c.id, label: c.name })), { value: NEW_CATEGORY, label: '+ New category' }]}
          value={form.categoryId}
          onChange={(v) => set({ categoryId: v })}
        />
        {addingCategory ? (
          <TextField
            label="New category name"
            value={newCategory}
            onChangeText={(t) => {
              setNewCategory(t)
              setError(null)
            }}
            placeholder="e.g. Hot meals"
            error={categoryError}
          />
        ) : errors.categoryId ? (
          <AppText variant="small" tone="danger">
            {errors.categoryId}
          </AppText>
        ) : null}
      </View>

      <TextField
        label="Your price (R)"
        value={form.price}
        onChangeText={(t) => {
          set({ price: t })
          setConfirmPrice(null)
        }}
        keyboardType="decimal-pad"
        inputMode="decimal"
        placeholder="e.g. 55 or 55.50"
        error={errors.price ?? null}
        hint={
          price.ok && pricing
            ? `Customers pay ${formatRand(getCustomerUnitPrice(price.cents, pricing))}, including the Klick&Kolleka markup.`
            : 'Your own price, the same as in your store.'
        }
      />
      {bigJump && editing && price.ok && confirmPrice === price.cents ? (
        <Notice tone="info">
          That’s a big change from {formatRand(editing.basePriceCents)}. Is {formatRand(price.cents)} right? Check for a
          missing or extra digit.
        </Notice>
      ) : null}

      <TextField
        label="Short description (optional)"
        value={form.description}
        onChangeText={(t) => set({ description: t })}
        multiline
        placeholder="e.g. Quarter loaf, chips, polony, cheese, egg and atchaar"
        hint={`${form.description.trim().length}/${PRODUCT_DESCRIPTION_MAX}`}
        error={errors.description ?? null}
      />

      <TextField
        label="Extra search words (optional)"
        value={form.tags}
        onChangeText={(t) => set({ tags: t })}
        placeholder="e.g. bunny, quarter"
        hint="Other words customers might search for. The name and category are already searchable."
        error={errors.tags ?? null}
      />

      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <AppText variant="label">In stock</AppText>
          <AppText variant="small">{form.inStock ? 'Customers can order it.' : 'Shows as “Out of stock”.'}</AppText>
        </View>
        <Switch
          accessibilityLabel="In stock"
          value={form.inStock}
          onValueChange={(v) => set({ inStock: v })}
          trackColor={{ false: theme.color.borderStrong, true: theme.color.success }}
        />
      </View>

      <AppText variant="small">
        {editing
          ? 'Orders already placed keep their old details and price. Photos come later.'
          : 'Photos come later. Until then customers see a coloured tile with the product’s initials.'}
      </AppText>
      {confirmHide ? (
        <Notice tone="info">
          Customers won’t see it any more. It moves to Hidden, where you can show it again any time.
        </Notice>
      ) : null}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space[3] },
})
