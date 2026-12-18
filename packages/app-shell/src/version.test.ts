import { describe, expect, it } from 'vitest'
import { readAppVersion, versionLabel } from './version'

describe('version stamp', () => {
  it('says dev when the build sets nothing', () => {
    expect(versionLabel(readAppVersion({}))).toBe('dev')
    expect(versionLabel(readAppVersion({ version: ' ', commit: 'abc1234' }))).toBe('dev')
  })
  it('shows the tag and commit', () => {
    expect(versionLabel(readAppVersion({ version: 'v0.13.1', commit: '5b19cd2' }))).toBe('v0.13.1 · 5b19cd2')
  })
  it('does not repeat the commit when git describe already has it', () => {
    expect(versionLabel(readAppVersion({ version: 'v0.13.1-2-g5b19cd2', commit: '5b19cd2' }))).toBe('v0.13.1-2-g5b19cd2')
  })
})
