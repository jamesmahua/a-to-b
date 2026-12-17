/**
 * Plays the new-order chime and vibrates phones. One audio player for the
 * whole app, created on first use.
 *
 * Browsers only allow sound after the person has tapped the page once
 * ("user activation"). `soundAllowed()` reports that, so the board can show
 * "Tap to turn on order sounds" until it's true. Phones have no such rule.
 */
import { Platform, Vibration } from 'react-native'
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio'
import { VIBRATION_PATTERN } from './alerts'

let player: AudioPlayer | null = null

function getPlayer(): AudioPlayer {
  if (!player) {
    // Ring even when an iPhone's silent switch is on: a missed order costs the store money.
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined)
    player = createAudioPlayer(require('../../assets/sounds/new-order.wav'))
    player.volume = 1
  }
  return player
}

/** True when the browser will let us play sound (always true on phones). */
export function soundAllowed(): boolean {
  if (Platform.OS !== 'web') return true
  const activation = (globalThis.navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })?.userActivation
  // Older browsers without the API: assume yes; worst case the chime is silent.
  return activation ? activation.hasBeenActive : true
}

export function playChime(): void {
  try {
    const p = getPlayer()
    void p
      .seekTo(0)
      .catch(() => undefined)
      .finally(() => p.play())
  } catch {
    // Audio unavailable: the tab title and the red card still show the order.
  }
}

export function vibrate(): void {
  if (Platform.OS === 'web') return
  Vibration.vibrate(VIBRATION_PATTERN)
}
