import type { Cents, TimestampLike } from './common'
import type { Fulfilment } from './order'

/**
 * config/pricing
 *
 * Every number in the revenue model lives here. Changing who pays (customer fees vs
 * vendor commission, spec §12.1) means editing this document, not the schema.
 *
 * "bps" = basis points: 1200 bps = 12%.
 */
export interface PricingConfig {
  /** Bumped on every change. Orders record the version they were priced with. */
  version: number
  /** Added to each product's store price. 1200 = 12%. */
  markupBps: number
  /** Flat fee per order. */
  serviceFeeCents: Cents
  /** Flat delivery fee per order (one per store in v1). */
  deliveryFeeCents: Cents
  /** Taken from the store's share. 0 = customer-paid model only. */
  commissionBps: number
  /** Share of the delivery fee paid to the driver. 10000 = all of it. */
  driverDeliveryShareBps: number
  /**
   * Collection orders (v0.15.0): their own markup, service fee and commission;
   * no delivery fee and no driver. Missing on pricing saved before v0.15.0:
   * `pricingValuesOf()` fills in the defaults.
   */
  collectionMarkupBps?: number
  collectionServiceFeeCents?: Cents
  collectionCommissionBps?: number
  updatedAt: TimestampLike
  /** Super admin who saved this version (v0.13.0). Missing on the seeded first version. */
  updatedBy?: string | null
  updatedByName?: string | null
}

/**
 * Spec §3 defaults: ~12% markup, R15 service, R15 delivery, no commission.
 * Collection orders (v0.15.0): the same markup, a R5 service fee, no commission.
 */
export const DEFAULT_PRICING: Omit<PricingConfig, 'updatedAt'> & PricingValues = {
  version: 1,
  markupBps: 1200,
  serviceFeeCents: 1500,
  deliveryFeeCents: 1500,
  commissionBps: 0,
  driverDeliveryShareBps: 10000,
  collectionMarkupBps: 1200,
  collectionServiceFeeCents: 500,
  collectionCommissionBps: 0,
}

/** The rates one order is priced with: delivery or collection. */
export interface OrderRates {
  version: number
  markupBps: number
  serviceFeeCents: Cents
  deliveryFeeCents: Cents
  commissionBps: number
  driverDeliveryShareBps: number
}

/** Picks the delivery or collection rates from the pricing doc (collection: no delivery fee, no driver). */
export function ratesFor(config: Omit<PricingConfig, 'updatedAt'>, fulfilment: Fulfilment = 'delivery'): OrderRates {
  if (fulfilment === 'delivery') {
    return {
      version: config.version,
      markupBps: config.markupBps,
      serviceFeeCents: config.serviceFeeCents,
      deliveryFeeCents: config.deliveryFeeCents,
      commissionBps: config.commissionBps,
      driverDeliveryShareBps: config.driverDeliveryShareBps,
    }
  }
  const v = pricingValuesOf(config)
  return {
    version: config.version,
    markupBps: v.collectionMarkupBps,
    serviceFeeCents: v.collectionServiceFeeCents,
    deliveryFeeCents: 0,
    commissionBps: v.collectionCommissionBps,
    driverDeliveryShareBps: 0,
  }
}

/** The full money breakdown saved on every order. Old orders keep the prices they were charged. */
export interface OrderPricing {
  pricingVersion: number
  /** Sum of the store's prices (what the store charges). */
  storeSubtotalCents: Cents
  /** Sum of customer prices (store price + markup). */
  subtotalCents: Cents
  markupCents: Cents
  serviceFeeCents: Cents
  deliveryFeeCents: Cents
  tipCents: Cents
  /** What the customer pays: subtotal + service + delivery + tip. */
  totalCents: Cents
  commissionCents: Cents
  /** What the store receives: store subtotal − commission. */
  storePayoutCents: Cents
  /** What the driver receives: their share of delivery + the whole tip. */
  driverPayoutCents: Cents
  /** What K&K keeps: total − store payout − driver payout. */
  platformRevenueCents: Cents
}

const applyBps = (amount: Cents, bps: number): Cents => Math.round((amount * bps) / 10000)

