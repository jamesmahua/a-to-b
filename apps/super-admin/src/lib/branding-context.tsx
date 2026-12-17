import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { watchAllBrandingRequests } from '@repo/firebase'
import type { BrandingRequest } from '@repo/types'
import { newBrandingCount } from './branding'

interface BrandingState {
  /** Every branding request, live; null while loading. */
  requests: BrandingRequest[] | null
  newCount: number
  error: string | null
}

const BrandingContext = createContext<BrandingState | null>(null)

/** One live listener on branding requests for the whole admin app (v0.13.0): the header count and the list agree. */
export function BrandingProvider({ children }: { children: ReactNode }) {
  const [requests, setRequests] = useState<BrandingRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(
    () =>
      watchAllBrandingRequests(
        (list) => {
          setError(null)
          setRequests(list)
        },
        () => setError('We couldn’t load branding requests. Check your connection.'),
      ),
    [],
  )
  const value = useMemo<BrandingState>(
    () => ({ requests, newCount: requests ? newBrandingCount(requests) : 0, error }),
    [requests, error],
  )
  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>
}

export function useBranding(): BrandingState {
  const value = useContext(BrandingContext)
  if (!value) throw new Error('useBranding() needs <BrandingProvider> (see app/(app)/_layout.tsx)')
  return value
}
