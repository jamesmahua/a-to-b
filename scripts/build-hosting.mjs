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
 *
 * Version stamp (v0.13.1): the build reads `git describe --tags` (e.g. "v0.13.1")
 * and the short commit, passes them to the apps (shown under the login screen
 * and in the browser console), adds <meta name="kk-version"> to every page and
 * writes hosting/version.json. Uncommitted changes add "-dirty".
 */
import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const out = join(root, 'hosting')

const APPS = [
  { dir: 'apps/customer', path: 'shop' },
  { dir: 'apps/store-admin', path: 'store' },
  { dir: 'apps/driver', path: 'driver' },
  { dir: 'apps/super-admin', path: 'admin' },
]

const git = (args) => {
  try {
    return execSync(`git ${args}`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}
const version = git('describe --tags --always --dirty') || 'unknown'
const commit = git('rev-parse --short HEAD') || 'unknown'
const builtAt = new Date().toISOString()
console.log(`Building Klick&Kolleka ${version} (${commit})`)

// process.env wins over .env files in Expo, so these override .env.local.
const env = {
  ...process.env,
  EXPO_PUBLIC_USE_EMULATORS: 'false',
  EXPO_PUBLIC_DEMO_MODE: 'true',
  EXPO_PUBLIC_APP_VERSION: version,
  EXPO_PUBLIC_APP_COMMIT: commit,
}

/** Adds <meta name="kk-version"> right after <head> in every .html file under dir. */
function stampHtml(dir) {
  const tag = `<meta name="kk-version" content="${version} · ${commit} · built ${builtAt}" />`
  for (const name of readdirSync(dir)) {
    const file = join(dir, name)
    if (statSync(file).isDirectory()) stampHtml(file)
    else if (name.endsWith('.html')) {
      const html = readFileSync(file, 'utf8')
      if (!html.includes('name="kk-version"')) writeFileSync(file, html.replace(/<head>/i, `<head>${tag}`))
    }
  }
}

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

stampHtml(out)
writeFileSync(join(out, 'version.json'), JSON.stringify({ version, commit, builtAt }, null, 2) + '\n')

console.log(`\n✔ hosting/ is ready (${version}, ${commit}). Next: npm run deploy:hosting`)
console.log('  Check after deploying: https://a-two-b.web.app/version.json')
