import { describe, expect, it } from 'vitest'
import type { Product, StoreCategory } from '@repo/types'
import {
  OTHER_GROUP_ID,
  groupProducts,
  isBigPriceChange,
  needsConfirm,
  parsePriceInput,
  priceInputValue,
  stockSummary,
} from './products'

const product = (id: string, extra: Partial<Product> = {}): Product =>
  ({ id, name: id, categoryId: 'bread', sort: 1, inStock: true, active: true, basePriceCents: 1000, ...extra }) as Product

const categories: StoreCategory[] = [
  { id: 'drinks', name: 'Drinks', sort: 2 },
  { id: 'bread', name: 'Bread', sort: 1 },
  { id: 'empty', name: 'Empty', sort: 3 },
]

describe('groupProducts', () => {
  it('groups by category in the store’s order and skips empty categories', () => {
    const groups = groupProducts(
      [product('Coke', { categoryId: 'drinks' }), product('Brown'), product('White', { sort: 0 })],
      categories,
    )
    expect(groups.map((g) => g.name)).toEqual(['Bread', 'Drinks'])
    expect(groups[0]!.products.map((p) => p.id)).toEqual(['White', 'Brown'])
  })

  it('leaves out hidden products and counts sold-out ones', () => {
    const groups = groupProducts(
      [product('A'), product('B', { inStock: false }), product('C', { active: false, inStock: false })],
      categories,
    )
    expect(groups[0]!.products.map((p) => p.id)).toEqual(['A', 'B'])
    expect(groups[0]!.soldOut).toBe(1)
  })

  it('puts products with a missing category under Other, last', () => {
    const groups = groupProducts([product('Lost', { categoryId: 'deleted' }), product('Brown')], categories)
    expect(groups.map((g) => g.id)).toEqual(['bread', OTHER_GROUP_ID])
  })

  it('summarises stock', () => {
    expect(stockSummary(groupProducts([product('A')], categories))).toBe('1 product')
    expect(stockSummary(groupProducts([product('A'), product('B', { inStock: false })], categories))).toBe(
      '2 products · 1 sold out',
    )
  })
})

describe('parsePriceInput', () => {
  it.each([
    ['25', 2500],
    ['25.9', 2590],
    ['25.99', 2599],
    ['R25,99', 2599],
    [' r 1 250.50 ', 125050],
    ['0.50', 50],
  ])('reads %j as %i cents', (text, cents) => {
    expect(parsePriceInput(text)).toEqual({ ok: true, cents })
  })

  it.each([
    ['', 'Enter a price.'],
    ['abc', 'Use numbers only'],
    ['25.999', 'Use numbers only'],
    ['-5', 'Use numbers only'],
    ['0', 'more than R0'],
    ['10000.01', 'extra zero'],
  ])('refuses %j', (text, message) => {
    const result = parsePriceInput(text)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain(message)
  })

  it('accepts exactly R10 000', () => {
    expect(parsePriceInput('10000')).toEqual({ ok: true, cents: 1_000_000 })
  })

  it('round-trips with priceInputValue', () => {
    expect(priceInputValue(2500)).toBe('25')
    expect(priceInputValue(2599)).toBe('25.99')
    expect(priceInputValue(2505)).toBe('25.05')
    expect(parsePriceInput(priceInputValue(2505))).toEqual({ ok: true, cents: 2505 })
  })
})

describe('trading status', () => {
  it('asks to confirm only when leaving Open', () => {
    expect(needsConfirm('open', 'paused')).toBe(true)
    expect(needsConfirm('open', 'closed')).toBe(true)
    expect(needsConfirm('paused', 'open')).toBe(false)
    expect(needsConfirm('closed', 'paused')).toBe(false)
  })
})

describe('isBigPriceChange', () => {
  it('flags more than double or less than half', () => {
    expect(isBigPriceChange(2299, 50000)).toBe(true) // "500" typed for R5.00
    expect(isBigPriceChange(2299, 500)).toBe(true)
    expect(isBigPriceChange(2000, 4000)).toBe(false) // exactly double is fine
    expect(isBigPriceChange(2000, 1000)).toBe(false) // exactly half is fine
    expect(isBigPriceChange(2299, 2499)).toBe(false)
  })
})
