/**
 * Store admin: running the store. Products (sold out, price) and the store's
 * Open / Paused / Closed switch. The security rules already allow exactly these
 * changes for the store's own admin (firestore.rules: stores + products).
 */
import { onSnapshot, serverTimestamp, updateDoc, type Unsubscribe } from 'firebase/firestore'
import type { Cents, Product, TradingStatus } from '@repo/types'
import { productRef, productsCol, storeRef } from './refs'

/**
 * Every product of one store, live, including sold-out ones and (for the owner)
 * hidden ones. A switch flipped on one phone shows on the store's other devices
 * straight away. Small list (a store has tens of products), so no paging.
 */
export const watchStoreProducts = (
  storeId: string,
  onData: (products: Product[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe =>
  onSnapshot(
    productsCol(storeId),
    (snap) => onData(snap.docs.map((d) => d.data())),
    (err) => onError?.(err),
  )

/** Sold out ↔ in stock. Customers see "Out of stock" and can't add it to their cart. */
export const setProductInStock = (storeId: string, productId: string, inStock: boolean): Promise<void> =>
  updateDoc(productRef(storeId, productId), { inStock, updatedAt: serverTimestamp() })

/**
 * The store's own price (no markup), in cents. Orders already placed keep the
 * price saved on them; carts re-check prices at checkout.
 */
export const setProductPrice = (storeId: string, productId: string, basePriceCents: Cents): Promise<void> => {
  if (!Number.isInteger(basePriceCents) || basePriceCents <= 0) {
    return Promise.reject(new Error('Price must be a whole number of cents above zero.'))
  }
  return updateDoc(productRef(storeId, productId), { basePriceCents, updatedAt: serverTimestamp() })
}

/** Open / Paused / Closed. Paused and Closed stop new orders; open orders carry on. */
export const setTradingStatus = (storeId: string, tradingStatus: TradingStatus): Promise<void> =>
  updateDoc(storeRef(storeId), { tradingStatus, updatedAt: serverTimestamp() })
