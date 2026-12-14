import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { watchDriverApplications } from '@repo/firebase'
import type { Driver } from '@repo/types'
import { adminTitle, newArrivals, waitingApplications } from './sections'

interface ApplicationsState {
  /** Applications waiting for a decision (`applied` + `in_review`); null while loading. */
  applications: Driver[] | null
  waitingCount: number
  checkingCount: number
  error: string | null
  /** Applications that arrived while the app was open, for the toast. Empty when none. */
  arrivals: Driver[]
  dismissArrivals: () => void
}

const ApplicationsContext = createContext<ApplicationsState | null>(null)

/**
 * One live listener on driver applications for the whole admin app, so the
 * Drivers count in the header, the browser tab title and the "new application"
 * toast all agree, whichever section is open. Lives inside RequireRole, so it
 * only runs for a logged-in super admin.
 */
export function ApplicationsProvider({ children }: { children: ReactNode }) {
  const [applications, setApplications] = useState<Driver[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [arrivals, setArrivals] = useState<Driver[]>([])
  const known = useRef<Set<string> | null>(null)

  useEffect(
    () =>
      watchDriverApplications(
        (drivers) => {
          setError(null)
          const fresh = newArrivals(known.current, drivers)
          if (fresh.length > 0) setArrivals((prev) => [...prev, ...fresh])
          known.current = new Set(drivers.map((d) => d.uid))
          setApplications(drivers)
        },
        () => setError('We couldn’t load driver applications. Check your connection.'),
      ),
    [],
  )

  const waitingCount = applications ? waitingApplications(applications).length : 0
  const checkingCount = applications ? applications.filter((d) => d.approval === 'in_review').length : 0

  // Browser only: "(2) K&K Admin" in the tab, so a waiting application shows
  // even when the admin is on another tab.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = adminTitle(waitingCount)
  }, [waitingCount])

  const value = useMemo<ApplicationsState>(
    () => ({ applications, waitingCount, checkingCount, error, arrivals, dismissArrivals: () => setArrivals([]) }),
    [applications, waitingCount, checkingCount, error, arrivals],
  )
  return <ApplicationsContext.Provider value={value}>{children}</ApplicationsContext.Provider>
}

export function useApplications(): ApplicationsState {
  const value = useContext(ApplicationsContext)
  if (!value) throw new Error('useApplications() needs <ApplicationsProvider> (see app/(app)/_layout.tsx)')
  return value
}
