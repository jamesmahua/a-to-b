import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { watchAllStores } from '@repo/firebase'
import type { Store } from '@repo/types'
import { waitingStores } from './stores'

interface StoresState {
  /** Every store, live; null while loading. */
  stores: Store[] | null
  waitingCount: number
  error: string | null
}

const StoresContext = createContext<StoresState | null>(null)

/**
 * One live listener on stores for the whole admin app (v0.13.0), so the Stores
 * count in the header and the browser tab title agree with the Stores list.
 */
export function StoresProvider({ children }: { children: ReactNode }) {
  const [stores, setStores] = useState<Store[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(
    () =>
      watchAllStores(
        (list) => {
          setError(null)
          setStores(list)
        },
        () => setError('We couldn’t load stores. Check your connection.'),
      ),
    [],
  )

  const value = useMemo<StoresState>(
    () => ({ stores, waitingCount: stores ? waitingStores(stores) : 0, error }),
    [stores, error],
  )
  return <StoresContext.Provider value={value}>{children}</StoresContext.Provider>
}

export function useStores(): StoresState {
  const value = useContext(StoresContext)
  if (!value) throw new Error('useStores() needs <StoresProvider> (see app/(app)/_layout.tsx)')
  return value
}
