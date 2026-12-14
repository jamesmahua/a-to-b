/**
 * The Drivers section's logic (spec §10.5 step 2), kept free of React and
 * Firebase so it can be unit-tested (drivers.test.ts).
 */
import {
  LICENCE_CODE_LABELS,
  RIGHT_TO_WORK_LABELS,
  daysUntil,
  type Driver,
  type TimestampLike,
} from '@repo/types'

export type DriverTab = 'waiting' | 'checking' | 'approved'

export const DRIVER_TABS: { value: DriverTab; label: string }[] = [
  { value: 'waiting', label: 'Waiting' },
  { value: 'checking', label: 'Checking' },
  { value: 'approved', label: 'Approved' },
]

/** Warn when a document runs out within this many days. */
export const EXPIRY_WARNING_DAYS = 30

/** ZEP and LEP permits currently end on this date (spec §10.2). */
export const ZEP_LEP_END = '2027-05-28'

const ms = (ts: TimestampLike | null | undefined) => ts?.toDate().getTime() ?? Number.MAX_SAFE_INTEGER

/**
 * Waiting (`applied`) and Checking (`in_review`): oldest application first, so
 * nobody waits longest by accident. Approved: soonest expiry first, so the
 * documents that need attention are on top.
 */
export function groupDrivers(applications: Driver[], approved: Driver[], today: string): Record<DriverTab, Driver[]> {
  const sent = (d: Driver) => ms(d.application?.submittedAt ?? d.createdAt)
  const waiting = applications.filter((d) => d.approval === 'applied').sort((a, b) => sent(a) - sent(b))
  const checking = applications.filter((d) => d.approval === 'in_review').sort((a, b) => sent(a) - sent(b))
  const soonest = (d: Driver) => Math.min(...expiries(d).map((e) => daysUntil(e.date, today)), Number.MAX_SAFE_INTEGER)
  const approvedSorted = approved
    .filter((d) => d.approval === 'approved')
    .sort((a, b) => soonest(a) - soonest(b) || a.displayName.localeCompare(b.displayName))
  return { waiting, checking, approved: approvedSorted }
}

export interface Expiry {
  what: 'Right to work' | 'Licence' | 'Licence disc'
  date: string
  /** Confirmed from the real document during the check (vs typed by the driver). */
  confirmed: boolean
}

/**
 * The expiry dates to watch. Dates confirmed during the check win over the
 * ones the driver typed; the licence disc date only exists once checked.
 */
export function expiries(driver: Pick<Driver, 'application' | 'checks'>): Expiry[] {
  const items = driver.checks?.items
  const app = driver.application
  const out: Expiry[] = []
  const pick = (what: Expiry['what'], checked: string | null | undefined, typed: string | null | undefined) => {
    if (checked) out.push({ what, date: checked, confirmed: true })
    else if (typed) out.push({ what, date: typed, confirmed: false })
  }
  pick('Right to work', items?.rightToWork?.expiry, app?.documentExpiry)
  pick('Licence', items?.licence?.expiry, app?.licenceExpiry)
  pick('Licence disc', items?.licenceDisc?.expiry, null)
  return out
}

export type TagTone = 'danger' | 'warning' | 'info'
export interface WarningTag {
  label: string
  tone: TagTone
}

/** "Expires in 12 days" / "Expires today" / "Expired 3 days ago". */
export function expiryText(days: number): string {
  if (days < 0) return days === -1 ? 'expired yesterday' : `expired ${-days} days ago`
  if (days === 0) return 'expires today'
  return days === 1 ? 'expires tomorrow' : `expires in ${days} days`
}

/**
 * Things to look at before (or after) approving. Only facts from the
 * application or the check: licence policy and background checks are for the
 * lawyer (spec §12.2), so learner's and foreign licences are flagged, not judged.
 */
export function warningTags(driver: Pick<Driver, 'application' | 'checks'>, today: string): WarningTag[] {
  const tags: WarningTag[] = []
  for (const e of expiries(driver)) {
    const days = daysUntil(e.date, today)
    if (days < 0) tags.push({ label: `${e.what} ${expiryText(days)}`, tone: 'danger' })
    else if (days <= EXPIRY_WARNING_DAYS) tags.push({ label: `${e.what} ${expiryText(days)}`, tone: 'warning' })
  }
  const doc = driver.application?.documentType
  if (doc === 'zep' || doc === 'lep') tags.push({ label: 'Permit scheme ends 28 May 2027', tone: 'info' })
  if (doc === 'asylum_seeker') tags.push({ label: 'Check work is endorsed', tone: 'info' })
  if (doc === 'other') tags.push({ label: 'Other document: check what it is', tone: 'info' })
  const licence = driver.application?.licenceCode
  if (licence === 'motorbike_learner') tags.push({ label: 'Learner’s licence: policy not decided', tone: 'info' })
  if (licence === 'foreign') tags.push({ label: 'Foreign licence: policy not decided', tone: 'info' })
  return tags
}

/** Age in whole years on `today` (both YYYY-MM-DD). */
export function ageOn(dateOfBirth: string, today: string): number {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number) as [number, number, number]
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number]
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
}

/** "28 May 2027" from YYYY-MM-DD. */
export function formatDate(date: string): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return `${d} ${months[m - 1]} ${y}`
}

/** "Right to work: ZEP (Zimbabwean Exemption Permit) · until 28 May 2027" pieces for the card. */
export function documentLine(driver: Pick<Driver, 'application'>): string | null {
  const app = driver.application
  if (!app) return null
  const name = RIGHT_TO_WORK_LABELS[app.documentType]
  return app.documentExpiry ? `${name} · until ${formatDate(app.documentExpiry)}` : name
}

export function licenceLine(driver: Pick<Driver, 'application'>): string | null {
  const app = driver.application
  if (!app?.licenceCode) return null
  const name = LICENCE_CODE_LABELS[app.licenceCode]
  return app.licenceExpiry ? `${name} · until ${formatDate(app.licenceExpiry)}` : name
}

/** SA mobile number in international form without "+": 082 123 4567 → 27821234567. */
export function internationalNumber(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, '')
  if (/^0\d{9}$/.test(digits)) return `27${digits.slice(1)}`
  if (/^\+27\d{9}$/.test(digits)) return digits.slice(1)
  if (/^27\d{9}$/.test(digits)) return digits
  return null
}

/** "082 123 4567" for display. */
export function displayPhone(phone: string): string {
  const intl = internationalNumber(phone)
  if (!intl) return phone
  const local = `0${intl.slice(2)}`
  return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`
}

export const callHref = (phone: string): string | null => {
  const intl = internationalNumber(phone)
  return intl ? `tel:+${intl}` : null
}

/** Opens WhatsApp with a friendly first line, to book the document check. */
export function whatsappHref(phone: string, firstName: string): string | null {
  const intl = internationalNumber(phone)
  if (!intl) return null
  const text = `Hi ${firstName}, this is Klick&Kolleka about your driver application. When suits you for a quick document check?`
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`
}

/** "Sent 3 days ago" / "Sent today". */
export function sentAgo(ts: TimestampLike | null | undefined, now: Date): string {
  if (!ts) return 'Sent just now'
  const days = Math.floor((now.getTime() - ts.toDate().getTime()) / 86_400_000)
  if (days <= 0) return 'Sent today'
  return days === 1 ? 'Sent yesterday' : `Sent ${days} days ago`
}
