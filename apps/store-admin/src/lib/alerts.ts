/**
 * New-order alert logic, kept free of React, audio and storage so it can be
 * unit-tested (alerts.test.ts). The hook in useOrderAlert.ts does the side effects.
 */

/** How often the chime repeats while a new order is unanswered. 0 = play once only. */
export const REPEAT_OPTIONS = [0, 60, 120] as const
export type RepeatSeconds = (typeof REPEAT_OPTIONS)[number]

export const REPEAT_LABELS: Record<RepeatSeconds, string> = {
  0: 'Once only',
  60: 'Every minute',
  120: 'Every 2 minutes',
}

/** Saved per device (phone, tablet or browser), not per store. */
export interface AlertSettings {
  sound: boolean
  repeatSeconds: RepeatSeconds
  vibrate: boolean
}

export const DEFAULT_ALERT_SETTINGS: AlertSettings = { sound: true, repeatSeconds: 60, vibrate: true }

/** Reads saved settings, falling back to the defaults for anything missing or broken. */
export function parseAlertSettings(raw: string | null | undefined): AlertSettings {
  if (!raw) return { ...DEFAULT_ALERT_SETTINGS }
  try {
    const v = JSON.parse(raw) as Partial<AlertSettings>
    return {
      sound: typeof v.sound === 'boolean' ? v.sound : DEFAULT_ALERT_SETTINGS.sound,
      vibrate: typeof v.vibrate === 'boolean' ? v.vibrate : DEFAULT_ALERT_SETTINGS.vibrate,
      repeatSeconds: (REPEAT_OPTIONS as readonly number[]).includes(v.repeatSeconds as number)
        ? (v.repeatSeconds as RepeatSeconds)
        : DEFAULT_ALERT_SETTINGS.repeatSeconds,
    }
  } catch {
    return { ...DEFAULT_ALERT_SETTINGS }
  }
}

/**
 * Which waiting orders are new since the last look. `seen === null` means this
 * is the first list after opening the board: nothing counts as new then, so
 * opening the page never rings for orders that were already there.
 */
export function newArrivals(seen: ReadonlySet<string> | null, pendingIds: readonly string[]): string[] {
  if (seen === null) return []
  return pendingIds.filter((id) => !seen.has(id))
}

/**
 * Whether to ring again for orders still waiting. Rings when there is at least
 * one new order, repeat is on, and the last chime was `repeatSeconds` ago or more.
 */
export function shouldRepeat(opts: {
  pendingCount: number
  repeatSeconds: RepeatSeconds
  lastChimeAt: number | null
  now: number
}): boolean {
  const { pendingCount, repeatSeconds, lastChimeAt, now } = opts
  if (pendingCount === 0 || repeatSeconds === 0) return false
  if (lastChimeAt === null) return true
  return now - lastChimeAt >= repeatSeconds * 1000
}

/** Browser tab title: "(2) New orders · Mama Thandi's Spaza", or just the store name. */
export function tabTitle(pendingCount: number, storeName: string): string {
  if (pendingCount <= 0) return `${storeName} · Klick&Kolleka`
  return `(${pendingCount}) New ${pendingCount === 1 ? 'order' : 'orders'} · ${storeName}`
}

/** Vibration pattern for phones: buzz, pause, buzz (milliseconds). */
export const VIBRATION_PATTERN = [0, 400, 200, 400]
