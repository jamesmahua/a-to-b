/**
 * Order-alert settings, saved on this device (AsyncStorage works on Android,
 * iOS and in the browser). Per device on purpose: the counter tablet can ring
 * while the owner's own phone stays quiet. One shared copy in memory, so the
 * header bell and the Settings screen always agree.
 */
import { useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { DEFAULT_ALERT_SETTINGS, parseAlertSettings, type AlertSettings } from './alerts'

const STORAGE_KEY = 'kk.store.alertSettings.v1'

let current: AlertSettings = { ...DEFAULT_ALERT_SETTINGS }
let loaded = false
let loading: Promise<void> | null = null
const listeners = new Set<(s: AlertSettings) => void>()

function load(): Promise<void> {
  if (loaded) return Promise.resolve()
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      current = parseAlertSettings(raw)
    })
    .catch(() => undefined) // storage unavailable (e.g. private mode): keep the defaults
    .finally(() => {
      loaded = true
      listeners.forEach((l) => l(current))
    })
  return loading
}

export function getAlertSettings(): AlertSettings {
  return current
}

export function updateAlertSettings(change: Partial<AlertSettings>): void {
  current = { ...current, ...change }
  listeners.forEach((l) => l(current))
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => undefined)
}

/** The current settings, live. Re-renders when they change anywhere in the app. */
export function useAlertSettings(): AlertSettings {
  const [settings, setSettings] = useState<AlertSettings>(current)
  useEffect(() => {
    listeners.add(setSettings)
    void load().then(() => setSettings(current))
    return () => {
      listeners.delete(setSettings)
    }
  }, [])
  return settings
}
