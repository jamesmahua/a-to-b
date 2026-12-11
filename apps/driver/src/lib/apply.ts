/**
 * The driver application form (spec §10.2 step 2) as plain functions, so it can
 * be unit tested. Kept deliberately light: it collects who the driver is, their
 * right-to-work document, their vehicle and where they'll drive. K&K checks the
 * real documents by hand (in person or on a video call) and records the result
 * in super admin. No ID numbers, no uploads.
 */
import {
  LICENCE_CODE_LABELS,
  NON_EXPIRING_DOCUMENTS,
  RIGHT_TO_WORK_DOCUMENTS,
  RIGHT_TO_WORK_LABELS,
  type Driver,
  type LicenceCode,
  type RightToWorkDocument,
} from '@repo/types'
import type { DriverApplicationInput } from '@repo/firebase'

/** Platform minimum age (all major SA platforms use 18). */
export const MIN_DRIVER_AGE = 18

// ── Choices shown on the form ─────────────────────────────────────────────────

export type ApplyVehicle = 'motorbike' | 'car' | 'bicycle'

export const VEHICLE_OPTIONS: { value: ApplyVehicle; label: string; hint: string }[] = [
  { value: 'motorbike', label: 'Motorbike or scooter', hint: 'Includes e-bikes with a throttle or that go faster than 45 km/h.' },
  { value: 'car', label: 'Car', hint: 'Including a light bakkie.' },
  { value: 'bicycle', label: 'Bicycle', hint: 'Including pedal-assist e-bikes.' },
]

export const DOCUMENT_OPTIONS = RIGHT_TO_WORK_DOCUMENTS.map((value) => ({ value, label: RIGHT_TO_WORK_LABELS[value] }))

const LICENCES_FOR: Record<ApplyVehicle, LicenceCode[]> = {
  motorbike: ['A1', 'A', 'motorbike_learner', 'foreign'],
  car: ['B', 'EB', 'foreign'],
  bicycle: [],
}

export const licenceOptions = (vehicle: ApplyVehicle | null) =>
  (vehicle ? LICENCES_FOR[vehicle] : []).map((value) => ({ value, label: LICENCE_CODE_LABELS[value] }))

/** Motorbikes and cars need a licence and a registered vehicle; bicycles don't. */
export const isMotorised = (vehicle: ApplyVehicle | null): boolean => vehicle === 'motorbike' || vehicle === 'car'

export const needsDocumentExpiry = (doc: RightToWorkDocument | null): boolean =>
  !!doc && !NON_EXPIRING_DOCUMENTS.includes(doc)

// ── Form state ────────────────────────────────────────────────────────────────

export interface ApplyForm {
  displayName: string
  phone: string
  /** As typed: YYYY-MM-DD or DD/MM/YYYY. */
  dateOfBirth: string
  documentType: RightToWorkDocument | null
  documentExpiry: string
  vehicleType: ApplyVehicle | null
  registration: string
  licenceCode: LicenceCode | null
  licenceExpiry: string
  operatingSuburbIds: string[]
  consent: boolean
}

export type ApplyErrors = Partial<Record<keyof ApplyForm, string>>

export const emptyForm = (profile?: { displayName?: string | null; phone?: string | null }): ApplyForm => ({
  displayName: profile?.displayName ?? '',
  phone: profile?.phone ?? '',
  dateOfBirth: '',
  documentType: null,
  documentExpiry: '',
  vehicleType: null,
  registration: '',
  licenceCode: null,
  licenceExpiry: '',
  operatingSuburbIds: [],
  consent: false,
})

/** Prefills the form from an application already sent, for editing before approval. */
export function formFromDriver(driver: Driver): ApplyForm {
  const app = driver.application ?? null
  const type = driver.vehicle.type === 'scooter' ? 'motorbike' : driver.vehicle.type
  return {
    displayName: driver.displayName,
    phone: driver.phone,
    dateOfBirth: app?.dateOfBirth ?? '',
    documentType: app?.documentType ?? null,
    documentExpiry: app?.documentExpiry ?? '',
    vehicleType: type,
    registration: driver.vehicle.registration ?? '',
    licenceCode: app?.licenceCode ?? null,
    licenceExpiry: app?.licenceExpiry ?? '',
    operatingSuburbIds: driver.operatingSuburbIds,
    consent: false, // agree again on every change
  }
}

// ── Dates ─────────────────────────────────────────────────────────────────────

