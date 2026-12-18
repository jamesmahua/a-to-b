/**
 * Pricing settings screen logic (spec §10.5 step 5, v0.13.0), free of React and
 * Firebase so it can be unit tested (pricing.test.ts).
 */
import {
  PRICING_FIELDS,
  type Fulfilment,
  SAMPLE_BASKET_CENTS,
  calculateOrderPricing,
  formatRand,
  isPercentField,
  pricingChanges,
  type PricingField,
  type PricingHistoryEntry,
  type PricingValues,
} from '@repo/types'

export type PricingForm = Record<PricingField, string>

/** What the input box shows: "12" or "12.5" for percentages, "15" or "15.50" for rands. */
export function toInput(field: PricingField, value: number): string {
  if (isPercentField(field)) {
    const pct = value / 100
    return Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/0+$/, '')
  }
  return value % 100 === 0 ? String(value / 100) : (value / 100).toFixed(2)
}

export const formFrom = (values: PricingValues): PricingForm =>
  Object.fromEntries(PRICING_FIELDS.map((f) => [f, toInput(f, values[f])])) as PricingForm

/**
 * Reads what was typed: "12", "12.5", "12,5", "R15", "15.50", "50%". Percentages
 * to basis points, rands to cents; up to 2 decimals. null if it isn't a number.
 */
export function parseInput(field: PricingField, text: string): number | null {
  const clean = text.trim().replace(/^R/i, '').replace(/%$/, '').replace(',', '.').trim()
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null
  return Math.round(Number(clean) * 100)
}

/** The form as numbers, or which fields couldn't be read. */
export function readForm(form: PricingForm): { values: PricingValues } | { unreadable: PricingField[] } {
  const unreadable: PricingField[] = []
  const values = {} as PricingValues
  for (const f of PRICING_FIELDS) {
    const v = parseInput(f, form[f])
    if (v === null) unreadable.push(f)
    else values[f] = v
  }
  return unreadable.length > 0 ? { unreadable } : { values }
}

export interface SampleRow {
  label: string
  before: string
  after: string
  changed: boolean
}

/**
 * A R150 order (one item, store prices) priced with the current and the new
 * values, as a delivery or (v0.15.0) a collection order. Collection orders have
 * no driver, so that row is left out.
 */
export function sampleRows(before: PricingValues, after: PricingValues, fulfilment: Fulfilment = 'delivery'): SampleRow[] {
  const line = [{ basePriceCents: SAMPLE_BASKET_CENTS, quantity: 1 }]
  const a = calculateOrderPricing(line, { version: 0, ...before }, 0, fulfilment)
  const b = calculateOrderPricing(line, { version: 0, ...after }, 0, fulfilment)
  const rows: [string, number, number][] = [
    ['Customer pays', a.totalCents, b.totalCents],
    ['Store receives', a.storePayoutCents, b.storePayoutCents],
    ...(fulfilment === 'delivery' ? [['Driver receives', a.driverPayoutCents, b.driverPayoutCents] as [string, number, number]] : []),
    ['K&K keeps', a.platformRevenueCents, b.platformRevenueCents],
  ]
  return rows.map(([label, x, y]) => ({ label, before: formatRand(x), after: formatRand(y), changed: x !== y }))
}

/** History lines: what each version changed compared with the one before it. */
export function historyLines(entries: PricingHistoryEntry[]): { version: number; by: string; at: PricingHistoryEntry['changedAt']; changes: string[] }[] {
  const sorted = [...entries].sort((a, b) => b.version - a.version)
  return sorted.map((e, i) => {
    const previous = sorted[i + 1]
    return {
      version: e.version,
      by: e.changedByName,
      at: e.changedAt,
      changes: previous ? pricingChanges(previous, e) : ['First saved version'],
    }
  })
}

/** Plain-language save errors. */
export function pricingSaveError(error: unknown): string {
  const e = error as { problem?: string; code?: string } | null
  if (e?.problem === 'changed') return 'Someone else changed the pricing a moment ago. The screen now shows their numbers: check them, then make your change again.'
  if (e?.problem === 'invalid') return 'Some values are outside the allowed range.'
  if (e?.problem === 'missing') return 'Pricing isn’t set up yet. Run the seed script.'
  if (e?.code === 'unavailable' || e?.code === 'failed-precondition') {
    return 'No connection right now. Check your data or Wi-Fi and try again.'
  }
  if (e?.code === 'permission-denied') return 'Only super admins can change pricing. Try logging out and in again.'
  return 'That didn’t save. Please try again.'
}
