import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { saveCollectionSettings } from '@repo/firebase'
import {
  PICKUP_CUTOFF_CHOICES,
  PREP_MINUTE_CHOICES,
  STORE_OFFER_CHOICES,
  STORE_OFFER_HINTS,
  STORE_OFFER_LABELS,
  offerChoiceOf,
  offersFromChoice,
  prepSummary,
  storeOffers,
  storePickupCutoff,
  storePrep,
  type Store,
  type StoreOfferChoice,
} from '@repo/types'
import { AppText, Button, Card, Notice, theme } from '@repo/ui'
import { boardActionError } from '../lib/board'
import { ChoiceChips } from './ChoiceChips'

/**
 * Settings → Delivery and collection (v0.15.0): what the store offers, how long
 * orders usually take ("usually ready in") and the last pickup before closing.
 * Saved on the store, so every device and the customer app see the same.
 */
export function CollectionSettingsCard({ store, now }: { store: Store; now: Date }) {
  const saved = {
    choice: offerChoiceOf(storeOffers(store)),
    usual: storePrep(store).usualMinutes,
    cutoff: storePickupCutoff(store),
  }
  const [choice, setChoice] = useState<StoreOfferChoice>(saved.choice)
  const [usual, setUsual] = useState(saved.usual)
  const [cutoff, setCutoff] = useState(saved.cutoff)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ tone: 'info' | 'danger'; text: string } | null>(null)

  // Follow changes made on another device while nothing is being edited here.
  const key = `${saved.choice}|${saved.usual}|${saved.cutoff}`
  useEffect(() => {
    setChoice(saved.choice)
    setUsual(saved.usual)
    setCutoff(saved.cutoff)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const dirty = choice !== saved.choice || usual !== saved.usual || cutoff !== saved.cutoff
  const collecting = choice !== 'delivery'
  // A usual time that isn't one of the chips (set elsewhere) still shows as chosen.
  const prepChoices = [...new Set<number>([...PREP_MINUTE_CHOICES, usual])].sort((a, b) => a - b)

  const save = async () => {
    setSaving(true)
    setMessage(null)
    try {
      await saveCollectionSettings(store, { offers: offersFromChoice(choice), usualPrepMinutes: usual, pickupCutoffMinutes: cutoff })
      setMessage({ tone: 'info', text: 'Saved. Customers see the change straight away.' })
    } catch (e) {
      setMessage({ tone: 'danger', text: boardActionError(e) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <AppText variant="heading">Delivery and collection</AppText>

      <ChoiceChips
        label="What do you offer?"
        options={STORE_OFFER_CHOICES.map((c) => ({ value: c, label: STORE_OFFER_LABELS[c] }))}
        selected={[choice]}
        onToggle={(c) => {
          setChoice(c)
          setMessage(null)
        }}
        hint={STORE_OFFER_HINTS[choice]}
      />

      <ChoiceChips
        label="Orders are usually ready in"
        options={prepChoices.map((m) => ({ value: String(m), label: `${m} min` }))}
        selected={[String(usual)]}
        onToggle={(m) => {
          setUsual(Number(m))
          setMessage(null)
        }}
        hint="From when you accept to when you tap Ready. Pickup times start from this."
      />
      <AppText variant="small">{prepSummary(store, now)}</AppText>

      {collecting ? (
        <ChoiceChips
          label="Last pickup"
          options={PICKUP_CUTOFF_CHOICES.map((m) => ({ value: String(m), label: `${m} min before closing` }))}
          selected={[String(cutoff)]}
          onToggle={(m) => {
            setCutoff(Number(m))
            setMessage(null)
          }}
          hint="Customers can’t choose a pickup time after this."
        />
      ) : null}

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <View style={{ gap: theme.space[2] }}>
        <Button label={dirty ? 'Save' : 'No changes'} disabled={!dirty} loading={saving} onPress={save} />
      </View>
      <AppText variant="small">
        When it gets busy, tap “Busy? Add 15 min” on your orders board: pickup times get 15 minutes longer for an hour.
      </AppText>
    </Card>
  )
}