/** What the customer pays for one unit. Markup is applied per unit, so price × qty always matches the line total shown. */
export function getCustomerUnitPrice(basePriceCents: Cents, config: Pick<PricingConfig, 'markupBps'>): Cents {
  return basePriceCents + applyBps(basePriceCents, config.markupBps)
}

export interface PricingLineInput {
  basePriceCents: Cents
  quantity: number
}

/** The customer's unit price for delivery or collection (the markups can differ, v0.15.0). */
export const customerUnitPriceFor = (
  basePriceCents: Cents,
  config: Omit<PricingConfig, 'updatedAt'>,
  fulfilment: Fulfilment = 'delivery',
): Cents => getCustomerUnitPrice(basePriceCents, ratesFor(config, fulfilment))

/**
 * Works out the full money breakdown for one store's order. Pure function: same inputs, same answer.
 * Collection orders (v0.15.0): collection markup and service fee, no delivery fee, no tip, no driver pay.
 */
export function calculateOrderPricing(
  lines: PricingLineInput[],
  pricing: Omit<PricingConfig, 'updatedAt'>,
  tipCents: Cents = 0,
  fulfilment: Fulfilment = 'delivery',
): OrderPricing {
  if (fulfilment === 'collection' && tipCents !== 0) throw new Error('Collection orders have no tip (no driver).')
  const config = ratesFor(pricing, fulfilment)
  let storeSubtotalCents = 0
  let subtotalCents = 0
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new Error(`Invalid quantity: ${line.quantity}`)
    }
    storeSubtotalCents += line.basePriceCents * line.quantity
    subtotalCents += getCustomerUnitPrice(line.basePriceCents, config) * line.quantity
  }
  const markupCents = subtotalCents - storeSubtotalCents
  const { serviceFeeCents, deliveryFeeCents } = config
  const totalCents = subtotalCents + serviceFeeCents + deliveryFeeCents + tipCents
  const commissionCents = applyBps(storeSubtotalCents, config.commissionBps)
  const storePayoutCents = storeSubtotalCents - commissionCents
  const driverPayoutCents = applyBps(deliveryFeeCents, config.driverDeliveryShareBps) + tipCents
  const platformRevenueCents = totalCents - storePayoutCents - driverPayoutCents

  return {
    pricingVersion: config.version,
    storeSubtotalCents,
    subtotalCents,
    markupCents,
    serviceFeeCents,
    deliveryFeeCents,
    tipCents,
    totalCents,
    commissionCents,
    storePayoutCents,
    driverPayoutCents,
    platformRevenueCents,
  }
}

/** R89, R129.50, R1 250 — the design system's money format. */
export function formatRand(cents: Cents): string {
  const negative = cents < 0
  const abs = Math.abs(cents)
  const rands = Math.floor(abs / 100)
  const rest = abs % 100
  const randsText = rands.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  const text = rest === 0 ? `R${randsText}` : `R${randsText}.${rest.toString().padStart(2, '0')}`
  return negative ? `-${text}` : text
}

// ── Pricing settings (spec §10.5 step 5, v0.13.0) ────────────────────────────

/** The numbers super admin can edit for delivery orders. */
export const DELIVERY_PRICING_FIELDS = [
  'markupBps',
  'serviceFeeCents',
  'deliveryFeeCents',
  'commissionBps',
  'driverDeliveryShareBps',
] as const
/** …and for collection orders (v0.15.0). */
export const COLLECTION_PRICING_FIELDS = ['collectionMarkupBps', 'collectionServiceFeeCents', 'collectionCommissionBps'] as const
/** Every number super admin can edit. */
export const PRICING_FIELDS = [...DELIVERY_PRICING_FIELDS, ...COLLECTION_PRICING_FIELDS] as const
export type PricingField = (typeof PRICING_FIELDS)[number]
export type PricingValues = Record<PricingField, number>

/** Every rate, with the defaults for any missing on an older pricing doc or history record. */
export function pricingValuesOf(config: Partial<Record<PricingField, number | null>>): PricingValues {
  return Object.fromEntries(
    PRICING_FIELDS.map((f) => [f, typeof config[f] === 'number' ? config[f] : DEFAULT_PRICING[f]]),
  ) as PricingValues
}

