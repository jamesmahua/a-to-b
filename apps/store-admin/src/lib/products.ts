/**
 * Logic for the Products screen and the Open / Paused / Closed switch, kept free
 * of React and Firebase so it can be unit-tested (products.test.ts).
 */
import type { Cents, Product, StoreCategory, TradingStatus } from '@repo/types'

export interface ProductGroup {
  id: string
  name: string
  products: Product[]
  soldOut: number
}

/** Id of the catch-all group for products whose category is missing or deleted. */
export const OTHER_GROUP_ID = '__other'

/**
 * Active products grouped by the store's categories, in the store's own order
 * (category `sort`, then product `sort`, then name). Hidden products (`active:
 * false`, the soft delete) are left out. Empty categories are skipped.
 */
export function groupProducts(products: Product[], categories: StoreCategory[]): ProductGroup[] {
  const active = products
    .filter((p) => p.active)
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))

  const ordered = [...categories].sort((a, b) => a.sort - b.sort)
  const known = new Set(ordered.map((c) => c.id))
  const groups = ordered.map((c) => makeGroup(c.id, c.name, active.filter((p) => p.categoryId === c.id)))
  groups.push(makeGroup(OTHER_GROUP_ID, 'Other', active.filter((p) => !known.has(p.categoryId))))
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

/** Highest price the form accepts: R10 000. Catches a slipped extra zero. */
export const MAX_PRICE_CENTS = 1_000_000

export type PriceParse = { ok: true; cents: Cents } | { ok: false; error: string }

/**
 * Reads what a store admin types as a price. Accepts "25", "25.9", "25.99",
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

/** What each trading status means, in the store's words. */
export const TRADING_STATUS_HELP: Record<TradingStatus, string> = {
  open: 'Customers can order from you.',
  paused: 'Too busy? New orders stop until you open again. Orders you already have carry on.',
  closed: 'Closed for the day. Customers see you as closed and can’t order.',
}

/** Leaving Open stops new orders, so that's the change worth a confirm step. */
export function needsConfirm(from: TradingStatus, to: TradingStatus): boolean {
  return from === 'open' && to !== 'open'
}

/**
 * More than double or less than half the old price: probably a typo (e.g. "500"
 * meant as R5.00), so the price sheet asks before saving.
 */
export function isBigPriceChange(oldCents: Cents, newCents: Cents): boolean {
  return newCents > oldCents * 2 || newCents * 2 < oldCents
}
