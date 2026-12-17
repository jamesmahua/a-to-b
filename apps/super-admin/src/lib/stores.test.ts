import { describe, expect, it } from 'vitest'
import type { Store, StoreApproval } from '@repo/types'
import { decisionLine, groupStores, hoursLine, isResent, storeReviewError, waitingStores } from './stores'

const at = (iso: string) => ({ toDate: () => new Date(iso) }) as never
const store = (id: string, approval: StoreApproval, extra: Partial<Store> = {}): Store =>
  ({ id, name: id, approval, updatedAt: at('2026-12-10T10:00:00Z'), review: null, ...extra }) as Store

describe('groupStores', () => {
  it('puts each store in its tab, waiting oldest first', () => {
    const groups = groupStores([
      store('newer', 'pending', { updatedAt: at('2026-12-16T10:00:00Z') }),
      store('older', 'pending', { updatedAt: at('2026-12-01T10:00:00Z') }),
      store('live', 'approved'),
      store('paused', 'suspended'),
      store('no', 'rejected'),
    ])
    expect(groups.waiting.map((s) => s.id)).toEqual(['older', 'newer'])
    expect(groups.approved.map((s) => s.id).sort()).toEqual(['live', 'paused'])
    expect(groups.rejected.map((s) => s.id)).toEqual(['no'])
    expect(waitingStores([store('a', 'pending'), store('b', 'approved')])).toBe(1)
  })
})

describe('isResent and decisionLine', () => {
  const rejected = { decidedBy: 'a', decidedByName: 'Tumi', decidedAt: at('2026-12-15T08:00:00Z'), rejectReason: 'unreachable' as const }
  it('spots a store sent again after a rejection', () => {
    expect(isResent({ approval: 'pending', review: rejected })).toBe(true)
    expect(isResent({ approval: 'pending', review: null })).toBe(false)
    expect(isResent({ approval: 'rejected', review: rejected })).toBe(false)
  })
  it('describes the last decision', () => {
    const when = () => '15 Dec, 10:00'
    expect(decisionLine({ approval: 'pending', review: rejected }, when)).toBe(
      'Rejected (Couldn’t reach the store) by Tumi, 15 Dec, 10:00',
    )
    expect(decisionLine({ approval: 'approved', review: { ...rejected, rejectReason: null } }, when)).toBe('Approved by Tumi, 15 Dec, 10:00')
    expect(decisionLine({ approval: 'approved', review: null }, when)).toBeNull()
  })
})

describe('storeReviewError', () => {
  it('explains what happened in plain words', () => {
    expect(storeReviewError({ problem: 'not_waiting' })).toContain('already decided')
    expect(storeReviewError({ code: 'permission-denied' })).toContain('Only super admins')
    expect(storeReviewError(new Error('x'))).toBe('That didn’t save. Please try again.')
  })
})

describe('hoursLine', () => {
  it('runs days with the same hours together', () => {
    const wk = { open: '08:00', close: '17:00' }
    expect(
      hoursLine({ mon: wk, tue: wk, wed: wk, thu: wk, fri: wk, sat: { open: '09:00', close: '13:00' }, sun: null }),
    ).toBe('Mon–Fri 08:00–17:00 · Sat 09:00–13:00 · Sun closed')
    expect(hoursLine({ mon: null, tue: null, wed: null, thu: null, fri: null, sat: null, sun: null })).toBe('Mon–Sun closed')
  })
})
