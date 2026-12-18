import { describe, expect, it } from 'vitest'
import { DEFAULT_PRICING, pricingValuesOf, type PricingHistoryEntry } from '@repo/types'
import { formFrom, historyLines, parseInput, pricingSaveError, readForm, sampleRows, toInput } from './pricing'

describe('pricing form', () => {
  it('shows values the way people type them', () => {
    expect(toInput('markupBps', 1200)).toBe('12')
    expect(toInput('markupBps', 1250)).toBe('12.5')
    expect(toInput('serviceFeeCents', 1500)).toBe('15')
    expect(toInput('serviceFeeCents', 1550)).toBe('15.50')
  })

  it('reads what people type', () => {
    expect(parseInput('markupBps', '12,5')).toBe(1250)
    expect(parseInput('markupBps', '50%')).toBe(5000)
    expect(parseInput('serviceFeeCents', 'R15.50')).toBe(1550)
    expect(parseInput('serviceFeeCents', '')).toBeNull()
    expect(parseInput('serviceFeeCents', '1.555')).toBeNull()
    expect(parseInput('serviceFeeCents', '-5')).toBeNull()
  })

  it('round-trips the defaults and flags unreadable fields', () => {
    expect(readForm(formFrom(DEFAULT_PRICING))).toEqual({
      values: {
        markupBps: 1200,
        serviceFeeCents: 1500,
        deliveryFeeCents: 1500,
        commissionBps: 0,
        driverDeliveryShareBps: 10000,
        collectionMarkupBps: 1200,
        collectionServiceFeeCents: 500,
        collectionCommissionBps: 0,
      },
    })
    expect(readForm({ ...formFrom(DEFAULT_PRICING), deliveryFeeCents: 'abc' })).toEqual({ unreadable: ['deliveryFeeCents'] })
  })
})

describe('sample order and history', () => {
  it('prices a R150 order before and after', () => {
    const rows = sampleRows(DEFAULT_PRICING, { ...DEFAULT_PRICING, serviceFeeCents: 1000 })
    // R150 + 12% = R168, + R15 service + R15 delivery = R198
    expect(rows[0]).toEqual({ label: 'Customer pays', before: 'R198', after: 'R193', changed: true })
    expect(rows[1]!.changed).toBe(false) // store unchanged
    expect(rows[3]).toMatchObject({ label: 'K&K keeps', before: 'R33', after: 'R28' })
  })

  it('describes what each version changed', () => {
    const entry = (version: number, serviceFeeCents: number) =>
      ({ ...DEFAULT_PRICING, version, serviceFeeCents, changedBy: 'a', changedByName: 'Tumi', changedAt: null }) as unknown as PricingHistoryEntry
    const lines = historyLines([entry(2, 1500), entry(3, 1200)])
    expect(lines[0]).toMatchObject({ version: 3, changes: ['Service fee per order: R15 → R12'] })
    expect(lines[1]!.changes).toEqual(['First saved version'])
  })

  it('explains a clash with another admin', () => {
    expect(pricingSaveError({ problem: 'changed' })).toContain('Someone else changed')
  })
})

describe('collection sample (v0.15.0)', () => {
  it('prices a R150 collection order without a driver row', () => {
    const v = pricingValuesOf(DEFAULT_PRICING)
    const rows = sampleRows(v, { ...v, collectionServiceFeeCents: 300 }, 'collection')
    expect(rows.map((r) => r.label)).toEqual(['Customer pays', 'Store receives', 'K&K keeps'])
    expect(rows[0]).toMatchObject({ before: 'R173', after: 'R171', changed: true })
    expect(rows[2]).toMatchObject({ before: 'R23', after: 'R21' })
  })
})
