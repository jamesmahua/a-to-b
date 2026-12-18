/**
 * The products editor (spec §10.3 step 9, v0.14.0), shared by the store admin
 * and super admin apps. Every write records who made it (`changedBy`) and uses
 * server time; the rules insist on both. Products are never deleted: hiding
 * sets `active: false` so old orders still make sense.
 */
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import {
  productKeywords,
  type Cents,
  type Product,
  type ProductChangedBy,
  type ProductValues,
  type Store,
  type StoreCategory,
} from '@repo/types'
import { productRef, productsCol, storeRef } from './refs'

/** Who is editing: the store's admin, or K&K (super admin). */
export type ProductEditor = ProductChangedBy

const stamp = (by: ProductEditor) => ({
  changedBy: { uid: by.uid, name: by.name, role: by.role },
  updatedAt: serverTimestamp(),
})

const categoryName = (store: Pick<Store, 'categories'>, id: string) =>
  store.categories.find((c) => c.id === id)?.name ?? ''

/** Adds a product to a store. Returns its new id. */
export async function createProduct(
  store: Pick<Store, 'id' | 'vertical' | 'categories'>,
  values: ProductValues,
  sort: number,
  by: ProductEditor,
): Promise<string> {
  const ref = doc(productsCol(store.id))
  await setDoc(ref, {
    storeId: store.id,
    vertical: store.vertical,
    categoryId: values.categoryId,
    name: values.name,
    nameLower: values.name.toLowerCase(),
    keywords: productKeywords(values, categoryName(store, values.categoryId)),
    description: values.description,
    basePriceCents: values.basePriceCents,
    inStock: values.inStock,
    active: true,
    imageUrl: null,
    sort,
    tags: values.tags,
    createdAt: serverTimestamp(),
    ...stamp(by),
  } as unknown as Product)
  return ref.id
}

/** Saves the editor form for an existing product. */
export const updateProduct = (
  store: Pick<Store, 'id' | 'categories'>,
  productId: string,
  values: ProductValues,
  by: ProductEditor,
): Promise<void> =>
  updateDoc(productRef(store.id, productId), {
    categoryId: values.categoryId,
    name: values.name,
    nameLower: values.name.toLowerCase(),
    keywords: productKeywords(values, categoryName(store, values.categoryId)),
    description: values.description,
    basePriceCents: values.basePriceCents,
    inStock: values.inStock,
    tags: values.tags,
    ...stamp(by),
  } as never)

/** Sold out ↔ in stock. Customers see "Out of stock" and can't add it to their cart. */
export const setProductInStock = (storeId: string, productId: string, inStock: boolean, by: ProductEditor): Promise<void> =>
  updateDoc(productRef(storeId, productId), { inStock, ...stamp(by) } as never)

/**
 * The store's own price (no markup), in cents. Orders already placed keep the
 * price saved on them; carts re-check prices at checkout.
 */
export const setProductPrice = (storeId: string, productId: string, basePriceCents: Cents, by: ProductEditor): Promise<void> => {
  if (!Number.isInteger(basePriceCents) || basePriceCents <= 0) {
    return Promise.reject(new Error('Price must be a whole number of cents above zero.'))
  }
  return updateDoc(productRef(storeId, productId), { basePriceCents, ...stamp(by) } as never)
}

/** Hide from customers (`false`) or show again (`true`). Never a delete. */
export const setProductActive = (storeId: string, productId: string, active: boolean, by: ProductEditor): Promise<void> =>
  updateDoc(productRef(storeId, productId), { active, ...stamp(by) } as never)

/** Saves the store's category list (add, rename, remove). */
export const saveStoreCategories = (storeId: string, categories: StoreCategory[]): Promise<void> =>
  updateDoc(storeRef(storeId), { categories, updatedAt: serverTimestamp() } as never)
