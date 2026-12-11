/**
 * Reading and updating drivers. Approving drivers (super admin step 2) will live here too.
 */
import { limit, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, type Unsubscribe } from 'firebase/firestore'
import {
  DRIVER_APPLICATION_CONSENT_VERSION,
  type Driver,
  type DriverApplication,
  type LicenceCode,
  type PermitType,
  type RightToWorkDocument,
  type VehicleType,
  type VerificationPath,
} from '@repo/types'
import { driverRef, driversCol } from './refs'

/**
 * Super admin: every approved driver, live, so the assign sheet shows who has
 * just gone online or finished a job. Single-field filter, so no extra index.
 */
export const watchApprovedDrivers = (
  onData: (drivers: Driver[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe =>
  onSnapshot(
    query(driversCol(), where('approval', '==', 'approved'), limit(200)),
    (snap) => onData(snap.docs.map((d) => d.data())),
    (err) => onError?.(err),
  )

/**
 * Driver app: the driver's own doc, live, so approval, online/offline and a newly
 * assigned job show up without a refresh. `null` = no application yet.
 */
export const watchDriver = (
  uid: string,
  onData: (driver: Driver | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe =>
  onSnapshot(
    driverRef(uid),
    (snap) => onData(snap.exists() ? snap.data() : null),
    (err) => onError?.(err),
  )

/**
 * Go online (dispatch can pick you) or offline. Approved drivers only (rules).
 * The driver app doesn't offer "offline" during a job: dispatch counts a driver
 * on a job as busy either way, and the job still has to be finished.
 */
export const setDriverOnline = (uid: string, online: boolean): Promise<void> =>
  updateDoc(driverRef(uid), { availability: online ? 'available' : 'offline', updatedAt: serverTimestamp() })

/**
 * Clears a job that ended without the driver finishing it (the customer, store or
 * admin cancelled it before pickup), so the driver's doc stops pointing at it.
 * Dispatch already treats them as free (decision #29); this tidies the doc.
 */
export const clearFinishedJob = (uid: string): Promise<void> =>
  updateDoc(driverRef(uid), { activeOrderId: null, availability: 'available', updatedAt: serverTimestamp() })

// ── Driver application (spec §10.2 step 2) ───────────────────────────────────

/** What the application form collects. Dates are YYYY-MM-DD. */
export interface DriverApplicationInput {
  displayName: string
  phone: string
  email: string | null
  dateOfBirth: string
  documentType: RightToWorkDocument
  documentExpiry: string | null
  vehicleType: VehicleType
  registration: string | null
  licenceCode: LicenceCode | null
  licenceExpiry: string | null
  operatingSuburbIds: string[]
}

/** The older two-path fields (§10.2), kept in step with the document picked. */
function verificationFields(doc: RightToWorkDocument): { verificationPath: VerificationPath; permitType: PermitType | null } {
  if (doc === 'sa_id') return { verificationPath: 'sa_id', permitType: null }
  const permitType: PermitType =
    doc === 'work_visa' ? 'work_permit'
    : doc === 'asylum_seeker' ? 'asylum_seeker'
    : doc === 'refugee' ? 'refugee'
    : doc === 'permanent_residence' ? 'permanent_residence'
    : 'other'
  return { verificationPath: 'passport_permit', permitType }
}

function applicationFields(input: DriverApplicationInput) {
  const displayName = input.displayName.trim()
  const application: DriverApplication = {
    email: input.email,
    dateOfBirth: input.dateOfBirth,
    documentType: input.documentType,
    documentExpiry: input.documentExpiry,
    licenceCode: input.licenceCode,
    licenceExpiry: input.licenceExpiry,
    consentVersion: DRIVER_APPLICATION_CONSENT_VERSION,
    consentedAt: serverTimestamp() as unknown as DriverApplication['consentedAt'],
    submittedAt: serverTimestamp() as unknown as DriverApplication['submittedAt'],
  }
  return {
    displayName,
    firstName: displayName.split(/\s+/)[0] ?? displayName,
    phone: input.phone.trim(),
    ...verificationFields(input.documentType),
    vehicle: { type: input.vehicleType, registration: input.registration },
    operatingSuburbIds: input.operatingSuburbIds,
    application,
    updatedAt: serverTimestamp(),
  }
}

/**
 * Sends a new application: creates drivers/{uid} as `applied`, unverified and
 * offline (the rules allow nothing else). No ID numbers and no document images
 * are stored: K&K checks the real documents by hand and records the result.
 */
export const submitDriverApplication = (uid: string, input: DriverApplicationInput): Promise<void> =>
  setDoc(driverRef(uid), {
    uid,
    ...applicationFields(input),
    verification: { status: 'not_started', provider: null, reference: null, checkedAt: null },
    approval: 'applied',
    approvalNote: null,
    availability: 'offline',
    activeOrderId: null,
    createdAt: serverTimestamp(),
  } as unknown as Driver)

/** Changes an application that hasn't been approved yet (rules refuse it afterwards). */
export const updateDriverApplication = (uid: string, input: DriverApplicationInput): Promise<void> =>
  updateDoc(driverRef(uid), applicationFields(input))

/**
 * Super admin: applications waiting for a decision (`applied` or `in_review`), live.
 * Single-field filter, so no extra index. For the approvals screen (§10.5 step 2).
 */
export const watchDriverApplications = (
  onData: (drivers: Driver[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe =>
  onSnapshot(
    query(driversCol(), where('approval', 'in', ['applied', 'in_review']), limit(200)),
    (snap) => onData(snap.docs.map((d) => d.data())),
    (err) => onError?.(err),
  )
