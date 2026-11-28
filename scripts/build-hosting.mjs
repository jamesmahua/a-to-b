/**
 * Builds everything Firebase Hosting serves, into hosting/ (git-ignored):
 *
 *   hosting/            marketing site (Next.js static export)   → /
 *   hosting/shop/       customer app                              → /shop
 *   hosting/store/      store admin app                           → /store
 *   hosting/driver/     driver app                                → /driver
 *   hosting/admin/      super admin app                           → /admin
 *
 *   npm run build:hosting     then     npm run deploy:hosting
 *   npm run build:hosting -- --skip-web     (apps only; keeps no marketing site)
 *
 * The apps are built against the REAL Firebase project (emulators off) with the
 * demo banner on, whatever .env.local says. Firebase keys still come from each
 * app's .env.local (run `npm run env:sync` first).
 */
import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const out = join(root, 'hosting')

const APPS = [
  { dir: 'apps/customer', path: 'shop' },
  { dir: 'apps/store-admin', path: 'store' },
  { dir: 'apps/driver', path: 'driver' },
  { dir: 'apps/super-admin', path: 'admin' },
]

// process.env wins over .env files in Expo, so these override .env.local.
const env = { ...process.env, EXPO_PUBLIC_USE_EMULATORS: 'false', EXPO_PUBLIC_DEMO_MODE: 'true' }

const run = (cmd, cwd) => {
  console.log(`\n› ${cmd}   (${cwd.replace(root, '.') || '.'})`)
  execSync(cmd, { cwd, env, stdio: 'inherit' })
}

for (const app of APPS) {
  if (!existsSync(join(root, app.dir, '.env.local'))) {
    console.error(`✖ ${app.dir}/.env.local is missing. Run: npm run env:sync`)
    process.exit(1)
  }
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out)

// Marketing site → hosting/
if (process.argv.includes('--skip-web')) {
  console.log('\n(skipping the marketing site)')
} else {
  run('npx next build', join(root, 'apps/web'))
  cpSync(join(root, 'apps/web/out'), out, { recursive: true })
}

// Each Expo app → hosting/<path>/  (its app.json baseUrl already matches the path)
for (const app of APPS) {
  const dir = join(root, app.dir)
  run('npx expo export --platform web --clear', dir)
  cpSync(join(dir, 'dist'), join(out, app.path), { recursive: true })
}

console.log('\n✔ hosting/ is ready. Next: npm run deploy:hosting')
