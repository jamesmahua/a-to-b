/**
 * Store admin logic for the Open / Paused / Closed switch. The product helpers
 * moved to @repo/types in v0.14.0 (shared with super admin) and are re-exported
 * here so existing imports keep working.
 */
import type { TradingStatus } from '@repo/types'

export {
  MAX_PRICE_CENTS,
  OTHER_GROUP_ID,
  groupProducts,
  isBigPriceChange,
  parsePriceInput,
  priceInputValue,
  stockSummary,
  type PriceParse,
  type ProductGroup,
} from '@repo/types'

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
