import type { Cents, TimestampLike, Vertical } from './common'
import type { StoreCategory } from './store'

/**
 * stores/{storeId}/products/{productId}
 *
 * Only the store's own price is stored. What the customer pays is worked out by
 * `getCustomerUnitPrice()` in pricing.ts, so a change to the revenue model never
 * needs a data migration.
 */
export interface Product {
  id: string
  /** Copied from the parent path, so collection-group search results know their store. */
  storeId: string
  /** Copied from the store, so search can filter by vertical. */
  vertical: Vertical
  categoryId: string
  name: string
  /** Lowercase copy of `name`, for prefix search. */
  nameLower: string
  /** Lowercase words from the name and tags, for `array-contains` search. */
  keywords: string[]
  description: string
  /** The store's price per unit, in cents. */
  basePriceCents: Cents
  inStock: boolean
  /** Hidden from customers when false (soft delete). */
  active: boolean
  imageUrl: string | null
  sort: number
  /**
   * Extra search words the store typed, e.g. "kota, bunny" (v0.14.0). Also
   * folded into `keywords`. Missing on older products.
   */
  tags?: string | null
  /** Who last changed it (v0.14.0): the store sees "Changed by K&K" when super admin did. */
  changedBy?: ProductChangedBy | null
  createdAt: TimestampLike
  updatedAt: TimestampLike
}

export interface ProductChangedBy {
  uid: string
  name: string
  role: 'store_admin' | 'super_admin'
}

/** Builds the `keywords` array: lowercase words of 2+ letters, no duplicates. */
export function buildKeywords(...texts: string[]): string[] {
  const words = texts
    .join(' ')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2)
  return [...new Set(words)]
}

// ── Products editor (spec §10.3 step 9, v0.14.0) ─────────────────────────────
// Shared by the store admin and super admin apps. Pure functions, unit tested
// in product-editor.test.ts. Limits are matched in firestore.rules.

export const PRODUCT_NAME_MAX = 80
export const PRODUCT_DESCRIPTION_MAX = 200
export const PRODUCT_TAGS_MAX = 120
export const CATEGORY_NAME_MAX = 40
export const MAX_CATEGORIES = 20

/** Highest price the form accepts: R10 000. Catches a slipped extra zero. */
export const MAX_PRICE_CENTS = 1_000_000

export type PriceParse = { ok: true; cents: Cents } | { ok: false; error: string }

/**
 * Reads what someone types as a price. Accepts "25", "25.9", "25.99",
 * "R25,99" and "1 250". Works in whole cents, never floating-point rands.
 */
export function parsePriceInput(text: string): PriceParse {
  const cleaned = text.trim().replace(/^r/i, '').replace(/\s/g, '').replace(',', '.')
  if (cleaned === '') return { ok: false, error: 'Enter a price.' }
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned)
  if (!match) return { ok: false, error: 'Use numbers only, like 25 or 25.99.' }
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  if (cents <= 0) return { ok: false, error: 'The price must be more than R0.' }
  if (cents > MAX_PRICE_CENTS) return { ok: false, error: 'That’s over R10 000. Check for an extra zero.' }
  return { ok: true, cents }
}

/** Cents → what goes in the price box: "25" or "25.99". */
export function priceInputValue(cents: Cents): string {
  const rands = Math.floor(cents / 100)
  const rest = cents % 100
  return rest === 0 ? `${rands}` : `${rands}.${rest.toString().padStart(2, '0')}`
}

/**
 * More than double or less than half the old price: probably a typo (e.g. "500"
 * meant as R5.00), so the form asks before saving.
 */
export function isBigPriceChange(oldCents: Cents, newCents: Cents): boolean {
  return newCents > oldCents * 2 || newCents * 2 < oldCents
}

export interface ProductGroup {
  id: string
  name: string
  products: Product[]
  soldOut: number
}

/** Id of the catch-all group for products whose category is missing or deleted. */
export const OTHER_GROUP_ID = '__other'

/**
 * Products grouped by the store's categories, in the store's own order
 * (category `sort`, then product `sort`, then name). By default hidden products
 * (`active: false`) are left out; pass `active: false` to group only those.
 * Empty categories are skipped.
 */
export function groupProducts(products: Product[], categories: StoreCategory[], opts: { active?: boolean } = {}): ProductGroup[] {
  const wantActive = opts.active ?? true
  const picked = products
    .filter((p) => p.active === wantActive)
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
  const ordered = [...categories].sort((a, b) => a.sort - b.sort)
  const known = new Set(ordered.map((c) => c.id))
  const groups = ordered.map((c) => makeGroup(c.id, c.name, picked.filter((p) => p.categoryId === c.id)))
  groups.push(makeGroup(OTHER_GROUP_ID, 'Other', picked.filter((p) => !known.has(p.categoryId))))
  return groups.filter((g) => g.products.length > 0)
}

function makeGroup(id: string, name: string, products: Product[]): ProductGroup {
  return { id, name, products, soldOut: products.filter((p) => !p.inStock).length }
}

/** "37 products · 3 sold out" */
export function stockSummary(groups: ProductGroup[]): string {
  const total = groups.reduce((n, g) => n + g.products.length, 0)
  const soldOut = groups.reduce((n, g) => n + g.soldOut, 0)
  const base = `${total} ${total === 1 ? 'product' : 'products'}`
  return soldOut > 0 ? `${base} · ${soldOut} sold out` : base
}

