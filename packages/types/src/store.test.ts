import { describe, expect, it } from 'vitest'
import { VERTICALS } from './common'
import { DEFAULT_STORE_CATEGORIES, MAX_DELIVERY_SUBURBS, STORE_REGISTRATION_FIELDS, makeStoreId } from './store'

/** A fixed "random" sequence, so ids are predictable in tests. */
const seq = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]!
}

describe('makeStoreId', () => {
  it('turns the name into a readable slug plus 4 random characters', () => {
    expect(makeStoreId('Bra Sizwe’s Kitchen', seq(0))).toBe('bra-sizwes-kitchen-aaaa')
    expect(makeStoreId('Café & Co.', seq(0))).toBe('cafe-and-co-aaaa')
    expect(makeStoreId('  KFC — Benoni!! ', seq(0))).toBe('kfc-benoni-aaaa')
  })

  it('falls back to "store" when the name has no letters or digits', () => {
    expect(makeStoreId('!!!', seq(0))).toBe('store-aaaa')
  })

  it('keeps ids short and uses only easy-to-read characters', () => {
    const id = makeStoreId('A very very very long store name that goes on and on forever', seq(0.99, 0.5, 0.1, 0.7))
    expect(id.length).toBeLessThanOrEqual(45)
    expect(id).toMatch(/^[a-z0-9-]+-[a-hj-km-np-z2-9]{4}$/)
    expect(id.endsWith('-')).toBe(false)
  })

  it('gives different ids to the same name', () => {
    const a = makeStoreId('Spaza', Math.random)
    const b = makeStoreId('Spaza', Math.random)
    expect(a.startsWith('spaza-')).toBe(true)
    expect(a === b).toBe(false) // 1 in ~920,000 chance of a clash
  })
})

describe('store registration constants', () => {
  it('has starting categories for every store type, with unique ids', () => {
    for (const v of VERTICALS) {
      const list = DEFAULT_STORE_CATEGORIES[v]
      expect(list.length).toBeGreaterThan(0)
      expect(new Set(list.map((c) => c.id)).size).toBe(list.length)
      expect(list.map((c) => c.sort)).toEqual(list.map((_, i) => i + 1))
    }
  })

  it('limits delivery to 5 suburbs and keeps approval out of the owner’s fields', () => {
    expect(MAX_DELIVERY_SUBURBS).toBe(5)
    expect(STORE_REGISTRATION_FIELDS).not.toContain('approval')
    expect(STORE_REGISTRATION_FIELDS).not.toContain('ownerUid')
    expect(STORE_REGISTRATION_FIELDS).not.toContain('tradingStatus')
  })
})
