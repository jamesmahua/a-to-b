import { useEffect, useState } from 'react'
import { getDocs } from 'firebase/firestore'
import { suburbsCol } from '@repo/firebase'

/**
 * The current time, refreshed every `everyMs` (default 30 s), so "waiting 4 min"
 * and the red cards keep updating without anyone touching the screen.
 */
export function useNow(everyMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}

/**
 * Suburb id → name ("northmead" → "Northmead"), loaded once. Falls back to the
 * id while loading or if a suburb was removed.
 */
export function useSuburbNames(): (id: string) => string {
  const [names, setNames] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    let live = true
    getDocs(suburbsCol())
      .then((snap) => {
        if (live) setNames(new Map(snap.docs.map((d) => [d.id, d.data().name])))
      })
      .catch(() => undefined) // names are a nicety; the ids still show
    return () => {
      live = false
    }
  }, [])
  return (id: string) => names.get(id) ?? id
}
