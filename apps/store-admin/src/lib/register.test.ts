import { describe, expect, it } from 'vitest'
import { STORE_VENDOR_TERMS_VERSION, type Store } from '@repo/types'
import {
  copyMondayToAll,
  defaultHours,
  emptyForm,
  suburbsWording,
  formFromStore,
  hoursSummary,
  needsTermsAcceptance,
  formatPhone,
  normalizePhone,
  suburbLabel,
  parseTime,
  toRegistrationInput,
  toggleDeliverySuburb,
  showApprovedWelcome,
  validateRegistration,
  withOwnSuburb,
  type RegisterForm,
} from './register'

const suburbs = ['benoni-central', 'northmead', 'actonville', 'wattville', 'daveyton', 'boksburg'].map((id) => ({
  id,
  name: id.replace(/(^|-)(\w)/g, (_, dash, c) => `${dash ? ' ' : ''}${c.toUpperCase()}`),
}))

const goodForm = (): RegisterForm => ({
  ...emptyForm(),
  name: '  Bra Sizwe’s Kitchen ',
  vertical: 'food',
  description: 'Kotas and chips.',
  phone: '082 123 4567',
  line1: '12 Mia St',
  suburbId: 'actonville',
  deliverySuburbIds: ['actonville', 'wattville'],
  acceptTerms: true,
})

describe('phone numbers', () => {
  it('accepts common SA ways of writing a number', () => {
    expect(normalizePhone('082 123 4567')).toBe('0821234567')
    expect(normalizePhone('(011) 422-1234')).toBe('0114221234')
    expect(normalizePhone('+27 82 123 4567')).toBe('+27821234567')
    expect(normalizePhone('27821234567')).toBe('+27821234567')
  })

  it('refuses numbers that are too short, too long or not SA', () => {
    expect(normalizePhone('082 123')).toBeNull()
    expect(normalizePhone('08212345678')).toBeNull()
    expect(normalizePhone('+44 20 7946 0958')).toBeNull()
    expect(normalizePhone('call me')).toBeNull()
  })
})

describe('times', () => {
  it('reads the ways people type times', () => {
    expect(parseTime('8')).toBe('08:00')
    expect(parseTime('8:00')).toBe('08:00')
    expect(parseTime('17.30')).toBe('17:30')
    expect(parseTime('8h00')).toBe('08:00')
    expect(parseTime('0800')).toBe('08:00')
    expect(parseTime('2200')).toBe('22:00')
  })

  it('refuses impossible times', () => {
    expect(parseTime('25:00')).toBeNull()
    expect(parseTime('8:75')).toBeNull()
    expect(parseTime('morning')).toBeNull()
    expect(parseTime('')).toBeNull()
  })
})

describe('hours helpers', () => {
  it('starts Mon–Sat 08:00–18:00, Sunday closed', () => {
    const h = defaultHours()
    expect(h.mon).toEqual({ open: true, from: '08:00', to: '18:00' })
    expect(h.sun.open).toBe(false)
  })

  it('copies Monday to every day', () => {
    const h = { ...defaultHours(), mon: { open: true, from: '07:00', to: '21:00' } }
    const all = copyMondayToAll(h)
    expect(all.sun).toEqual({ open: true, from: '07:00', to: '21:00' })
    expect(all.wed).toEqual(all.mon)
  })

  it('summarises a week in one line', () => {
    expect(
      hoursSummary({
        mon: { open: '08:00', close: '18:00' },
        tue: { open: '08:00', close: '18:00' },
        wed: { open: '08:00', close: '18:00' },
        thu: { open: '08:00', close: '18:00' },
        fri: { open: '08:00', close: '20:00' },
        sat: { open: '08:00', close: '20:00' },
        sun: null,
      }),
    ).toBe('Mon–Thu 08:00–18:00 · Fri–Sat 08:00–20:00 · Sun closed')
  })
})

describe('delivery suburbs', () => {
  it('allows up to 5', () => {
    let list: string[] = []
    for (const s of suburbs) list = toggleDeliverySuburb(list, s.id)
    expect(list).toHaveLength(5)
    expect(toggleDeliverySuburb(list, 'benoni-central')).toHaveLength(4)
  })

  it('ticks the store’s own suburb for delivery when it’s chosen', () => {
    expect(withOwnSuburb(emptyForm(), 'northmead').deliverySuburbIds).toEqual(['northmead'])
    const full = { ...emptyForm(), deliverySuburbIds: ['a', 'b', 'c', 'd', 'e'] }
    expect(withOwnSuburb(full, 'northmead').deliverySuburbIds).toHaveLength(5)
  })
})

