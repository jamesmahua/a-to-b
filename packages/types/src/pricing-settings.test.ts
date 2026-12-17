import { describe, expect, it } from 'vitest'
import { DEFAULT_PRICING, formatPricingValue, pricingChanges, pricingProblems } from './pricing'

describe('pricing settings', () => {
  it('formats percentages and rands', () => {
    expect(formatPricingValue('markupBps', 1200)).toBe('12%')
    expect(formatPricingValue('markupBps', 1250)).toBe('12.5%')
    expect(formatPricingValue('serviceFeeCents', 1500)).toBe('R15')
  })

  it('accepts the defaults and refuses out-of-range or fractional values', () => {
    expect(pricingProblems(DEFAULT_PRICING)).toEqual({})
    const bad = pricingProblems({ ...DEFAULT_PRICING, markupBps: 6000, deliveryFeeCents: -1, serviceFeeCents: 10.5 })
    expect(Object.keys(bad).sort()).toEqual(['deliveryFeeCents', 'markupBps', 'serviceFeeCents'])
    expect(bad.markupBps).toBe('Use 0% to 50%.')
  })

  it('lists what changed', () => {
    expect(pricingChanges(DEFAULT_PRICING, { ...DEFAULT_PRICING, serviceFeeCents: 1200 })).toEqual([
      'Service fee per order: R15 → R12',
    ])
    expect(pricingChanges(DEFAULT_PRICING, DEFAULT_PRICING)).toEqual([])
  })
})
