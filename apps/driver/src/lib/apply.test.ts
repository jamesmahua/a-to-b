import { describe, expect, it } from 'vitest'
import type { Driver } from '@repo/types'
import {
  ageOn,
  canEditApplication,
  emptyForm,
  formFromDriver,
  isSaMobile,
  licenceOptions,
  needsDocumentExpiry,
  parseDate,
  toApplicationInput,
  validateApplication,
  type ApplyForm,
} from './apply'

const today = new Date(2026, 11, 11) // 11 Dec 2026

const motorbikeForm = (extra: Partial<ApplyForm> = {}): ApplyForm => ({
  ...emptyForm(),
  displayName: '  Sipho   Dlamini ',
  phone: '082 123 4567',
  dateOfBirth: '23/04/1998',
  documentType: 'zep',
  documentExpiry: '28/05/2027',
  vehicleType: 'motorbike',
  registration: 'nd 123-456 gp',
  licenceCode: 'A1',
  licenceExpiry: '2029-01-31',
  operatingSuburbIds: ['benoni-central'],
  consent: true,
  ...extra,
})

describe('dates', () => {
  it('reads ISO and South African formats', () => {
    expect(parseDate('1998-04-23')).toBe('1998-04-23')
    expect(parseDate('23/04/1998')).toBe('1998-04-23')
    expect(parseDate('3.4.1998')).toBe('1998-04-03')
  })

  it('rejects dates that don’t exist', () => {
    expect(parseDate('31/02/2000')).toBeNull()
    expect(parseDate('2000-13-01')).toBeNull()
    expect(parseDate('yesterday')).toBeNull()
  })

  it('counts age by birthday, not just the year', () => {
    expect(ageOn('2008-12-11', today)).toBe(18)
    expect(ageOn('2008-12-12', today)).toBe(17)
  })
})

describe('phone numbers', () => {
  it('accepts SA cellphone numbers in common formats', () => {
    expect(isSaMobile('082 123 4567')).toBe(true)
    expect(isSaMobile('+27 82 123 4567')).toBe(true)
    expect(isSaMobile('(071) 123-4567')).toBe(true)
  })

  it('rejects landlines and short numbers', () => {
    expect(isSaMobile('011 123 4567')).toBe(false)
    expect(isSaMobile('0821234')).toBe(false)
  })
})

describe('validation', () => {
  it('passes a complete motorbike application', () => {
    expect(validateApplication(motorbikeForm(), today)).toEqual({})
  })

  it('needs every required answer on an empty form', () => {
    const errors = validateApplication(emptyForm(), today)
    expect(Object.keys(errors).sort()).toEqual(
      ['consent', 'dateOfBirth', 'displayName', 'documentType', 'operatingSuburbIds', 'phone', 'vehicleType'].sort(),
    )
  })

  it('turns away anyone under 18', () => {
    expect(validateApplication(motorbikeForm({ dateOfBirth: '2009-01-01' }), today).dateOfBirth).toContain('18')
  })

  it('asks for an expiry date only on documents that expire', () => {
    expect(needsDocumentExpiry('sa_id')).toBe(false)
    expect(needsDocumentExpiry('permanent_residence')).toBe(false)
    expect(needsDocumentExpiry('asylum_seeker')).toBe(true)
    expect(validateApplication(motorbikeForm({ documentType: 'sa_id', documentExpiry: '' }), today)).toEqual({})
    expect(validateApplication(motorbikeForm({ documentExpiry: '' }), today).documentExpiry).toBeTruthy()
  })

  it('rejects an expired document or licence', () => {
    const errors = validateApplication(motorbikeForm({ documentExpiry: '2026-12-10', licenceExpiry: '2025-01-01' }), today)
    expect(errors.documentExpiry).toContain('expired')
    expect(errors.licenceExpiry).toContain('expired')
  })

  it('needs a licence that fits the vehicle', () => {
    expect(validateApplication(motorbikeForm({ licenceCode: 'B' }), today).licenceCode).toBeTruthy()
    expect(validateApplication(motorbikeForm({ vehicleType: 'car', licenceCode: 'B' }), today)).toEqual({})
  })

  it('asks bicycle riders nothing about licences or registration', () => {
    const form = motorbikeForm({ vehicleType: 'bicycle', registration: '', licenceCode: null, licenceExpiry: '' })
    expect(validateApplication(form, today)).toEqual({})
    expect(licenceOptions('bicycle')).toEqual([])
  })

  it('needs consent', () => {
    expect(validateApplication(motorbikeForm({ consent: false }), today).consent).toBeTruthy()
  })
})

describe('saving', () => {
  it('cleans up the answers', () => {
    expect(toApplicationInput(motorbikeForm(), 'sipho@example.com')).toEqual({
      displayName: 'Sipho Dlamini',
      phone: '0821234567',
      email: 'sipho@example.com',
      dateOfBirth: '1998-04-23',
      documentType: 'zep',
      documentExpiry: '2027-05-28',
      vehicleType: 'motorbike',
      registration: 'ND 123-456 GP',
      licenceCode: 'A1',
      licenceExpiry: '2029-01-31',
      operatingSuburbIds: ['benoni-central'],
    })
  })

  it('drops vehicle details for bicycles and expiry for SA IDs', () => {
    const input = toApplicationInput(
      motorbikeForm({ vehicleType: 'bicycle', documentType: 'sa_id', registration: 'X', licenceCode: 'A1' }),
      null,
    )
    expect(input).toMatchObject({ registration: null, licenceCode: null, licenceExpiry: null, documentExpiry: null })
  })
})

describe('editing', () => {
  it('only before K&K decides', () => {
    expect(canEditApplication(null)).toBe(true)
    expect(canEditApplication({ approval: 'applied' })).toBe(true)
    expect(canEditApplication({ approval: 'in_review' })).toBe(true)
    expect(canEditApplication({ approval: 'approved' })).toBe(false)
    expect(canEditApplication({ approval: 'rejected' })).toBe(false)
  })

  it('prefills from a sent application, but asks for consent again', () => {
    const driver = {
      displayName: 'Sipho Dlamini',
      phone: '0821234567',
      vehicle: { type: 'scooter', registration: 'ND 1 GP' },
      operatingSuburbIds: ['northmead'],
      application: {
        email: null,
        dateOfBirth: '1998-04-23',
        documentType: 'refugee',
        documentExpiry: '2028-01-01',
        licenceCode: 'A',
        licenceExpiry: '2029-01-01',
        consentVersion: 'x',
        consentedAt: null,
        submittedAt: null,
      },
    } as unknown as Driver
    expect(formFromDriver(driver)).toMatchObject({ vehicleType: 'motorbike', documentType: 'refugee', consent: false })
  })
})
