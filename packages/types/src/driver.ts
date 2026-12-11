import type { TimestampLike } from './common'
import { TERMINAL_STATUSES, type OrderStatus } from './order'

/** Has K&K approved this driver? Only super admin moves past `in_review`. */
export const DRIVER_APPROVALS = ['applied', 'in_review', 'approved', 'rejected', 'suspended'] as const
export type DriverApproval = (typeof DRIVER_APPROVALS)[number]

/** Spec §10.2: two paths, split by "Which document do you have?" */
export const VERIFICATION_PATHS = ['sa_id', 'passport_permit'] as const
export type VerificationPath = (typeof VERIFICATION_PATHS)[number]

export const VERIFICATION_PATH_LABELS: Record<VerificationPath, string> = {
  sa_id: 'South African ID',
  passport_permit: 'Passport / Permit holder',
}

/** Follow-up question on path B, to route to the right verification product. */
export const PERMIT_TYPES = ['work_permit', 'asylum_seeker', 'refugee', 'permanent_residence', 'other'] as const
export type PermitType = (typeof PERMIT_TYPES)[number]

export type VerificationStatus = 'not_started' | 'pending' | 'passed' | 'failed'

/**
 * The result of the ID check only. ID and passport numbers are NOT stored (POPIA):
 * the verification provider holds them; we keep their reference.
 */
export interface DriverVerification {
  status: VerificationStatus
  /** e.g. "verifynow", "dots_africa" */
  provider: string | null
  reference: string | null
  checkedAt: TimestampLike | null
}

/**
 * Documents that give someone the right to work in South Africa (Immigration Act,
 * Refugees Act). The driver picks one on the application form; K&K checks the real
 * document by hand. Research summary in spec §10.2 (11 Dec 2026).
 */
export const RIGHT_TO_WORK_DOCUMENTS = [
  'sa_id',
  'permanent_residence',
  'refugee',
  'asylum_seeker',
  'work_visa',
  'zep',
  'lep',
  'other',
] as const
export type RightToWorkDocument = (typeof RIGHT_TO_WORK_DOCUMENTS)[number]

export const RIGHT_TO_WORK_LABELS: Record<RightToWorkDocument, string> = {
  sa_id: 'South African ID',
  permanent_residence: 'Permanent residence',
  refugee: 'Refugee status',
  asylum_seeker: 'Asylum seeker visa (with work allowed)',
  work_visa: 'Work visa',
  zep: 'Zimbabwean Exemption Permit (ZEP)',
  lep: 'Lesotho Exemption Permit (LEP)',
  other: 'Other permit',
}

/** Documents that don't expire (no expiry date asked). */
export const NON_EXPIRING_DOCUMENTS: readonly RightToWorkDocument[] = ['sa_id', 'permanent_residence']

/**
 * Licence codes asked for on the form, per vehicle. No policy yet on learner's
 * licences or foreign licences (decided later with a lawyer): we only record them.
 */
export const LICENCE_CODES = ['A1', 'A', 'motorbike_learner', 'B', 'EB', 'foreign'] as const
export type LicenceCode = (typeof LICENCE_CODES)[number]

export const LICENCE_CODE_LABELS: Record<LicenceCode, string> = {
  A1: 'Code A1 (up to 125cc)',
  A: 'Code A (over 125cc)',
  motorbike_learner: 'Motorbike learner’s licence',
  B: 'Code B',
  EB: 'Code EB',
  foreign: 'Foreign licence',
}

/** What the driver told us on the application form. Checked by hand (spec §10.5 step 2). */
export interface DriverApplication {
  email: string | null
  /** YYYY-MM-DD. Used to confirm they're 18 or older. */
  dateOfBirth: string
  documentType: RightToWorkDocument
  /** YYYY-MM-DD, or null for documents that don't expire. */
  documentExpiry: string | null
  /** Motorbike and car only; null for bicycles. */
  licenceCode: LicenceCode | null
  licenceExpiry: string | null
  /** Version of the application consent text they agreed to. */
  consentVersion: string
  consentedAt: TimestampLike
  submittedAt: TimestampLike
}

/** Bump when the consent wording on the application form changes. */
export const DRIVER_APPLICATION_CONSENT_VERSION = '2026-12-11'

export const VEHICLE_TYPES = ['motorbike', 'car', 'scooter', 'bicycle'] as const
export type VehicleType = (typeof VEHICLE_TYPES)[number]

export const DRIVER_AVAILABILITY = ['offline', 'available', 'on_delivery'] as const
export type DriverAvailability = (typeof DRIVER_AVAILABILITY)[number]

/**
 * drivers/{uid}
 * Same id as the driver's users/{uid} doc.
 */
export interface Driver {
  uid: string
  displayName: string
  firstName: string
  phone: string
  verificationPath: VerificationPath
  permitType: PermitType | null
  verification: DriverVerification
  approval: DriverApproval
  /** Why an application was declined, shown to the driver. */
  approvalNote: string | null
  availability: DriverAvailability
  vehicle: { type: VehicleType; registration: string | null }
  /** Suburbs the driver is willing to work in. */
  operatingSuburbIds: string[]
  /** The order they're on right now, if any. */
  activeOrderId: string | null
  /** The application form (spec §10.2 step 2). Missing on drivers created before it existed. */
  application?: DriverApplication | null
  createdAt: TimestampLike
  updatedAt: TimestampLike
}

/**
 * Can super admin give this driver a job right now? (v1: one job per driver.)
 *
 * `activeOrderStatus` is the status of the driver's `activeOrderId` order, or
 * `null` if they have none or it can't be found. A driver whose last order has
 * ended (delivered, cancelled, rejected) counts as free, even if their doc still
 * points at it, e.g. the customer cancelled before the driver collected.
 */
export type DriverDispatchState = 'free' | 'busy' | 'offline' | 'not_approved'

export function driverDispatchState(
  driver: Pick<Driver, 'approval' | 'availability' | 'activeOrderId'>,
  activeOrderStatus: OrderStatus | null,
): DriverDispatchState {
  if (driver.approval !== 'approved') return 'not_approved'
  if (driver.activeOrderId && activeOrderStatus && !TERMINAL_STATUSES.includes(activeOrderStatus)) return 'busy'
  if (driver.availability === 'offline') return 'offline'
  return 'free'
}
