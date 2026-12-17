/**
 * The super admin sections and the "new application" logic, kept free of React
 * and Firebase so it can be unit-tested (sections.test.ts).
 */
import type { Driver } from '@repo/types'

export interface Section {
  href: string
  label: string
}

/** The sections in the header (spec §10.5). */
export const SECTIONS: Section[] = [
  { href: '/', label: 'Dispatch' },
  { href: '/drivers', label: 'Drivers' },
  { href: '/stores', label: 'Stores' },
  { href: '/branding', label: 'Branding' },
  { href: '/settings', label: 'Settings' },
]

/** Which section a path belongs to ("/drivers/abc" → "/drivers"). */
export function activeSection(pathname: string): string {
  const match = SECTIONS.filter((s) => s.href !== '/' && (pathname === s.href || pathname.startsWith(`${s.href}/`)))
  return match[0]?.href ?? '/'
}

/** Browser tab title: "(2) K&K Admin" while driver applications or stores are waiting. */
export function adminTitle(waiting: number): string {
  return waiting > 0 ? `(${waiting}) K&K Admin` : 'K&K Admin'
}

/** Applications that haven't been picked up yet (Waiting tab). */
export const waitingApplications = (drivers: Driver[]): Driver[] => drivers.filter((d) => d.approval === 'applied')

/**
 * Applications that arrived since the last update, for the "New driver
 * application" toast. `known` is null on the first update: everything already
 * waiting when the app opens is old news, so no toast for it.
 */
export function newArrivals(known: ReadonlySet<string> | null, drivers: Driver[]): Driver[] {
  if (!known) return []
  return waitingApplications(drivers).filter((d) => !known.has(d.uid))
}

/** The toast text: "New driver application: Lindiwe" or "3 new driver applications". */
export function arrivalMessage(arrivals: Pick<Driver, 'firstName'>[]): string {
  if (arrivals.length === 1) return `New driver application: ${arrivals[0]!.firstName}`
  return `${arrivals.length} new driver applications`
}
