import { calculateOrderPricing, type Fulfilment, type OrderPricing, type PricingConfig } from '@repo/types'
import type { CartGroup } from './cart'
import { cartFulfilment } from './fulfilment'

export interface PricedGroup {
  group: CartGroup
  fulfilment: Fulfilment
  pricing: OrderPricing
}

/**
 * Prices every store in the cart with the same function `placeOrder()` uses,
 * so the totals on screen always match what's charged.
 *
 * Each store is its own order (one order = one store, spec §10.4), so each one
 * has its own service and delivery fee. Bundling fees across stores is still an
 * open question (spec §12.2); when it's decided, it changes here and in placeOrder.
 *
 * `fulfilmentFor` (v0.15.0): checkout passes each store's delivery/collection
 * choice; the cart uses delivery, or collection for collection-only stores.
 */
export function priceCart(
  groups: CartGroup[],
  config: PricingConfig,
  fulfilmentFor: (group: CartGroup) => Fulfilment = (g) => cartFulfilment(g.store),
): { priced: PricedGroup[]; grandTotalCents: number } {
  const priced = groups.map((group) => {
    const fulfilment = fulfilmentFor(group)
    return {
      group,
      fulfilment,
      pricing: calculateOrderPricing(
        group.lines.map((l) => ({ basePriceCents: l.basePriceCents, quantity: l.quantity })),
        config,
        0,
        fulfilment,
      ),
    }
  })
  return { priced, grandTotalCents: priced.reduce((sum, p) => sum + p.pricing.totalCents, 0) }
}
