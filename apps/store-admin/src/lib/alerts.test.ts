import { describe, expect, it } from 'vitest'
import { DEFAULT_ALERT_SETTINGS, newArrivals, parseAlertSettings, shouldRepeat, tabTitle } from './alerts'

describe('parseAlertSettings', () => {
  it('uses the defaults when nothing is saved or the data is broken', () => {
    expect(parseAlertSettings(null)).toEqual(DEFAULT_ALERT_SETTINGS)
    expect(parseAlertSettings('not json')).toEqual(DEFAULT_ALERT_SETTINGS)
    expect(DEFAULT_ALERT_SETTINGS).toEqual({ sound: true, repeatSeconds: 60, vibrate: true })
  })

  it('keeps valid saved values and fixes invalid ones', () => {
    expect(parseAlertSettings('{"sound":false,"repeatSeconds":120,"vibrate":false}')).toEqual({
      sound: false,
      repeatSeconds: 120,
      vibrate: false,
    })
    expect(parseAlertSettings('{"sound":"yes","repeatSeconds":45}')).toEqual(DEFAULT_ALERT_SETTINGS)
  })
})

describe('newArrivals', () => {
  it('never rings for orders already there when the board opens', () => {
    expect(newArrivals(null, ['a', 'b'])).toEqual([])
  })

  it('returns only orders not seen before', () => {
    expect(newArrivals(new Set(['a']), ['a', 'b', 'c'])).toEqual(['b', 'c'])
    expect(newArrivals(new Set(['a', 'b']), ['a'])).toEqual([])
  })
})

describe('shouldRepeat', () => {
  const now = 1_000_000
  it('repeats only while orders wait and repeat is on', () => {
    expect(shouldRepeat({ pendingCount: 0, repeatSeconds: 60, lastChimeAt: null, now })).toBe(false)
    expect(shouldRepeat({ pendingCount: 2, repeatSeconds: 0, lastChimeAt: null, now })).toBe(false)
  })

  it('waits the chosen time since the last chime', () => {
    expect(shouldRepeat({ pendingCount: 1, repeatSeconds: 60, lastChimeAt: now - 59_000, now })).toBe(false)
    expect(shouldRepeat({ pendingCount: 1, repeatSeconds: 60, lastChimeAt: now - 60_000, now })).toBe(true)
    expect(shouldRepeat({ pendingCount: 1, repeatSeconds: 120, lastChimeAt: now - 90_000, now })).toBe(false)
    expect(shouldRepeat({ pendingCount: 1, repeatSeconds: 60, lastChimeAt: null, now })).toBe(true)
  })
})

describe('tabTitle', () => {
  it('shows the count of new orders', () => {
    expect(tabTitle(0, 'Mama Thandi’s Spaza')).toBe('Mama Thandi’s Spaza · Klick&Kolleka')
    expect(tabTitle(1, 'Mama Thandi’s Spaza')).toBe('(1) New order · Mama Thandi’s Spaza')
    expect(tabTitle(3, 'Mama Thandi’s Spaza')).toBe('(3) New orders · Mama Thandi’s Spaza')
  })
})
