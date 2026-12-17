/**
 * Branding section logic (spec §10.5 step 6, v0.13.0), kept free of React and
 * Firebase so it can be unit tested (branding.test.ts).
 */
import { isBrandingOpen, type BrandingRequest } from '@repo/types'

export type BrandingTab = 'open' | 'done'

export const BRANDING_TABS: { value: BrandingTab; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
]

const ms = (r: BrandingRequest) => r.createdAt?.toDate?.().getTime() ?? Number.MAX_SAFE_INTEGER

/** Open: oldest first (first come, first served). Done: newest first. */
export function groupBranding(requests: BrandingRequest[]): Record<BrandingTab, BrandingRequest[]> {
  return {
    open: requests.filter((r) => isBrandingOpen(r.status)).sort((a, b) => ms(a) - ms(b)),
    done: requests.filter((r) => !isBrandingOpen(r.status)).sort((a, b) => ms(b) - ms(a)),
  }
}

/** New requests nobody has picked up yet: the count on the Branding tab. */
export const newBrandingCount = (requests: BrandingRequest[]): number => requests.filter((r) => r.status === 'requested').length
