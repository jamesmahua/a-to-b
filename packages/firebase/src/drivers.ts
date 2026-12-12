/**
 * Reading and updating drivers, and super admin's manual document check and
 * decision (spec §10.5 step 2).
 */
import { limit, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, type Unsubscribe } from 'firebase/firestore'
import {
  DRIVER_APPLICATION_CONSENT_VERSION,
  DRIVER_REJECT_REASON_TEXT,
  approvalBlockers,
  emptyChecks,
  saToday,
  type CheckMethod,
  type DriverCheckItem,
  type DriverChecks,
  type DriverRejectReason,
  type Driver,
  type DriverApplication,
  type LicenceCode,
  type PermitType,
  type RightToWorkDocument,
  type VehicleType,
  type VerificationPath,
} from '@repo/types'
import { getDb } from './app'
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

// ── Manual document check and decision (super admin, spec §10.5 step 2) ───────

/** The super admin doing the check, recorded on each step. */
export interface Checker {
  uid: string
  name: string
}

export type DriverReviewProblem = 'not_found' | 'not_waiting' | 'not_checking' | 'already_decided' | 'not_ready'

export class DriverReviewError extends Error {
  constructor(
    readonly problem: DriverReviewProblem,
    message: string,
    /** For `not_ready`: what's still missing, in plain language. */
    readonly blockers: string[] = [],
  ) {
    super(message)
    this.name = 'DriverReviewError'
  }
}

/**
 * Every review step re-reads the driver inside a transaction, so two admins
 * can't both decide, and a check can't go on after someone else decided.
 */
async function reviewTransaction(
  uid: string,
  run: (driver: Driver) => Record<string, unknown>,
): Promise<void> {
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(driverRef(uid))
    if (!snap.exists()) throw new DriverReviewError('not_found', 'This application no longer exists.')
    tx.update(driverRef(uid), { ...run(snap.data()), updatedAt: serverTimestamp() })
  })
}

const decided = (d: Driver) => d.approval !== 'applied' && d.approval !== 'in_review'

/** Start check: `applied` → `in_review`, with a blank checklist. */
export const startDriverCheck = (uid: string, by: Checker, method: CheckMethod): Promise<void> =>
  reviewTransaction(uid, (d) => {
    if (decided(d)) throw new DriverReviewError('already_decided', 'This application has already been decided.')
    if (d.approval !== 'applied') throw new DriverReviewError('not_waiting', 'Someone has already started checking this application.')
    const checks: DriverChecks = {
      method,
      startedBy: by.uid,
      startedByName: by.name,
      startedAt: serverTimestamp() as unknown as DriverChecks['startedAt'],
      items: emptyChecks(),
      decidedBy: null,
      decidedByName: null,
      decidedAt: null,
      rejectReason: null,
    }
    return { approval: 'in_review', checks }
  })

/** Change how the documents were seen (in person / video call) during a check. */
export const setDriverCheckMethod = (uid: string, method: CheckMethod): Promise<void> =>
  reviewTransaction(uid, (d) => {
    if (d.approval !== 'in_review') throw new DriverReviewError('not_checking', 'This application isn’t being checked.')
    return { 'checks.method': method }
  })

/**
 * Tick (or untick, with `ticked: false`) one checklist item. `expiry` is the date
 * printed on the real document (YYYY-MM-DD), for items that have one.
 */
export const setDriverCheckItem = (
  uid: string,
  item: DriverCheckItem,
  ticked: boolean,
  by: Checker,
  expiry: string | null = null,
): Promise<void> =>
  reviewTransaction(uid, (d) => {
    if (d.approval !== 'in_review') throw new DriverReviewError('not_checking', 'This application isn’t being checked.')
    return {
      [`checks.items.${item}`]: ticked ? { by: by.uid, byName: by.name, at: serverTimestamp(), expiry } : null,
    }
  })

/**
 * Approve: every item for their vehicle ticked since their last edit, no
 * confirmed expiry date in the past. Records a passed, manual verification.
 */
export const approveDriver = (uid: string, by: Checker, now = new Date()): Promise<void> =>
  reviewTransaction(uid, (d) => {
    if (decided(d)) throw new DriverReviewError('already_decided', 'This application has already been decided.')
    const blockers = approvalBlockers(d, saToday(now))
    if (blockers.length > 0) throw new DriverReviewError('not_ready', 'The check isn’t finished yet.', blockers)
    return {
      approval: 'approved',
      approvalNote: null,
      verification: { status: 'passed', provider: 'manual', reference: null, checkedAt: serverTimestamp() },
      'checks.decidedBy': by.uid,
      'checks.decidedByName': by.name,
      'checks.decidedAt': serverTimestamp(),
      'checks.rejectReason': null,
    }
  })

/**
 * Reject with a reason. The driver sees the reason's fixed sentence as
 * `approvalNote`. Allowed from Waiting or Checking (e.g. couldn't reach them).
 */
export const rejectDriver = (uid: string, by: Checker, reason: DriverRejectReason): Promise<void> =>
  reviewTransaction(uid, (d) => {
    if (decided(d)) throw new DriverReviewError('already_decided', 'This application has already been decided.')
    const decision = {
      decidedBy: by.uid,
      decidedByName: by.name,
      decidedAt: serverTimestamp(),
      rejectReason: reason,
    }
    return {
      approval: 'rejected',
      approvalNote: DRIVER_REJECT_REASON_TEXT[reason],
      // Rejected without a check (e.g. never reachable): keep a record of who decided.
      checks: d.checks
        ? { ...d.checks, ...decision }
        : { method: null, startedBy: null, startedByName: null, startedAt: null, items: emptyChecks(), ...decision },
    }
  })

