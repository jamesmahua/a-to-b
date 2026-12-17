/**
 * The new-order alert on the board: chime (+ vibration) when a new order
 * arrives, repeat while new orders are unanswered, and "(2) New orders" in the
 * browser tab title. Works while the board is open; push notifications for a
 * closed app need Cloud Functions (spec §9.4).
 */
import { useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'
import { newArrivals, shouldRepeat, tabTitle } from './alerts'
import { useAlertSettings } from './alertSettings'
import { playChime, soundAllowed, vibrate } from './chime'

/** How often the repeat check runs. The repeat itself is 60 or 120 s. */
const CHECK_EVERY_MS = 5_000

export function useOrderAlert(pendingIds: string[] | null, storeName: string | null) {
  const settings = useAlertSettings()
  const seen = useRef<Set<string> | null>(null)
  const lastChimeAt = useRef<number | null>(null)
  const pendingCount = pendingIds?.length ?? 0
  const [allowed, setAllowed] = useState(soundAllowed)

  const ring = () => {
    if (settings.sound) playChime()
    if (settings.vibrate) vibrate()
    lastChimeAt.current = Date.now()
  }

  // New arrivals: ring at once. The first list after opening is only remembered.
  useEffect(() => {
    if (pendingIds === null) return
    const fresh = newArrivals(seen.current, pendingIds)
    seen.current = new Set(pendingIds)
    if (fresh.length > 0) ring()
    if (pendingIds.length === 0) lastChimeAt.current = null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingIds?.join(',')])

  // Repeat while new orders wait.
  useEffect(() => {
    const timer = setInterval(() => {
      if (shouldRepeat({ pendingCount, repeatSeconds: settings.repeatSeconds, lastChimeAt: lastChimeAt.current, now: Date.now() })) {
        // A repeat needs a first chime to count from: orders waiting when the board opened start the clock now.
        if (lastChimeAt.current === null) lastChimeAt.current = Date.now()
        else ring()
      }
    }, CHECK_EVERY_MS)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCount, settings.repeatSeconds, settings.sound, settings.vibrate])

  // Browser tab title with the count of new orders.
  useEffect(() => {
    if (Platform.OS !== 'web' || !storeName || typeof document === 'undefined') return
    document.title = tabTitle(pendingCount, storeName)
  }, [pendingCount, storeName])
  useEffect(
    () => () => {
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = 'Klick&Kolleka Store'
    },
    [],
  )

  // Browsers: notice the first tap anywhere, so the "turn on sounds" notice goes away.
  useEffect(() => {
    if (allowed || Platform.OS !== 'web' || typeof window === 'undefined') return
    const onTap = () => setAllowed(true)
    window.addEventListener('pointerdown', onTap, { once: true })
    window.addEventListener('keydown', onTap, { once: true })
    return () => {
      window.removeEventListener('pointerdown', onTap)
      window.removeEventListener('keydown', onTap)
    }
  }, [allowed])

  return {
    /** Show "Tap to turn on order sounds" (browser only, sound on, no tap yet). */
    needsTap: settings.sound && !allowed,
    soundOn: settings.sound,
  }
}
