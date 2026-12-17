import { describe, expect, it } from 'vitest'
import type { BrandingRequest } from '@repo/types'
import { groupBranding, newBrandingCount } from './branding'

const at = (iso: string) => ({ toDate: () => new Date(iso) }) as never
const req = (id: string, status: BrandingRequest['status'], iso: string) => ({ id, status, createdAt: at(iso) }) as unknown as BrandingRequest

describe('branding requests', () => {
  it('groups open (oldest first) and done (newest first)', () => {
    const g = groupBranding([
      req('a', 'requested', '2026-12-10T08:00:00Z'),
      req('b', 'in_print', '2026-12-01T08:00:00Z'),
      req('c', 'delivered', '2026-12-02T08:00:00Z'),
      req('d', 'cancelled', '2026-12-12T08:00:00Z'),
    ])
    expect(g.open.map((r) => r.id)).toEqual(['b', 'a'])
    expect(g.done.map((r) => r.id)).toEqual(['d', 'c'])
  })

  it('counts only new requests', () => {
    expect(newBrandingCount([req('a', 'requested', '2026-12-10T08:00:00Z'), req('b', 'quoted', '2026-12-10T08:00:00Z')])).toBe(1)
  })
})
