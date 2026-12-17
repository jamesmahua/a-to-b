import { describe, expect, it } from 'vitest'
import { ADMIN_CANCEL_REASONS, ADMIN_CANCEL_REASON_LABELS, ADMIN_CANCEL_REASON_TEXT, isAdminCancelReason, needsDemoRefund } from './order'

describe('cancelling and refunds', () => {
  it('refunds only paid demo orders', () => {
    expect(needsDemoRefund({ payment: { provider: 'demo', status: 'paid', reference: 'DEMO-1' } })).toBe(true)
    expect(needsDemoRefund({ payment: { provider: 'demo', status: 'unpaid', reference: null } })).toBe(false)
    expect(needsDemoRefund({ payment: { provider: 'demo', status: 'refunded', reference: 'DEMO-1' } })).toBe(false)
    expect(needsDemoRefund({ payment: { provider: 'peach', status: 'paid', reference: 'P-1' } })).toBe(false)
  })

  it('has a label and a customer sentence for every reason', () => {
    for (const r of ADMIN_CANCEL_REASONS) {
      expect(ADMIN_CANCEL_REASON_LABELS[r]).toBeTruthy()
      expect(ADMIN_CANCEL_REASON_TEXT[r]).toBeTruthy()
    }
    expect(isAdminCancelReason('no_driver')).toBe(true)
    expect(isAdminCancelReason('changed my mind')).toBe(false)
    expect(isAdminCancelReason(null)).toBe(false)
  })
})
