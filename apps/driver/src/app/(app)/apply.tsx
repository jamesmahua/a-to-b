import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { useRouter } from 'expo-router'
import { getDocs, query, where } from 'firebase/firestore'
import { submitDriverApplication, suburbsCol, updateDriverApplication, useAuth } from '@repo/firebase'
import type { Suburb } from '@repo/types'
import { AppText, Button, Card, Checkbox, Notice, Screen, Stack, TextField, theme } from '@repo/ui'
import { ChoiceChips } from '../../components/ChoiceChips'
import { DriverHeader } from '../../components/DriverHeader'
import {
  canEditApplication,
  DOCUMENT_OPTIONS,
  emptyForm,
  formFromDriver,
  isMotorised,
  licenceOptions,
  needsDocumentExpiry,
  toApplicationInput,
  validateApplication,
  VEHICLE_OPTIONS,
  type ApplyErrors,
  type ApplyForm,
} from '../../lib/apply'
import { useMyDriver } from '../../lib/hooks'

/**
 * Driver application (/driver/apply). A light, one-page form: about you, the
 * document that lets you work in SA, your vehicle, where you'll deliver, and
 * consent. Saves to drivers/{uid} as `applied`; K&K checks the real documents by
 * hand and approves in super admin (spec §10.2 step 2, §10.5 step 2).
 * Logged-out visitors are sent to log in / sign up first and brought back here.
 */
