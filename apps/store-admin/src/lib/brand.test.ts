import { describe, expect, it } from 'vitest'
import type { Product } from '@repo/types'
import {
  DEFAULT_WEB_ORIGIN,
  cleanNote,
  customerStoreUrl,
  isValidQuantity,
  menuSections,
  printableUrl,
  qrMatrix,
  rowRuns,
} from './brand'
import type { ProductGroup } from './products'

describe('store links', () => {
  it('points at the store page in the customer app', () => {
    expect(customerStoreUrl('demo-spaza')).toBe(`${DEFAULT_WEB_ORIGIN}/shop/stores/demo-spaza`)
    expect(customerStoreUrl('demo-spaza', 'https://kandk.co.za/')).toBe('https://kandk.co.za/shop/stores/demo-spaza')
    expect(customerStoreUrl('a b')).toMatch(/stores\/a%20b$/)
  })

  it('drops https:// for print', () => {
    expect(printableUrl('https://kandk.co.za/shop/stores/x')).toBe('kandk.co.za/shop/stores/x')
  })
})

describe('QR code', () => {
  it('makes a square grid with the three corner finder patterns', () => {
    const m = qrMatrix(customerStoreUrl('demo-spaza'))
    const n = m.length
    expect(n).toBeGreaterThanOrEqual(21)
    expect(m.every((row) => row.length === n)).toBe(true)
    // Finder patterns: dark corners top-left, top-right, bottom-left; light centre ring.
    for (const [r, c] of [[0, 0], [0, n - 1], [n - 1, 0]] as const) expect(m[r]![c]).toBe(true)
    expect(m[1]![1]).toBe(false)
  })

  it('squashes a row into runs that add back up', () => {
    const row = [true, true, false, true, false, false, false]
    expect(rowRuns(row)).toEqual([[true, 2], [false, 1], [true, 1], [false, 3]])
    expect(rowRuns(row).reduce((n, [, len]) => n + len, 0)).toBe(row.length)
  })
})

describe('menu mockup', () => {
  const p = (name: string, inStock = true) => ({ id: name, name, inStock }) as Product
  const group = (name: string, products: Product[]): ProductGroup => ({ id: name, name, products, soldOut: 0 })

  it('lists in-stock names only, with limits and "more" counts', () => {
    const { sections, moreSections } = menuSections(
      [
        group('Bread', [p('White'), p('Brown', false), p('Rolls')]),
        group('Empty now', [p('Gone', false)]),
        group('Drinks', ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => p(n))),
        group('Snacks', [p('Chips')]),
      ],
      2,
      5,
    )
    expect(sections).toEqual([
      { name: 'Bread', items: ['White', 'Rolls'], more: 0 },
      { name: 'Drinks', items: ['A', 'B', 'C', 'D', 'E'], more: 2 },
    ])
    expect(moreSections).toBe(1)
  })
})

describe('request sheet', () => {
  it('cleans the note', () => {
    expect(cleanNote('   ')).toBeNull()
    expect(cleanNote('  two windows ')).toBe('two windows')
    expect(cleanNote('x'.repeat(600))).toHaveLength(500)
  })

  it('checks the quantity the rules accept', () => {
    expect(isValidQuantity(1)).toBe(true)
    expect(isValidQuantity(500)).toBe(true)
    expect(isValidQuantity(0)).toBe(false)
    expect(isValidQuantity(501)).toBe(false)
    expect(isValidQuantity(2.5)).toBe(false)
  })
})