/** What the product form holds while someone types. */
export interface ProductForm {
  name: string
  categoryId: string
  price: string
  description: string
  tags: string
  inStock: boolean
}

export const emptyProductForm = (categoryId = ''): ProductForm => ({
  name: '',
  categoryId,
  price: '',
  description: '',
  tags: '',
  inStock: true,
})

export const productFormFrom = (p: Product): ProductForm => ({
  name: p.name,
  categoryId: p.categoryId,
  price: priceInputValue(p.basePriceCents),
  description: p.description ?? '',
  tags: p.tags ?? '',
  inStock: p.inStock,
})

/** The checked values, ready to save. */
export interface ProductValues {
  name: string
  categoryId: string
  basePriceCents: Cents
  description: string
  tags: string | null
  inStock: boolean
}

export type ProductFormErrors = Partial<Record<keyof ProductForm, string>>

/** Checks the form in plain words. `categories` = the store's current list. */
export function validateProductForm(
  form: ProductForm,
  categories: StoreCategory[],
): { ok: true; values: ProductValues } | { ok: false; errors: ProductFormErrors } {
  const errors: ProductFormErrors = {}
  const name = form.name.trim().replace(/\s+/g, ' ')
  if (!name) errors.name = 'Give the product a name.'
  else if (name.length > PRODUCT_NAME_MAX) errors.name = `Keep the name under ${PRODUCT_NAME_MAX} characters.`
  if (!categories.some((c) => c.id === form.categoryId)) errors.categoryId = 'Pick a category.'
  const price = parsePriceInput(form.price)
  if (!price.ok) errors.price = price.error
  const description = form.description.trim()
  if (description.length > PRODUCT_DESCRIPTION_MAX) {
    errors.description = `Keep the description under ${PRODUCT_DESCRIPTION_MAX} characters.`
  }
  const tags = form.tags.trim()
  if (tags.length > PRODUCT_TAGS_MAX) errors.tags = `Keep search words under ${PRODUCT_TAGS_MAX} characters.`
  if (Object.keys(errors).length > 0 || !price.ok) return { ok: false, errors }
  return {
    ok: true,
    values: { name, categoryId: form.categoryId, basePriceCents: price.cents, description, tags: tags || null, inStock: form.inStock },
  }
}

/** Search words for a product: its name, its category's name and the store's extra words. */
export const productKeywords = (v: Pick<ProductValues, 'name' | 'tags'>, categoryName: string): string[] =>
  buildKeywords(v.name, categoryName, v.tags ?? '').slice(0, 40)

// ── Categories ───────────────────────────────────────────────────────────────

/** A category id from its name: "Hot meals" → "hot-meals", made unique within the store. */
export function categoryIdFor(name: string, existing: StoreCategory[]): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'category'
  const taken = new Set(existing.map((c) => c.id))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}

export type CategoryChange = { ok: true; categories: StoreCategory[]; id: string } | { ok: false; error: string }

function cleanCategoryName(name: string, categories: StoreCategory[], exceptId?: string): string | { error: string } {
  const clean = name.trim().replace(/\s+/g, ' ')
  if (!clean) return { error: 'Give the category a name.' }
  if (clean.length > CATEGORY_NAME_MAX) return { error: `Keep it under ${CATEGORY_NAME_MAX} characters.` }
  if (categories.some((c) => c.id !== exceptId && c.name.toLowerCase() === clean.toLowerCase())) {
    return { error: 'You already have a category with that name.' }
  }
  return clean
}

/** Adds a category at the end. */
export function addCategory(categories: StoreCategory[], name: string): CategoryChange {
  if (categories.length >= MAX_CATEGORIES) return { ok: false, error: `A store can have up to ${MAX_CATEGORIES} categories.` }
  const clean = cleanCategoryName(name, categories)
  if (typeof clean !== 'string') return { ok: false, error: clean.error }
  const id = categoryIdFor(clean, categories)
  const sort = categories.reduce((m, c) => Math.max(m, c.sort), 0) + 1
  return { ok: true, id, categories: [...categories, { id, name: clean, sort }] }
}

/** Renames a category; its products keep their categoryId, so nothing else changes. */
export function renameCategory(categories: StoreCategory[], id: string, name: string): CategoryChange {
  if (!categories.some((c) => c.id === id)) return { ok: false, error: 'That category no longer exists.' }
  const clean = cleanCategoryName(name, categories, id)
  if (typeof clean !== 'string') return { ok: false, error: clean.error }
  return { ok: true, id, categories: categories.map((c) => (c.id === id ? { ...c, name: clean } : c)) }
}

/** Removes a category, only when no product (shown or hidden) uses it. */
export function removeCategory(categories: StoreCategory[], id: string, products: Pick<Product, 'categoryId'>[]): CategoryChange {
  const used = products.filter((p) => p.categoryId === id).length
  if (used > 0) {
    return { ok: false, error: `${used} ${used === 1 ? 'product uses' : 'products use'} this category. Move or hide them first.` }
  }
  return { ok: true, id, categories: categories.filter((c) => c.id !== id) }
}

/** Next `sort` for a new product in a category: after the last one. */
export const nextProductSort = (products: Pick<Product, 'categoryId' | 'sort'>[], categoryId: string): number =>
  products.filter((p) => p.categoryId === categoryId).reduce((m, p) => Math.max(m, p.sort), 0) + 1
