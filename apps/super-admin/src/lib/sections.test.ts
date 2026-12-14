import { describe, expect, it } from 'vitest'
import type { Driver } from '@repo/types'
import { activeSection, adminTitle, arrivalMessage, newArrivals } from './sections'

const d = (uid: string, approval: Driver['approval'] = 'applied') => ({ uid, firstName: uid, approval }) as Driver

describe('section switcher', () => {
  it('knows which section a page belongs to', () => {
    expect(activeSection('/')).toBe('/')
    expect(activeSection('/drivers')).toBe('/drivers')
    expect(activeSection('/drivers/abc123')).toBe('/drivers')
    expect(activeSection('/driversomething')).toBe('/')
  })

  it('puts the waiting count in the browser tab title', () => {
    expect(adminTitle(0)).toBe('K&K Admin')
    expect(adminTitle(2)).toBe('(2) K&K Admin')
  })
})

describe('new application toast', () => {
  it('stays quiet about applications already waiting when the app opens', () => {
    expect(newArrivals(null, [d('Lindiwe')])).toEqual([])
  })

  it('announces only new, waiting applications', () => {
    const known = new Set(['Lindiwe'])
    const arrivals = newArrivals(known, [d('Lindiwe'), d('Sello', 'in_review'), d('Thabo')])
    expect(arrivals.map((a) => a.uid)).toEqual(['Thabo'])
  })

  it('words one or several arrivals', () => {
    expect(arrivalMessage([d('Thabo')])).toBe('New driver application: Thabo')
    expect(arrivalMessage([d('A'), d('B'), d('C')])).toBe('3 new driver applications')
  })
})
