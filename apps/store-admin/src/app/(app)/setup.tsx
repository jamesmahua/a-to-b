import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native'
import { Redirect, useRouter } from 'expo-router'
import { getDocs, query, where } from 'firebase/firestore'
import { registerStore, suburbsCol, updateStoreRegistration, useAuth } from '@repo/firebase'
import {
  MAX_DELIVERY_SUBURBS,
  STORE_DESCRIPTION_MAX,
  STORE_OFFER_CHOICES,
  STORE_OFFER_HINTS,
  STORE_OFFER_LABELS,
  offerChoiceOf,
  offersFromChoice,
  STORE_VENDOR_TERMS_VERSION,
  WEEKDAYS,
  canEditRegistration,
  type Suburb,
  type Weekday,
} from '@repo/types'
import { AppText, Button, Card, Checkbox, Notice, Screen, TextField, theme } from '@repo/ui'
import { ChoiceChips } from '../../components/ChoiceChips'
import { ScreenHeader } from '../../components/ScreenHeader'
import { useMyStore } from '../../lib/hooks'
import {
  STORE_TYPE_OPTIONS,
  WEEKDAY_LABELS,
  copyMondayToAll,
  emptyForm,
  formFromStore,
  needsTermsAcceptance,
  suburbsWording,
  toRegistrationInput,
  toggleDeliverySuburb,
  validateRegistration,
  withOwnSuburb,
  type RegisterErrors,
  type RegisterForm,
} from '../../lib/register'

/**
 * Register your store (spec §10.3, v0.12.0). URL: /setup
 * New: sends the store for approval and links it to the account in one go.
 * Pending: the same form, prefilled, to fix anything before K&K decides.
 * Rejected: the same form with K&K's note on top, to fix and send again (v0.13.0).
 * Approved or suspended: back to the board (the rules refuse edits anyway).
 */