export default function ApplyScreen() {
  const { user, profile } = useAuth()
  const uid = user?.uid ?? ''
  const router = useRouter()
  const { driver, error: driverError } = useMyDriver(uid)

  const [form, setForm] = useState<ApplyForm>(() => emptyForm(profile ?? undefined))
  const [errors, setErrors] = useState<ApplyErrors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Prefill once from an application already sent (editing before approval).
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || driver === undefined) return
    prefilled.current = true
    if (driver) setForm(formFromDriver(driver))
    else if (profile) setForm((f) => ({ ...f, displayName: f.displayName || profile.displayName, phone: f.phone || (profile.phone ?? '') }))
  }, [driver, profile])

  // Delivery areas: the same suburb list the customer app uses.
  const [suburbs, setSuburbs] = useState<Suburb[] | null>(null)
  useEffect(() => {
    getDocs(query(suburbsCol(), where('active', '==', true)))
      .then((snap) => setSuburbs(snap.docs.map((d) => d.data()).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))))
      .catch(() => setSuburbs([]))
  }, [])
  const suburbOptions = useMemo(() => (suburbs ?? []).map((s) => ({ value: s.id, label: s.name })), [suburbs])

  const set = <K extends keyof ApplyForm>(key: K, value: ApplyForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const editing = !!driver
  const submit = async () => {
    const found = validateApplication(form, new Date())
    setErrors(found)
    if (Object.keys(found).length > 0) {
      setSaveError('Please fix the answers marked in red.')
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      const input = toApplicationInput(form, user?.email ?? null)
      if (editing) await updateDriverApplication(uid, input)
      else await submitDriverApplication(uid, input)
      router.replace('/')
    } catch {
      setSaveError('We couldn’t send your application. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const name = profile?.displayName ?? 'Driver'
  if (driver === undefined && !driverError) {
    return (
      <View style={{ flex: 1 }}>
        <DriverHeader name={name} summary="Application" />
        <Screen>
          <ActivityIndicator color={theme.color.textStrong} />
        </Screen>
      </View>
    )
  }

  if (!canEditApplication(driver ?? null)) {
    return (
      <View style={{ flex: 1 }}>
        <DriverHeader name={name} summary="Application" />
        <Screen>
          <Card>
            <AppText variant="heading">Your application has been decided</AppText>
            <AppText>K&K has already looked at your application, so it can’t be changed here.</AppText>
            <Button label="Back to the driver app" onPress={() => router.replace('/')} />
          </Card>
        </Screen>
      </View>
    )
  }

  const motorised = isMotorised(form.vehicleType)
  return (
    <View style={{ flex: 1 }}>
      <DriverHeader name={name} summary={editing ? 'Edit your application' : 'Apply to drive'} />
      <Screen>
        <Stack gap={5}>
          <View style={{ gap: theme.space[1] }}>
            <AppText variant="title">{editing ? 'Edit your application' : 'Apply to drive'}</AppText>
            <AppText variant="small">
              About 3 minutes. You don’t upload anything: we’ll check your documents with you in person or on a video call.
            </AppText>
          </View>

          {driverError ? <Notice tone="danger">{driverError}</Notice> : null}

          <Card>
            <AppText variant="heading">About you</AppText>
            <TextField label="Full name (as on your document)" value={form.displayName} onChangeText={(v) => set('displayName', v)} autoComplete="name" error={errors.displayName} />
            <TextField label="Cellphone number" value={form.phone} onChangeText={(v) => set('phone', v)} keyboardType="phone-pad" autoComplete="tel" error={errors.phone} />
            <TextField label="Date of birth" value={form.dateOfBirth} onChangeText={(v) => set('dateOfBirth', v)} placeholder="DD/MM/YYYY" hint="You need to be 18 or older." error={errors.dateOfBirth} />
          </Card>

          <Card>
            <AppText variant="heading">Your right to work in South Africa</AppText>
            <ChoiceChips
              label="Which document do you have?"
              options={DOCUMENT_OPTIONS}
              selected={form.documentType ? [form.documentType] : []}
              onToggle={(v) => set('documentType', v)}
              error={errors.documentType}
            />
            {needsDocumentExpiry(form.documentType) ? (
              <TextField label="Expiry date on the document" value={form.documentExpiry} onChangeText={(v) => set('documentExpiry', v)} placeholder="DD/MM/YYYY" error={errors.documentExpiry} />
            ) : null}
          </Card>

          <Card>
            <AppText variant="heading">Your vehicle</AppText>
            <ChoiceChips
              label="How will you deliver?"
              options={VEHICLE_OPTIONS}
              selected={form.vehicleType ? [form.vehicleType] : []}
              onToggle={(v) => setForm((f) => ({ ...f, vehicleType: v, licenceCode: null }))}
              hint={VEHICLE_OPTIONS.find((o) => o.value === form.vehicleType)?.hint}
              error={errors.vehicleType}
            />
            {motorised ? (
              <>
                <TextField label="Registration number" value={form.registration} onChangeText={(v) => set('registration', v)} autoCapitalize="characters" placeholder="e.g. ND 123-456 GP" error={errors.registration} />
                <ChoiceChips
                  label="Your driving licence"
                  options={licenceOptions(form.vehicleType)}
                  selected={form.licenceCode ? [form.licenceCode] : []}
                  onToggle={(v) => set('licenceCode', v)}
                  error={errors.licenceCode}
                />
                <TextField label="Licence expiry date" value={form.licenceExpiry} onChangeText={(v) => set('licenceExpiry', v)} placeholder="DD/MM/YYYY" error={errors.licenceExpiry} />
              </>
            ) : null}
          </Card>

          <Card>
            <AppText variant="heading">Where you’ll deliver</AppText>
            {suburbs === null ? (
              <ActivityIndicator color={theme.color.textStrong} />
            ) : (
              <ChoiceChips
                multi
                label="Pick the areas you’d like to work in"
                options={suburbOptions}
                selected={form.operatingSuburbIds}
                onToggle={(v) =>
                  set(
                    'operatingSuburbIds',
                    form.operatingSuburbIds.includes(v) ? form.operatingSuburbIds.filter((x) => x !== v) : [...form.operatingSuburbIds, v],
                  )
                }
                error={errors.operatingSuburbIds}
              />
            )}
          </Card>

          <Card>
            <Checkbox
              checked={form.consent}
              onChange={(v) => set('consent', v)}
              label="I agree that Klick&Kolleka may use these details, and the documents I show them, to check my identity, my right to work in South Africa and that I can make deliveries. I can ask to see, correct or delete my information at any time."
            />
            {errors.consent ? (
              <AppText variant="small" style={{ color: theme.color.danger }}>
                {errors.consent}
              </AppText>
            ) : null}
            <AppText variant="small">
              We only keep what we need. We don’t store your ID number or copies of your documents in the app.
            </AppText>
          </Card>

          {saveError ? <Notice tone="danger">{saveError}</Notice> : null}
          <Button label={editing ? 'Save changes' : 'Send my application'} loading={saving} onPress={submit} />
          <Button label="Cancel" variant="ghost" disabled={saving} onPress={() => router.replace('/')} />
        </Stack>
      </Screen>
    </View>
  )
}
