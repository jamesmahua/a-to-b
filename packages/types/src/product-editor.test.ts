import { describe, expect, it } from 'vitest'
import {
  addCategory,
  categoryIdFor,
  emptyProductForm,
  groupProducts,
  nextProductSort,
  productKeywords,
  removeCategory,
  renameCategory,
  validateProductForm,
  type Product,
} from './product'
import type { StoreCategory } from './store'

const cats: StoreCategory[] = [
  { id: 'meals', name: 'Meals', sort: 1 },
  { id: 'drinks', name: 'Drinks', sort: 2 },
]

describe('validateProductForm', () => {
  it('accepts a good product and tidies it', () => {
    const r = validateProductForm(
      { ...emptyProductForm('meals'), name: '  Full  house kota ', price: 'R55,50', tags: ' bunny ' },
      cats,
    )
    expect(r).toEqual({
      ok: true,
      values: { name: 'Full house kota', categoryId: 'meals', basePriceCents: 5550, description: '', tags: 'bunny', inStock: true },
    })
  })

  it('explains every problem in plain words', () => {
    const r = validateProductForm(
      { ...emptyProductForm('gone'), name: '', price: '0', description: 'x'.repeat(201), tags: 'y'.repeat(121) },
      cats,
    )
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(['categoryId', 'description', 'name', 'price', 'tags'])
      expect(r.errors.price).toBe('The price must be more than R0.')
    }
  })
})

describe('categories', () => {
  it('makes unique ids from names', () => {
    expect(categoryIdFor('Hot meals & sides', cats)).toBe('hot-meals-and-sides')
    expect(categoryIdFor('Meals', cats)).toBe('meals-2')
    expect(categoryIdFor('!!!', cats)).toBe('category')
  })

  it('adds, renames and removes only empty categories', () => {
    const added = addCategory(cats, 'Desserts')
    expect(added).toMatchObject({ ok: true, id: 'desserts' })
    if (added.ok) expect(added.categories.at(-1)).toEqual({ id: 'desserts', name: 'Desserts', sort: 3 })
    expect(addCategory(cats, 'meals')).toEqual({ ok: false, error: 'You already have a category with that name.' })
    expect(renameCategory(cats, 'meals', 'Kotas')).toMatchObject({ ok: true })
    expect(renameCategory(cats, 'meals', 'Meals').ok).toBe(true) // same name is fine
    expect(removeCategory(cats, 'drinks', [{ categoryId: 'drinks' }])).toEqual({
      ok: false,
      error: '1 product uses this category. Move or hide them first.',
    })
    expect(removeCategory(cats, 'drinks', [{ categoryId: 'meals' }])).toMatchObject({ ok: true })
  })

  it('stops at 20 categories', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, sort: i }))
    expect(addCategory(many, 'One more').ok).toBe(false)
  })
})

describe('helpers', () => {
  it('puts a new product after the last one in its category', () => {
    expect(nextProductSort([{ categoryId: 'meals', sort: 4 }, { categoryId: 'drinks', sort: 9 }], 'meals')).toBe(5)
    expect(nextProductSort([], 'meals')).toBe(1)
  })

  it('builds search words from the name, category and extra words', () => {
    expect(productKeywords({ name: 'Full house kota', tags: 'bunny chow' }, 'Meals')).toEqual([
      'full',
      'house',
      'kota',
      'meals',
      'bunny',
      'chow',
    ])
  })

  it('groups hidden products separately', () => {
    const p = (id: string, active: boolean) => ({ id, name: id, categoryId: 'meals', sort: 1, inStock: true, active }) as Product
    expect(groupProducts([p('a', true), p('b', false)], cats, { active: false })[0]!.products.map((x) => x.id)).toEqual(['b'])
  })
})