/**
 * Turns "1998-04-23" or "23/04/1998" (how dates are usually written in SA) into
 * "1998-04-23". Returns null if it isn't a real date.
 */
export function parseDate(text: string): string | null {
  const t = text.trim()
  let y: number, m: number, d: number
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  const za = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t)
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else if (za) [y, m, d] = [Number(za[3]), Number(za[2]), Number(za[1])]
  else return null
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Whole years between a YYYY-MM-DD birth date and today. */
export function ageOn(dateOfBirth: string, today: Date): number {
  const [y, m, d] = dateOfBirth.split('-').map(Number) as [number, number, number]
  let age = today.getFullYear() - y
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1
  return age
}

const todayIso = (today: Date) =>
  `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

// ── Checking and saving ───────────────────────────────────────────────────────

/** SA mobile numbers: 0XX XXX XXXX or +27 XX XXX XXXX. */
export function isSaMobile(phone: string): boolean {
  const digits = phone.replace(/[\s()-]/g, '')
  return /^0[6-8]\d{8}$/.test(digits) || /^\+27[6-8]\d{8}$/.test(digits)
}

/** Every problem with the form, in plain language. Empty object = ready to send. */
export function validateApplication(form: ApplyForm, today: Date): ApplyErrors {
  const errors: ApplyErrors = {}
  const now = todayIso(today)

  if (form.displayName.trim().length < 2) errors.displayName = 'Please enter your full name.'
  if (!isSaMobile(form.phone)) errors.phone = 'Please enter a South African cellphone number, e.g. 082 123 4567.'

  const dob = parseDate(form.dateOfBirth)
  if (!dob) errors.dateOfBirth = 'Please enter your date of birth, e.g. 23/04/1998.'
  else if (ageOn(dob, today) < MIN_DRIVER_AGE) errors.dateOfBirth = `You need to be ${MIN_DRIVER_AGE} or older to drive with K&K.`
  else if (ageOn(dob, today) > 100) errors.dateOfBirth = 'Please check your date of birth.'

  if (!form.documentType) errors.documentType = 'Please choose the document that lets you work in South Africa.'
  else if (needsDocumentExpiry(form.documentType)) {
    const exp = parseDate(form.documentExpiry)
    if (!exp) errors.documentExpiry = 'Please enter the expiry date on your document.'
    else if (exp < now) errors.documentExpiry = 'This document has expired. Please renew it before applying.'
  }

  if (!form.vehicleType) errors.vehicleType = 'Please choose how you’ll deliver.'
  else if (isMotorised(form.vehicleType)) {
    if (form.registration.trim().length < 3) errors.registration = 'Please enter the vehicle’s registration number.'
    if (!form.licenceCode || !LICENCES_FOR[form.vehicleType].includes(form.licenceCode)) {
      errors.licenceCode = 'Please choose your driving licence.'
    }
    const exp = parseDate(form.licenceExpiry)
    if (!exp) errors.licenceExpiry = 'Please enter the expiry date on your licence.'
    else if (exp < now) errors.licenceExpiry = 'This licence has expired.'
  }

  if (form.operatingSuburbIds.length === 0) errors.operatingSuburbIds = 'Please pick at least one area.'
  if (!form.consent) errors.consent = 'Please agree so we can check your details.'
  return errors
}

/** The checked form, cleaned up for saving. Call only when `validateApplication` returns no errors. */
export function toApplicationInput(form: ApplyForm, email: string | null): DriverApplicationInput {
  const motorised = isMotorised(form.vehicleType)
  return {
    displayName: form.displayName.trim().replace(/\s+/g, ' '),
    phone: form.phone.replace(/[\s()-]/g, ''),
    email,
    dateOfBirth: parseDate(form.dateOfBirth)!,
    documentType: form.documentType!,
    documentExpiry: needsDocumentExpiry(form.documentType) ? parseDate(form.documentExpiry) : null,
    vehicleType: form.vehicleType!,
    registration: motorised ? form.registration.trim().toUpperCase().replace(/\s+/g, ' ') : null,
    licenceCode: motorised ? form.licenceCode : null,
    licenceExpiry: motorised ? parseDate(form.licenceExpiry) : null,
    operatingSuburbIds: [...form.operatingSuburbIds],
  }
}

/** Can the driver still change their application? Only before K&K decides. */
export const canEditApplication = (driver: Pick<Driver, 'approval'> | null): boolean =>
  !driver || driver.approval === 'applied' || driver.approval === 'in_review'