export default function Setup() {
  const router = useRouter()
  const { user } = useAuth()
  const myStore = useMyStore()
  const store = myStore.status === 'ready' ? myStore.store : null
  const editing = !!store && canEditRegistration(store.approval)
  const resending = store?.approval === 'rejected'

  const [form, setForm] = useState<RegisterForm>(emptyForm)
  const [errors, setErrors] = useState<RegisterErrors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Prefill once when editing a pending store.
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || !store || !editing) return
    prefilled.current = true
    setForm(formFromStore(store))
  }, [store, editing])

  // Suburbs: the same list the customer and driver apps use (pilot area).
  const [suburbs, setSuburbs] = useState<Suburb[] | null>(null)
  useEffect(() => {
    getDocs(query(suburbsCol(), where('active', '==', true)))
      .then((snap) => setSuburbs(snap.docs.map((d) => d.data()).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))))
      .catch(() => setSuburbs([]))
  }, [])
  const suburbOptions = useMemo(() => (suburbs ?? []).map((s) => ({ value: s.id, label: s.name })), [suburbs])

  if (myStore.status === 'loading' || (myStore.status === 'ready' && editing && !prefilled.current && !form.name)) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenHeader title="Register your store" />
        <Screen centered maxWidth={480}>
          <ActivityIndicator color={theme.color.textStrong} />
        </Screen>
      </View>
    )
  }
  // Already approved (or decided): nothing to register.
  if (store && !editing) return <Redirect href="/" />

  const termsRequired = !store || needsTermsAcceptance(store)

  const set = <K extends keyof RegisterForm>(key: K, value: RegisterForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }
  const setDay = (d: Weekday, change: Partial<RegisterForm['hours'][Weekday]>) => {
    setForm((f) => ({ ...f, hours: { ...f.hours, [d]: { ...f.hours[d], ...change } } }))
    setErrors((e) => ({ ...e, [`hours.${d}`]: undefined, hours: undefined }))
  }

  const submit = async () => {
    const found = validateRegistration(form, suburbs ?? [], termsRequired)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      setSaveError('Please fix the answers marked in red.')
      return
    }
    if (!user) return
    setSaving(true)
    setSaveError(null)
    try {
      const input = toRegistrationInput(form, suburbs ?? [])
      if (store && editing) {
        await updateStoreRegistration(user.uid, store.id, input, {
          verticalChanged: store.vertical !== input.vertical,
          acceptTerms: termsRequired,
          resend: resending,
        })
      } else {
        await registerStore(user.uid, input)
      }
      router.replace('/')
    } catch (e) {
      const code = (e as { code?: string }).code
      setSaveError(
        code === 'permission-denied'
          ? 'We couldn’t save this. If K&K has already reviewed your store, go back to see what’s next.'
          : 'We couldn’t send this. Check your connection and try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  const err = (k: keyof RegisterErrors) => errors[k] ?? null

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={resending ? 'Fix and send again' : editing ? 'Edit your store details' : 'Register your store'} />
      <Screen maxWidth={640}>
        {resending && store?.approvalNote ? <Notice tone="info">{store.approvalNote}</Notice> : null}
        <AppText>
          {resending
            ? 'Update what needs fixing, then send your store to us again.'
            : editing
              ? 'You can change anything until we’ve reviewed your store.'
              : 'Tell us about your store. We’ll check your details, help you add your products and get you selling.'}
        </AppText>

        {/* About your store */}
        <Card>
          <AppText variant="heading">About your store</AppText>
          <TextField
            label="Store name"
            value={form.name}
            onChangeText={(t) => set('name', t)}
            placeholder="e.g. Bra Sizwe’s Kitchen"
            maxLength={80}
            error={err('name')}
            hint="The name customers will see."
          />
          <ChoiceChips
            label="What kind of store is it?"
            options={STORE_TYPE_OPTIONS}
            selected={form.vertical ? [form.vertical] : []}
            onToggle={(v) => set('vertical', v)}
            hint={form.vertical ? STORE_TYPE_OPTIONS.find((o) => o.value === form.vertical)?.hint : 'Pick the closest one.'}
            error={err('vertical')}
          />
          <TextField
            label="Short description (optional)"
            value={form.description}
            onChangeText={(t) => set('description', t)}
            placeholder="What you sell, what you’re known for"
            maxLength={STORE_DESCRIPTION_MAX}
            multiline
            error={err('description')}
            hint={`${form.description.length}/${STORE_DESCRIPTION_MAX}`}
          />
          <TextField
            label="Store phone number"
            value={form.phone}
            onChangeText={(t) => set('phone', t)}
            placeholder="082 123 4567"
            keyboardType="phone-pad"
            autoComplete="tel"
            error={err('phone')}
            hint="For K&K and drivers to reach the store. Customers don’t see it."
          />
        </Card>

        {/* Where you are */}
        <Card>
          <AppText variant="heading">Where you are</AppText>
          <TextField
            label="Street address"
            value={form.line1}
            onChangeText={(t) => set('line1', t)}
            placeholder="12 Mia St"
            autoComplete="street-address"
            error={err('line1')}
            hint="Where drivers collect orders."
          />
          <TextField
            label="Building, shop number or landmark (optional)"
            value={form.line2}
            onChangeText={(t) => set('line2', t)}
            placeholder="Shop 4, next to the taxi rank"
            error={err('line2')}
          />
          {suburbs === null ? <ActivityIndicator color={theme.color.textStrong} /> : null}
          {suburbs && suburbs.length > 0 ? (
            <ChoiceChips
              label="Suburb"
              options={suburbOptions}
              selected={form.suburbId ? [form.suburbId] : []}
              onToggle={(id) => {
                setForm((f) => withOwnSuburb(f, id))
                setErrors((e) => ({ ...e, suburbId: undefined, deliverySuburbIds: undefined }))
              }}
              error={err('suburbId')}
            />
          ) : null}
          <AppText variant="small">
            We’re starting in a few East Rand suburbs. If yours isn’t listed, register anyway with the nearest one and
            tell us in the description: we’re adding areas as we grow.
          </AppText>
        </Card>

        {/* What the store offers (v0.15.0) */}
        <Card>
          <AppText variant="heading">What do you offer?</AppText>
          <ChoiceChips
            label="How customers get their order"
            options={STORE_OFFER_CHOICES.map((c) => ({ value: c, label: STORE_OFFER_LABELS[c] }))}
            selected={[offerChoiceOf(form.offers)]}
            onToggle={(c) => set('offers', offersFromChoice(c))}
            hint={`${STORE_OFFER_HINTS[offerChoiceOf(form.offers)]} You can change this later in Settings.`}
          />
        </Card>

        {/* Delivery area (or, for collection-only stores, where customers come from) */}
        <Card>
          <AppText variant="heading">{suburbsWording(form.offers).heading}</AppText>
          {suburbs && suburbs.length > 0 ? (
            <ChoiceChips
              multi
              label={`${suburbsWording(form.offers).label} (${form.deliverySuburbIds.length} of up to ${MAX_DELIVERY_SUBURBS})`}
              options={suburbOptions}
              selected={form.deliverySuburbIds}
              onToggle={(id) => {
                set('deliverySuburbIds', toggleDeliverySuburb(form.deliverySuburbIds, id))
              }}
              hint={
                form.deliverySuburbIds.length >= MAX_DELIVERY_SUBURBS
                  ? `That’s the most for now. Untick one to choose another.`
                  : suburbsWording(form.offers).hint
              }
              error={err('deliverySuburbIds')}
            />
          ) : null}
        </Card>

        {/* Opening hours */}
        <Card>
          <AppText variant="heading">Opening hours</AppText>
          <AppText variant="small">When customers can order. Use times like 08:00 and 18:00.</AppText>
          {WEEKDAYS.map((d) => {
            const h = form.hours[d]
            const dayError = errors[`hours.${d}`]
            return (
              <View key={d} style={styles.dayRow}>
                <View style={styles.dayHead}>
                  <AppText variant="label" style={{ flex: 1 }}>
                    {WEEKDAY_LABELS[d]}
                  </AppText>
                  <AppText variant="small">{h.open ? 'Open' : 'Closed'}</AppText>
                  <Switch
                    accessibilityLabel={`${WEEKDAY_LABELS[d]} open`}
                    value={h.open}
                    onValueChange={(open) => setDay(d, { open })}
                    trackColor={{ false: theme.color.borderStrong, true: theme.color.success }}
                  />
                </View>
                {h.open ? (
                  <View style={styles.times}>
                    <View style={{ flex: 1 }}>
                      <TextField
                        label="Opens"
                        value={h.from}
                        onChangeText={(t) => setDay(d, { from: t })}
                        inputMode="numeric"
                        maxLength={5}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <TextField
                        label="Closes"
                        value={h.to}
                        onChangeText={(t) => setDay(d, { to: t })}
                        inputMode="numeric"
                        maxLength={5}
                      />
                    </View>
                  </View>
                ) : null}
                {dayError ? (
                  <AppText variant="small" style={{ color: theme.color.danger }}>
                    {dayError}
                  </AppText>
                ) : null}
              </View>
            )
          })}
          {errors.hours ? (
            <AppText variant="small" style={{ color: theme.color.danger }}>
              {errors.hours}
            </AppText>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => setForm((f) => ({ ...f, hours: copyMondayToAll(f.hours) }))}
            style={styles.linkButton}
          >
            <AppText variant="label">Copy Monday to every day</AppText>
          </Pressable>
        </Card>

        {/* Vendor terms */}
        {termsRequired ? (
          <Card>
            <AppText variant="heading">Vendor terms</AppText>
            <View style={{ gap: theme.space[1] }}>
              {[
                'Fees are shown openly to you and your customers. Your vendor agreement sets out exactly what you pay.',
                'Keep your prices and stock up to date, and only accept orders you can fulfil.',
                'You’re responsible for your products, including food safety and any licences your business needs.',
                'K&K may pause your store if there are repeated complaints, and will tell you why.',
                'We keep your store and contact details to run Klick&Kolleka, and never sell them (POPIA).',
              ].map((line) => (
                <AppText key={line} variant="small">
                  • {line}
                </AppText>
              ))}
            </View>
            <AppText variant="small">We’ll send you the full vendor agreement to sign before your store goes live.</AppText>
            <Checkbox
              checked={form.acceptTerms}
              onChange={(v) => set('acceptTerms', v)}
              label={`I agree to the Klick&Kolleka vendor terms (version ${STORE_VENDOR_TERMS_VERSION}) and confirm I may register this store.`}
            />
            {errors.acceptTerms ? (
              <AppText variant="small" style={{ color: theme.color.danger }}>
                {errors.acceptTerms}
              </AppText>
            ) : null}
          </Card>
        ) : null}

        {saveError ? <Notice tone="danger">{saveError}</Notice> : null}
        <Button label={resending ? 'Send again' : editing ? 'Save changes' : 'Send for approval'} loading={saving} onPress={submit} />
        {!editing ? (
          <AppText variant="small" center>
            We don’t ask for ID numbers or bank details here. We’ll ask for banking details later, when it’s time to pay you.
          </AppText>
        ) : null}
      </Screen>
    </View>
  )
}

const styles = StyleSheet.create({
  dayRow: {
    gap: theme.space[2],
    paddingVertical: theme.space[2],
    borderTopWidth: 1,
    borderTopColor: theme.color.borderSubtle,
  },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: theme.space[2] },
  times: { flexDirection: 'row', gap: theme.space[3] },
  linkButton: { minHeight: theme.touch, justifyContent: 'center', alignSelf: 'flex-start' },
})
