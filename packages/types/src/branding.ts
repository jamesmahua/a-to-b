/**
 * Branding kit: printed marketing items a store can request (posters, counter
 * cards, menus, bag stickers), designed with the store's brand and a small
 * Klick&Kolleka mark plus a QR code to the store's page.
 *
 * Collection: brandingRequests/{requestId}
 *   - created by the store's admin (status "requested")
 *   - read by that store's admin and super admin
 *   - status moved on by super admin only (quote, print, deliver)
 * Pricing and fulfilment are still open (spec §12.2); nothing is charged in-app.
 */
import type { TimestampLike } from './common'

export const BRANDING_ITEMS = ['window_poster', 'counter_card', 'menu', 'bag_sticker'] as const
export type BrandingItem = (typeof BRANDING_ITEMS)[number]

export const BRANDING_ITEM_LABELS: Record<BrandingItem, string> = {
  window_poster: 'Window poster',
  counter_card: 'Counter card',
  menu: 'Menu',
  bag_sticker: 'Bag sticker',
}

/** Print size, shown under each mockup. */
export const BRANDING_ITEM_SIZES: Record<BrandingItem, string> = {
  window_poster: 'A4 or A3, for your window or door',
  counter_card: 'A6 stand-up card, for the till',
  menu: 'A4, both sides',
  bag_sticker: 'Round, 60 mm, for bags and boxes',
}

/** Quantities the request sheet offers. The rules accept 1–500. */
export const BRANDING_QUANTITIES = [1, 5, 10, 25, 50] as const
export const BRANDING_MAX_QUANTITY = 500

export const BRANDING_REQUEST_STATUSES = ['requested', 'quoted', 'in_print', 'delivered', 'cancelled'] as const
export type BrandingRequestStatus = (typeof BRANDING_REQUEST_STATUSES)[number]

/** Store-facing wording. */
export const BRANDING_REQUEST_STATUS_LABELS: Record<BrandingRequestStatus, string> = {
  requested: 'Requested: we’ll be in touch',
  quoted: 'Price sent',
  in_print: 'Being printed',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export interface BrandingRequest {
  id: string
  storeId: string
  /** Copied in so super admin's list needs no extra read. */
  storeName: string
  requestedByUid: string
  item: BrandingItem
  quantity: number
  /** Optional note from the store, e.g. "for both shop windows". Max 500 characters. */
  note: string | null
  status: BrandingRequestStatus
  createdAt: TimestampLike
  updatedAt: TimestampLike
}
