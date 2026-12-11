/**
 * Logic for the "Your brand" screen, kept free of React and Firebase so it can
 * be unit-tested (brand.test.ts).
 */
import { create } from 'qrcode/lib/core/qrcode'
import { BRANDING_MAX_QUANTITY, ROLE_APPS } from '@repo/types'
import type { ProductGroup } from './products'

/**
 * Where the live site is. Change it in one place (or set EXPO_PUBLIC_WEB_ORIGIN)
 * when the real domain is connected (spec §13.3).
 */
export const DEFAULT_WEB_ORIGIN = 'https://a-two-b.web.app'

export function webOrigin(): string {
  return (process.env.EXPO_PUBLIC_WEB_ORIGIN || DEFAULT_WEB_ORIGIN).replace(/\/+$/, '')
}

/** The store's page in the customer app, e.g. https://a-two-b.web.app/shop/stores/demo-spaza */
export function customerStoreUrl(storeId: string, origin: string = webOrigin()): string {
  return `${origin.replace(/\/+$/, '')}${ROLE_APPS.customer.webPath}/stores/${encodeURIComponent(storeId)}`
}

/** The same link without "https://", for printing under the QR code. */
export function printableUrl(url: string): string {
  return url.replace(/^https?:\/\//, '')
}

/**
 * The QR code as rows of dark (true) / light (false) squares. Error correction
 * "M" survives a bit of dirt or a crease on a printed poster.
 */
export function qrMatrix(text: string): boolean[][] {
  const { modules } = create(text, { errorCorrectionLevel: 'M' })
  return Array.from({ length: modules.size }, (_, r) =>
    Array.from({ length: modules.size }, (_, c) => Boolean(modules.get(r, c))),
  )
}

/**
 * One QR row as runs of the same colour ([dark?, length]), so a 33×33 code
 * draws as a few hundred blocks instead of 1 089 single squares.
 */
export function rowRuns(row: boolean[]): [boolean, number][] {
  const runs: [boolean, number][] = []
  for (const cell of row) {
    const last = runs[runs.length - 1]
    if (last && last[0] === cell) last[1] += 1
    else runs.push([cell, 1])
  }
  return runs
}

export interface MenuSection {
  name: string
  items: string[]
  more: number
}

/**
 * What fits on the menu mockup: in-stock product names only, NO prices.
 * App prices include the K&K markup and can change, so a printed price would
 * clash with in-store prices and go stale ("See today's prices on K&K").
 */
export function menuSections(groups: ProductGroup[], maxSections = 4, maxItems = 5): { sections: MenuSection[]; moreSections: number } {
  const withStock = groups
    .map((g) => ({ name: g.name, names: g.products.filter((p) => p.inStock).map((p) => p.name) }))
    .filter((g) => g.names.length > 0)
  return {
    sections: withStock.slice(0, maxSections).map((g) => ({
      name: g.name,
      items: g.names.slice(0, maxItems),
      more: Math.max(0, g.names.length - maxItems),
    })),
    moreSections: Math.max(0, withStock.length - maxSections),
  }
}

/** The optional note in the request sheet: trimmed, empty becomes null, max 500 characters. */
export function cleanNote(text: string): string | null {
  const trimmed = text.trim()
  return trimmed ? trimmed.slice(0, 500) : null
}

export function isValidQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= BRANDING_MAX_QUANTITY
}
