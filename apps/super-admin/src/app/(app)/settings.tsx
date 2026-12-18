import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { savePricing, useAuth, watchPricingConfig, watchPricingHistory, type Checker } from '@repo/firebase'
import {
  COLLECTION_FIELD_SHORT_LABELS,
  COLLECTION_PRICING_FIELDS,
  DELIVERY_PRICING_FIELDS,
  PRICING_FIELD_LABELS,
  pricingValuesOf,
  pricingWarnings,
  type Fulfilment,
  formatPricingValue,
  isPercentField,
  pricingChanges,
  pricingProblems,
  type PricingConfig,
  type PricingField,
  type PricingHistoryEntry,
  type PricingValues,
} from '@repo/types'
import { AppText, Button, Card, Notice, Screen, Sheet, TextField, theme } from '@repo/ui'
import { AdminHeader } from '../../components/AdminHeader'
import { formatWhen } from '../../lib/drivers'
import { formFrom, historyLines, pricingSaveError, readForm, sampleRows, type PricingForm } from '../../lib/pricing'

const HINTS: Record<PricingField, string> = {
  markupBps: 'Added to every product’s store price. The customer sees the higher price.',
  serviceFeeCents: 'Flat fee on each order (each store in a basket).',
  deliveryFeeCents: 'Flat fee on each order, one per store.',
  commissionBps: 'Taken from the store’s share. 0 = the customer pays K&K’s fees.',
  driverDeliveryShareBps: 'How much of the delivery fee goes to the driver. Tips always go to the driver.',
  collectionMarkupBps: 'Added to every product’s store price on collection orders.',
  collectionServiceFeeCents: 'Flat fee on each collection order (helps cover card fees). Usually lower than on delivery.',
  collectionCommissionBps: 'Taken from the store’s share on collection orders.',
}

const pick = (c: PricingConfig): PricingValues => pricingValuesOf(c)

/**
 * Settings → Pricing (spec §10.5 step 5, v0.13.0): the default rates every
 * order uses, for delivery orders and (v0.15.0) collection orders. Each save is
 * a new version with a history record. Orders already placed keep the fees they
 * were charged; checkout refuses an order priced with older fees. Per-store
 * rates come later.
 */
