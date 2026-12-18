/**
 * Which build is this? (v0.13.1) The hosting build sets EXPO_PUBLIC_APP_VERSION
 * (from `git describe --tags`, e.g. "v0.13.1", or "v0.13.1-2-g5b19cd2" for two
 * commits after the tag) and EXPO_PUBLIC_APP_COMMIT (short commit). Local
 * `npm run dev:*` leaves them unset, so the app says "dev".
 *
 * Shown: small grey text under the login screen, once in the browser console,
 * and (added by scripts/build-hosting.mjs) a <meta name="kk-version"> tag in
 * each page's source plus https://<site>/version.json.
 */
export interface AppVersion {
  version: string
  commit: string | null
}

export function readAppVersion(env: { version?: string; commit?: string }): AppVersion {
  return { version: env.version?.trim() || 'dev', commit: env.commit?.trim() || null }
}

/** "v0.13.1 · 5b19cd2", or "dev" for a local build. */
export function versionLabel(v: AppVersion): string {
  if (v.version === 'dev') return 'dev'
  // git describe already ends in the commit ("-g5b19cd2") when it isn't a tagged commit.
  return v.commit && !v.version.endsWith(v.commit) ? `${v.version} · ${v.commit}` : v.version
}

// Read directly so Expo inlines the values at build time.
export const APP_VERSION: AppVersion = readAppVersion({
  version: process.env.EXPO_PUBLIC_APP_VERSION,
  commit: process.env.EXPO_PUBLIC_APP_COMMIT,
})
