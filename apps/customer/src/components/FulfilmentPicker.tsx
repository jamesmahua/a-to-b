import { useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { formatClock, type Fulfilment, type Store } from '@repo/types'
import { AppText, ChipTabs, theme } from '@repo/ui'
import { asapLabel, directionsUrl, type PickupChoice, type StoreOptions } from '../lib/fulfilment'

const FIRST_SLOTS = 8

/**
 * Checkout, per store (v0.15.0): Delivery or Collect, and for collection when
 * the customer will come ("As soon as possible" or a 15-minute slot today).
 * Only the options this store can do right now are offered; the other one says why not.
 */
export function FulfilmentPicker({
  store,
  options,
  fulfilment,
  onFulfilment,
  pickup,
  onPickup,
  suburbName,
}: {
  store: Pick<Store, 'name' | 'address'>
  options: StoreOptions
  fulfilment: Fulfilment
  onFulfilment: (f: Fulfilment) => void
  pickup: PickupChoice
  onPickup: (p: PickupChoice) => void
  suburbName: string
}) {
  const both = options.delivery.ok && options.collection.ok
  const collection = options.collection.ok ? options.collection : null
  const pickupValue = pickup.mode === 'asap' ? 'asap' : String(pickup.slotMs)
  // Around midday there can be 25+ slots: show the next 8, the rest behind "More times".
  const [showAll, setShowAll] = useState(false)
  const slots = collection?.slots ?? []
  const shown = showAll || slots.length <= FIRST_SLOTS ? slots : slots.filter((s, i) => i < FIRST_SLOTS || String(s.getTime()) === pickupValue)
  const more = shown.length < slots.length

  return (
    <View style={{ gap: theme.space[2] }}>
      {both ? (
        <ChipTabs
          options={[
            { value: 'delivery', label: `Deliver to ${suburbName}` },
            { value: 'collection', label: 'I’ll collect' },
          ]}
          value={fulfilment}
          onChange={onFulfilment}
          accessibilityLabel={`Delivery or collection from ${store.name}`}
          wrap
        />
      ) : (
        <AppText variant="label">{fulfilment === 'delivery' ? `Delivered to ${suburbName}` : 'You collect from the store'}</AppText>
      )}
      {!both && fulfilment === 'collection' && !options.delivery.ok ? (
        <AppText variant="small">{options.delivery.reason}</AppText>
      ) : null}

      {fulfilment === 'collection' && collection ? (
        <View style={{ gap: theme.space[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
            <AppText variant="small" style={{ flex: 1 }}>
              Collect at {store.address.line1}, {store.address.suburbName}. Show your 4-digit code at the counter.
            </AppText>
            <Pressable
              accessibilityRole="link"
              onPress={() => Linking.openURL(directionsUrl(store.address))}
              style={({ pressed }) => pressed && { opacity: 0.7 }}
            >
              <AppText variant="label" style={{ textDecorationLine: 'underline' }}>
                Directions
              </AppText>
            </Pressable>
          </View>
          <AppText variant="label">When will you collect?</AppText>
          <ChipTabs
            options={[
              { value: 'asap', label: asapLabel(collection) },
              ...shown.map((s) => ({ value: String(s.getTime()), label: formatClock(s) })),
              ...(more ? [{ value: 'more', label: 'More times…' }] : []),
            ]}
            value={pickupValue}
            onChange={(v) => {
              if (v === 'more') setShowAll(true)
              else onPickup(v === 'asap' ? { mode: 'asap', slotMs: null } : { mode: 'scheduled', slotMs: Number(v) })
            }}
            accessibilityLabel="Pickup time"
            wrap
          />
          <AppText variant="small">
            Last pickup today is {formatClock(collection.lastPickup)}. We’ll remind you in the app 15 minutes before a chosen time.
          </AppText>
        </View>
      ) : null}

    </View>
  )
}