export default function SettingsScreen() {
  const { user, profile } = useAuth()
  const me: Checker | null = user ? { uid: user.uid, name: profile?.firstName || 'Admin' } : null

  const [config, setConfig] = useState<PricingConfig | null | undefined>(undefined)
  const [history, setHistory] = useState<PricingHistoryEntry[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<PricingForm | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => watchPricingConfig(setConfig, () => setLoadError('We couldn’t load pricing. Check your connection.')), [])
  useEffect(() => watchPricingHistory(setHistory, () => undefined), [])

  // Fill the form from the live config when it first loads, and again whenever
  // the version changes while nothing is being edited.
  const version = config?.version ?? null
  const [formVersion, setFormVersion] = useState<number | null>(null)
  const current = useMemo(() => (config ? pick(config) : null), [config])
  const dirty = !!(form && current && formVersion === version && JSON.stringify(form) !== JSON.stringify(formFrom(current)))
  useEffect(() => {
    if (!current || version === null) return
    if (formVersion !== version && !confirming) {
      setForm(formFrom(current))
      setFormVersion(version)
    }
  }, [current, version, formVersion, confirming])

  const read = form ? readForm(form) : null
  const values = read && 'values' in read ? read.values : null
  const problems = values ? pricingProblems(values) : {}
  const fieldError = (f: PricingField): string | null => {
    if (read && 'unreadable' in read && read.unreadable.includes(f)) {
      return isPercentField(f) ? 'Type a percentage, e.g. 12 or 12.5.' : 'Type an amount in rand, e.g. 15 or 15.50.'
    }
    return problems[f] ?? null
  }
  const warnings = values ? pricingWarnings(values) : {}
  const changes = current && values ? pricingChanges(current, values) : []
  const canSave = !!values && Object.keys(problems).length === 0 && changes.length > 0

  const save = async () => {
    if (!me || !values || version === null) return
    setSaving(true)
    setError(null)
    try {
      const v = await savePricing(values, me, version)
      setSaved(`Saved as version ${v}. New orders use these fees from now on.`)
      setConfirming(false)
    } catch (e) {
      setError(pricingSaveError(e))
      setConfirming(false)
      setFormVersion(null) // reload the form with whatever is live now
    } finally {
      setSaving(false)
    }
  }

  if (config === undefined || !form || !current) {
    return (
      <View style={{ flex: 1 }}>
        <AdminHeader title="Settings" />
        <Screen maxWidth={720}>
          {loadError ? <Notice tone="danger">{loadError}</Notice> : null}
          {config === null ? <Notice tone="danger">Pricing isn’t set up yet. Run the seed script.</Notice> : null}
          {!loadError && config !== null ? <ActivityIndicator color={theme.color.textStrong} /> : null}
        </Screen>
      </View>
    )
  }

  const field = (f: PricingField, label: string) => (
    <TextField
      key={f}
      label={`${label} (${isPercentField(f) ? '%' : 'R'})`}
      value={form[f]}
      onChangeText={(t) => {
        setSaved(null)
        setForm((prev) => (prev ? { ...prev, [f]: t } : prev))
      }}
      keyboardType="decimal-pad"
      hint={`${HINTS[f]} Now: ${formatPricingValue(f, current[f])}.${warnings[f] ? ` ⚠️ ${warnings[f]}` : ''}`}
      error={fieldError(f)}
    />
  )

  const summary = `Pricing version ${config!.version}${config!.updatedByName ? ` · saved by ${config!.updatedByName}, ${formatWhen(config!.updatedAt)}` : ''}`

  return (
    <View style={{ flex: 1 }}>
      <AdminHeader title="Settings" summary={summary} />
      <Screen maxWidth={720}>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {saved && !dirty ? <Notice tone="info">{saved}</Notice> : null}

        <Card>
          <AppText variant="heading">Delivery orders</AppText>
          <AppText variant="small">
            Default rates for every store. Orders already placed keep the fees they were charged. Per-store rates come later.
          </AppText>
          {DELIVERY_PRICING_FIELDS.map((f) => field(f, PRICING_FIELD_LABELS[f]))}
          {values ? <Sample title="A R150 delivery order" current={current} values={values} fulfilment="delivery" /> : null}
        </Card>

        <Card>
          <AppText variant="heading">Collection orders</AppText>
          <AppText variant="small">
            The customer orders ahead and collects at the counter: no delivery fee and no driver. These rates apply to
            every store that offers collection.
          </AppText>
          {COLLECTION_PRICING_FIELDS.map((f) => field(f, COLLECTION_FIELD_SHORT_LABELS[f]))}
          {values ? <Sample title="A R150 collection order" current={current} values={values} fulfilment="collection" /> : null}
        </Card>

        <View style={{ gap: theme.space[2] }}>
          <Button label={changes.length > 0 ? 'Save new pricing' : 'No changes yet'} disabled={!canSave || !me} onPress={() => setConfirming(true)} />
          {dirty ? (
            <Button
              label="Undo changes"
              variant="ghost"
              onPress={() => {
                setForm(formFrom(current))
                setError(null)
              }}
            />
          ) : null}
        </View>

        <Card>
          <AppText variant="heading">History</AppText>
          {historyLines(history).map((h) => (
            <View key={h.version} style={styles.history}>
              <AppText variant="label">
                Version {h.version} · {h.by}, {formatWhen(h.at)}
              </AppText>
              {h.changes.map((c) => (
                <AppText key={c} variant="small">
                  {c}
                </AppText>
              ))}
            </View>
          ))}
          {history.length === 0 ? <AppText variant="small">No saved versions yet.</AppText> : null}
        </Card>

        <Sheet
          visible={confirming}
          onClose={() => setConfirming(false)}
          title="Save new pricing?"
          footer={<Button label="Save and use for new orders" loading={saving} onPress={save} />}
        >
          {changes.map((c) => (
            <AppText key={c}>• {c}</AppText>
          ))}
          <AppText variant="small">
            New orders use these fees straight away. Customers checking out right now see the new total before they pay.
          </AppText>
        </Sheet>
      </Screen>
    </View>
  )
}

/** "Now vs new" for one R150 order, as delivery or collection. */
function Sample({
  title,
  current,
  values,
  fulfilment,
}: {
  title: string
  current: PricingValues
  values: PricingValues
  fulfilment: Fulfilment
}) {
  return (
    <View style={styles.sample}>
      <View style={styles.row}>
        <AppText variant="label" style={{ flex: 1 }}>
          {title}
        </AppText>
        <AppText variant="small" style={styles.num}>
          Now
        </AppText>
        <AppText variant="small" style={styles.num}>
          New
        </AppText>
      </View>
      {sampleRows(current, values, fulfilment).map((r) => (
        <View key={r.label} style={styles.row}>
          <AppText style={{ flex: 1 }}>{r.label}</AppText>
          <AppText style={styles.num}>{r.before}</AppText>
          <AppText variant={r.changed ? 'label' : undefined} style={styles.num}>
            {r.after}
          </AppText>
        </View>
      ))}
      <AppText variant="small">One item at R150 store price, no tip. Card fees not included.</AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  sample: { gap: 2, paddingTop: theme.space[3], borderTopWidth: 1, borderTopColor: theme.color.borderSubtle },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[3], paddingVertical: theme.space[1] },
  num: { width: 80, textAlign: 'right' },
  history: { gap: 2, paddingTop: theme.space[2], borderTopWidth: 1, borderTopColor: theme.color.borderSubtle },
})