describe('validateRegistration', () => {
  it('passes a complete form', () => {
    expect(validateRegistration(goodForm(), suburbs)).toEqual({})
  })

  it('explains every missing answer', () => {
    const e = validateRegistration(emptyForm(), suburbs)
    expect(Object.keys(e).sort()).toEqual(['acceptTerms', 'deliverySuburbIds', 'line1', 'name', 'phone', 'suburbId', 'vertical'])
  })

  it('checks each open day’s times and needs at least one open day', () => {
    const form = goodForm()
    form.hours.tue = { open: true, from: '18:00', to: '08:00' }
    form.hours.wed = { open: true, from: 'nine', to: '17:00' }
    const e = validateRegistration(form, suburbs)
    expect(e['hours.tue']).toMatch(/after opening/)
    expect(e['hours.wed']).toMatch(/times like/)
    const closed = goodForm()
    for (const d of Object.keys(closed.hours) as (keyof typeof closed.hours)[]) closed.hours[d].open = false
    expect(validateRegistration(closed, suburbs).hours).toMatch(/at least one day/)
  })

  it('doesn’t need the terms again when editing with the current version accepted', () => {
    expect(validateRegistration({ ...goodForm(), acceptTerms: false }, suburbs, false)).toEqual({})
  })
})

describe('toRegistrationInput', () => {
  it('tidies everything for saving', () => {
    const form = goodForm()
    form.hours.wed = { open: true, from: '9', to: '17.30' }
    const input = toRegistrationInput(form, suburbs)
    expect(input).toMatchObject({
      name: 'Bra Sizwe’s Kitchen',
      phone: '0821234567',
      address: { line1: '12 Mia St', line2: null, suburbId: 'actonville', suburbName: 'Actonville' },
      deliverySuburbIds: ['actonville', 'wattville'],
    })
    expect(input.hours.wed).toEqual({ open: '09:00', close: '17:30' })
    expect(input.hours.sun).toBeNull()
  })
})

describe('editing a pending store', () => {
  const store = {
    name: 'Bra Sizwe’s Kitchen',
    vertical: 'food',
    description: '',
    phone: '0110000003',
    address: { line1: '12 Mia St', line2: null, suburbId: 'actonville', suburbName: 'Actonville' },
    deliverySuburbIds: ['actonville'],
    hours: { mon: { open: '09:00', close: '20:00' }, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null },
    vendorTerms: { version: STORE_VENDOR_TERMS_VERSION, acceptedAt: null, acceptedByUid: 'u' },
  } as unknown as Store

  it('prefills from the store', () => {
    const f = formFromStore(store)
    expect(f.hours.mon).toEqual({ open: true, from: '09:00', to: '20:00' })
    expect(f.hours.tue.open).toBe(false)
    expect(f.acceptTerms).toBe(true)
  })

  it('asks for the terms again only when the version changed', () => {
    expect(needsTermsAcceptance(store)).toBe(false)
    expect(needsTermsAcceptance({ vendorTerms: null })).toBe(true)
    expect(needsTermsAcceptance({ vendorTerms: { version: '2020-01-01' } as never })).toBe(true)
  })
})

describe('suburbLabel', () => {
  it('turns ids into names', () => {
    expect(suburbLabel('benoni-central')).toBe('Benoni Central')
    expect(suburbLabel('actonville')).toBe('Actonville')
  })
})

describe('formatPhone', () => {
  it('spaces numbers for reading', () => {
    expect(formatPhone('0821234567')).toBe('082 123 4567')
    expect(formatPhone('+27821234567')).toBe('+27 82 123 4567')
    expect(formatPhone('123')).toBe('123')
  })
})

describe('showApprovedWelcome', () => {
  const now = new Date('2026-12-17T10:00:00Z')
  const daysAgo = (n: number) => ({ toDate: () => new Date(now.getTime() - n * 86_400_000) })
  const review = (n: number) => ({ decidedBy: 'a', decidedByName: 'A', decidedAt: daysAgo(n) as never, rejectReason: null })

  it('shows for a recently approved store that is still closed', () => {
    expect(showApprovedWelcome({ approval: 'approved', tradingStatus: 'closed', review: review(1) }, now)).toBe(true)
  })
  it('hides once open, after two weeks, or without a review (seed stores)', () => {
    expect(showApprovedWelcome({ approval: 'approved', tradingStatus: 'open', review: review(1) }, now)).toBe(false)
    expect(showApprovedWelcome({ approval: 'approved', tradingStatus: 'closed', review: review(15) }, now)).toBe(false)
    expect(showApprovedWelcome({ approval: 'approved', tradingStatus: 'closed', review: null }, now)).toBe(false)
    expect(showApprovedWelcome({ approval: 'pending', tradingStatus: 'closed', review: review(1) }, now)).toBe(false)
  })
})

describe('what the store offers (v0.15.0)', () => {
  it('new forms start as delivery only; the suburbs wording follows the choice', () => {
    expect(emptyForm().offers).toEqual({ delivery: true, collection: false })
    expect(suburbsWording({ delivery: true, collection: false }).heading).toBe('Where you deliver')
    expect(suburbsWording({ delivery: true, collection: true }).hint).toMatch(/to collect/)
    expect(suburbsWording({ delivery: false, collection: true }).label).toBe('Suburbs your customers come from')
  })
})