/** Allowed ranges (inclusive), matched in firestore.rules: change both together. */
export const PRICING_LIMITS: Record<PricingField, { min: number; max: number }> = {
  markupBps: { min: 0, max: 5000 }, // 0–50%
  serviceFeeCents: { min: 0, max: 10000 }, // R0–R100
  deliveryFeeCents: { min: 0, max: 20000 }, // R0–R200
  commissionBps: { min: 0, max: 5000 }, // 0–50%
  driverDeliveryShareBps: { min: 0, max: 10000 }, // 0–100%
  collectionMarkupBps: { min: 0, max: 5000 }, // 0–50%
  collectionServiceFeeCents: { min: 0, max: 5000 }, // R0–R50
  collectionCommissionBps: { min: 0, max: 5000 }, // 0–50%
}

export const PRICING_FIELD_LABELS: Record<PricingField, string> = {
  markupBps: 'Markup on product prices',
  serviceFeeCents: 'Service fee per order',
  deliveryFeeCents: 'Delivery fee per order',
  commissionBps: 'Commission from the store',
  driverDeliveryShareBps: 'Driver’s share of the delivery fee',
  collectionMarkupBps: 'Collection: markup on product prices',
  collectionServiceFeeCents: 'Collection: service fee per order',
  collectionCommissionBps: 'Collection: commission from the store',
}

/** Shorter labels inside the Collection orders card. */
export const COLLECTION_FIELD_SHORT_LABELS: Record<(typeof COLLECTION_PRICING_FIELDS)[number], string> = {
  collectionMarkupBps: 'Markup on product prices',
  collectionServiceFeeCents: 'Service fee per order',
  collectionCommissionBps: 'Commission from the store',
}

/** Percent fields are stored in basis points; money fields in cents. */
export const isPercentField = (f: PricingField): boolean => f.endsWith('Bps')

/** How a value reads on screen: "12%" or "R15". */
export function formatPricingValue(field: PricingField, value: number): string {
  if (!isPercentField(field)) return formatRand(value)
  const pct = value / 100
  return `${Number.isInteger(pct) ? pct : pct.toFixed(2).replace(/0+$/, '')}%`
}

/** Out-of-range or non-whole values, by field, in plain words. Empty = fine. */
export function pricingProblems(values: PricingValues): Partial<Record<PricingField, string>> {
  const problems: Partial<Record<PricingField, string>> = {}
  for (const f of PRICING_FIELDS) {
    const v = values[f]
    const { min, max } = PRICING_LIMITS[f]
    if (!Number.isInteger(v) || v < min || v > max) {
      problems[f] = `Use ${formatPricingValue(f, min)} to ${formatPricingValue(f, max)}.`
    }
  }
  return problems
}

/**
 * Allowed but worth a second look (shown, never blocking): a collection
 * service fee that isn't lower than the delivery one (decision #68).
 */
export function pricingWarnings(values: PricingValues): Partial<Record<PricingField, string>> {
  const warnings: Partial<Record<PricingField, string>> = {}
  if (values.collectionServiceFeeCents >= values.serviceFeeCents && values.serviceFeeCents > 0) {
    warnings.collectionServiceFeeCents = `Usually lower than the delivery service fee (${formatRand(values.serviceFeeCents)}).`
  }
  return warnings
}

/** "Service fee per order: R15 → R12" for each value that changed. Missing older values count as the defaults. */
export function pricingChanges(beforeIn: Partial<PricingValues>, afterIn: Partial<PricingValues>): string[] {
  const before = pricingValuesOf(beforeIn)
  const after = pricingValuesOf(afterIn)
  return PRICING_FIELDS.filter((f) => before[f] !== after[f]).map(
    (f) => `${PRICING_FIELD_LABELS[f]}: ${formatPricingValue(f, before[f])} → ${formatPricingValue(f, after[f])}`,
  )
}

/** The sample basket the settings screen prices before and after: R150 at store prices, 1 item. */
export const SAMPLE_BASKET_CENTS = 15000

/** One version of the pricing, kept in pricingHistory/{version} so every change can be traced. */
export interface PricingHistoryEntry extends Omit<PricingValues, (typeof COLLECTION_PRICING_FIELDS)[number]> {
  /** Missing on records saved before v0.15.0. */
  collectionMarkupBps?: number
  collectionServiceFeeCents?: Cents
  collectionCommissionBps?: number
  version: number
  changedBy: string
  changedByName: string
  changedAt: TimestampLike
}
