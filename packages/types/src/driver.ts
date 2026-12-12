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

// ── Manual document check (spec §10.5 step 2, decision #51) ──────────────────

/**
 * What K&K checks by hand, in person or on a video call. Only outcomes and the
 * expiry dates seen on the real documents are recorded: never ID, passport,
 * permit or licence numbers, and never copies of documents (POPIA).
 */
export const DRIVER_CHECK_ITEMS = ['identity', 'rightToWork', 'licence', 'licenceDisc'] as const
export type DriverCheckItem = (typeof DRIVER_CHECK_ITEMS)[number]

export const DRIVER_CHECK_LABELS: Record<DriverCheckItem, { title: string; hint: string }> = {
  identity: {
    title: 'Identity matches',
    hint: 'The face and name on their document match the person you’re speaking to.',
  },
  rightToWork: {
    title: 'Right to work is valid',
    hint: 'Document type and expiry match the application. Asylum seeker visas must say work is allowed.',
  },
  licence: {
    title: 'Licence fits the vehicle',
    hint: 'The licence code covers their vehicle and the card hasn’t expired.',
  },
  licenceDisc: {
    title: 'Licence disc is current',
    hint: 'The disc hasn’t expired and its registration matches the application.',
  },
}

/** Items that have an expiry date to confirm from the real document. */
export const CHECK_ITEMS_WITH_EXPIRY: readonly DriverCheckItem[] = ['rightToWork', 'licence', 'licenceDisc']

export const CHECK_METHODS = ['in_person', 'video_call'] as const
export type CheckMethod = (typeof CHECK_METHODS)[number]
export const CHECK_METHOD_LABELS: Record<CheckMethod, string> = { in_person: 'In person', video_call: 'Video call' }

/** One ticked item: who ticked it, when, and the expiry they confirmed (if the item has one). */
export interface DriverCheckTick {
  by: string
  byName: string
  at: TimestampLike | null
  /** YYYY-MM-DD as printed on the document; null when it doesn't expire (SA ID, permanent residence). */
  expiry: string | null
}

export const DRIVER_REJECT_REASONS = [
  'document_expired',
  'right_to_work',
  'identity',
  'licence',
  'licence_disc',
  'unreachable',
  'other',
] as const
export type DriverRejectReason = (typeof DRIVER_REJECT_REASONS)[number]

/** Short label for the admin's reason sheet. */
export const DRIVER_REJECT_REASON_LABELS: Record<DriverRejectReason, string> = {
  document_expired: 'Right-to-work document expired',
  right_to_work: 'Couldn’t confirm right to work',
  identity: 'Couldn’t confirm identity',
  licence: 'Licence doesn’t fit the vehicle, or expired',
  licence_disc: 'Licence disc expired, or registration doesn’t match',
  unreachable: 'Couldn’t reach them',
  other: 'Other',
}

/** The sentence the driver sees after "Reason:" (saved as `approvalNote`). Fixed text, no free typing. */
export const DRIVER_REJECT_REASON_TEXT: Record<DriverRejectReason, string> = {
  document_expired: 'Your right-to-work document has expired.',
  right_to_work: 'We couldn’t confirm your right to work in South Africa.',
  identity: 'We couldn’t confirm your identity.',
  licence: 'Your driver’s licence doesn’t match your vehicle, or has expired.',
  licence_disc: 'Your licence disc has expired, or doesn’t match your registration.',
  unreachable: 'We couldn’t reach you to check your documents.',
  other: 'Your application doesn’t meet our requirements right now. Contact K&K support to find out more.',
}

/** drivers/{uid}.checks */
export interface DriverChecks {
  method: CheckMethod | null
  startedBy: string | null
  startedByName: string | null
  startedAt: TimestampLike | null
  items: Record<DriverCheckItem, DriverCheckTick | null>
  decidedBy: string | null
  decidedByName: string | null
  decidedAt: TimestampLike | null
  rejectReason: DriverRejectReason | null
}

/** Motorised vehicles need a licence and a licence disc; bicycles don't. */
export const isMotorised = (vehicle: VehicleType): boolean => vehicle !== 'bicycle'

/** The items that apply to this driver's vehicle, in checklist order. */
export function checkItemsFor(vehicle: VehicleType): DriverCheckItem[] {
  return isMotorised(vehicle) ? [...DRIVER_CHECK_ITEMS] : ['identity', 'rightToWork']
}

const millis = (ts: TimestampLike | null | undefined): number | null => (ts ? ts.toDate().getTime() : null)

/**
 * A tick made before the driver last edited their application is out of date:
 * they may have changed the document or vehicle since. A tick still waiting for
 * the server time (null) was just made, so it counts as current.
 */
export function isTickCurrent(tick: DriverCheckTick | null, submittedAt: TimestampLike | null | undefined): boolean {
  if (!tick) return false
  const at = millis(tick.at)
  const edited = millis(submittedAt)
  if (at === null || edited === null) return true
  return at >= edited
}

/** Today's date in South Africa (UTC+2, no daylight saving) as YYYY-MM-DD. */
export function saToday(now: Date): string {
  return new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/** Whole days from `today` to `date` (both YYYY-MM-DD). Negative = already expired. */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
}

/** A blank check, as written by Start check. */
export function emptyChecks(): DriverChecks['items'] {
  return { identity: null, rightToWork: null, licence: null, licenceDisc: null }
}

/**
 * Why Approve isn't allowed yet, in plain language. Empty = ready to approve.
 * Used by the detail screen (to explain) and by approveDriver() (to refuse).
 */
export function approvalBlockers(
  driver: Pick<Driver, 'approval' | 'vehicle' | 'application' | 'checks'>,
  today: string,
): string[] {
  if (driver.approval !== 'in_review') return ['Start the check first.']
  const checks = driver.checks
  if (!checks) return ['Start the check first.']
  const problems: string[] = []
  if (!checks.method) problems.push('Choose how you checked the documents (in person or video call).')
  for (const item of checkItemsFor(driver.vehicle.type)) {
    const tick = checks.items[item]
    const label = DRIVER_CHECK_LABELS[item].title
    if (!tick) problems.push(`Tick “${label}”.`)
    else if (!isTickCurrent(tick, driver.application?.submittedAt)) problems.push(`“${label}” was ticked before the driver changed their application. Check it again.`)
    else if (tick.expiry && daysUntil(tick.expiry, today) < 0) problems.push(`“${label}”: the document expired on ${tick.expiry}.`)
  }
  return problems
}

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
  /** K&K's manual document check (spec §10.5 step 2). Written by super admin only; null until a check starts. */
  checks?: DriverChecks | null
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
