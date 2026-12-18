import { useState } from 'react'
import { Platform } from 'react-native'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { ROLE_APPS } from '@repo/types'
import { friendlyAuthError, sendPasswordReset, signInWithEmail, signInWithGoogle, useAuth } from '@repo/firebase'
import { canSelfSignUp, safeNextPath, withNext } from './routes'
import { AppText, Button, Card, Notice, Screen, Stack, TextField } from '@repo/ui'
import { APP_VERSION, versionLabel } from './version'

/** The same login screen in all four apps. Each app's role decides the title. */
export function LoginScreen() {
  const { appRole, access } = useAuth()
  const router = useRouter()
  const { next } = useLocalSearchParams<{ next?: string }>()
  const afterLogin = safeNextPath(next)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const canSignUp = canSelfSignUp(appRole)

  async function handleLogin() {
    setError(null)
    setNotice(null)
    if (!email || !password) {
      setError('Please enter your email and password.')
      return
    }
    setBusy(true)
    try {
      await signInWithEmail(email, password)
      router.replace(afterLogin)
    } catch (e) {
      setError(friendlyAuthError(e))
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogle() {
    setError(null)
    try {
      // Login only: new Google users go through sign-up, where they accept the terms.
      await signInWithGoogle(appRole === 'super_admin' ? 'customer' : appRole, { acceptedTerms: false, marketingOptIn: false })
      router.replace(afterLogin)
    } catch (e) {
      setError(
        (e as { code?: string }).code === 'terms-required'
          ? 'No account yet for that Google address. Please sign up first.'
          : friendlyAuthError(e),
      )
    }
  }

  async function handleReset() {
    setError(null)
    if (!email) {
      setError('Type your email above, then tap “Forgot password?” again.')
      return
    }
    try {
      await sendPasswordReset(email)
      setNotice('If there’s an account with that email, a reset link is on its way.')
    } catch (e) {
      setError(friendlyAuthError(e))
    }
  }

  // Already logged in to this app (e.g. an old link or the back button): carry on.
  if (access === 'allowed') return <Redirect href={afterLogin} />

  return (
    <Screen centered maxWidth={420}>
      <Stack gap={1}>
        <AppText variant="title" center>
          {ROLE_APPS[appRole].appName}
        </AppText>
        <AppText variant="small" center>
          Click it. Get it.
        </AppText>
      </Stack>

      <Card>
        <AppText variant="heading">Log in</AppText>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          onSubmitEditing={handleLogin}
        />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {notice ? <Notice tone="success">{notice}</Notice> : null}
        <Button label="Log in" onPress={handleLogin} loading={busy} />
        {Platform.OS === 'web' ? <Button label="Continue with Google" variant="secondary" onPress={handleGoogle} /> : null}
        <Button label="Forgot password?" variant="ghost" onPress={handleReset} />
      </Card>

      {canSignUp ? (
        <Stack gap={2}>
          <AppText variant="small" center>
            New here?
          </AppText>
          <Button
            label="Create an account"
            variant="secondary"
            onPress={() => router.replace(withNext('/register', afterLogin))}
          />
        </Stack>
      ) : null}

      {/* Which build this is (v0.13.1): handy when testing on several phones. */}
      <AppText variant="small" center style={{ opacity: 0.6 }} selectable>
        Klick&Kolleka {versionLabel(APP_VERSION)}
      </AppText>
    </Screen>
  )
}
