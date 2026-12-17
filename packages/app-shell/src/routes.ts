import type { Role } from '@repo/types'

/**
 * Pure routing and wording helpers for log in / sign up. No React or Expo
 * imports, so they can be unit tested on their own (routes.test.ts).
 */

/**
 * Where to go after logging in or signing up. Only accepts paths inside this
 * app ("/checkout"), never full URLs, so a link can't bounce someone to another site.
 */
export function safeNextPath(next: string | string[] | undefined): string {
  const value = Array.isArray(next) ? next[0] : next
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : '/'
}

/** Keeps `next` when moving between log in and sign up. */
export function withNext(path: string, next: string): string {
  return next === '/' ? path : `${path}?next=${encodeURIComponent(next)}`
}

/**
 * Pages where almost everyone arriving is new, so a logged-out visitor sees
 * sign-up first (with "Log in" as the second option) instead of log in.
 * Everywhere else, log in comes first: those visitors are mostly returning users.
 */
export const SIGN_UP_FIRST: Partial<Record<Role, readonly string[]>> = {
  // "Apply to drive" on the landing page, WhatsApp and QR codes all point here.
  driver: ['/apply'],
  // "Register your store": shared links, the landing page and sales visits point here.
  store_admin: ['/setup'],
}

/**
 * Where to go after signing up when no `next` was given. A new store account
 * has nothing to run until it registers a store, so it goes straight to the
 * registration form; everyone else goes home. Also used when someone already
 * logged in opens a shared sign-up link (e.g. /store/register).
 */
export function afterSignUpPath(appRole: Role, next: string): string {
  if (next !== '/') return next
  return appRole === 'store_admin' ? '/setup' : '/'
}

/** Where a logged-out visitor to `path` is sent, keeping `next` so they come back. */
export function signedOutRoute(appRole: Role, path: string): string {
  const next = safeNextPath(path)
  const signUpFirst = appRole !== 'super_admin' && (SIGN_UP_FIRST[appRole] ?? []).includes(next)
  return withNext(signUpFirst ? '/register' : '/login', next)
}

/** Can people create their own account in this app? Super admins are set up by another super admin. */
export function canSelfSignUp(appRole: Role): boolean {
  return appRole !== 'super_admin'
}

/** Sign-up wording per app. */
export function signUpCopy(appRole: Role): { heading: string; phoneHint: string } {
  switch (appRole) {
    case 'driver':
      return { heading: 'Create your driver account', phoneHint: 'So we can reach you about your application and jobs.' }
    case 'store_admin':
      return {
        heading: 'Create your store account',
        phoneHint: 'So we can reach you about your store and orders. Next, you’ll tell us about your store.',
      }
    default:
      return { heading: 'Create your account', phoneHint: 'So we can SMS you about orders.' }
  }
}
