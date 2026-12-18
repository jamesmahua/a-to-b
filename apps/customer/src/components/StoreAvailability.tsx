import { useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { formatClock, formatRand, storeOffers, type OpeningHours, type Store } from '@repo/types'
import { AppText, Card, theme } from '@repo/ui'
import { directionsUrl, storeOptions, todayHoursLine, weekHours } from '../lib/fulfilment'

/**
 * The store page's "how can I get it?" card (v0.15.0): today's hours (all
 * hours on tap), whether it delivers to the customer's suburb and for how
 * much, and whether they can collect, how soon, and where.
 *
 * Deliberately not shown: the store's phone (owners are told customers don't
 * see it), its full suburb list, and prep averages / Busy (only the result).
 */
export function StoreAvailability({
  store,
  suburb,
  now,
  deliveryFeeCents,
}: {
  store: Store
  suburb: { id: string; name: string } | null
  now: Date
  deliveryFeeCents: number | null
}) {
  const [showWeek, setShowWeek] = useState(false)
  const offers = storeOffers(store)
  const o = storeOptions(store, suburb, now)

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
        <AppText variant="label" style={{ flex: 1 }}>
          {todayHoursLine(store, now)}
        </AppText>
        <Pressable accessibilityRole="button" onPress={() => setShowWeek((v) => !v)}>
          <AppText variant="small" style={{ textDecorationLine: 'underline' }}>
            {showWeek ? 'Hide hours' : 'See all hours'}
          </AppText>
        </Pressable>
      </View>
      {showWeek
        ? weekHours(store.hours as OpeningHours).map((l) => (
            <AppText key={l} variant="small">
              {l}
            </AppText>
          ))
        : null}

      {offers.delivery ? (
        <Line
          title="Delivery"
          text={
            o.delivery.ok
              ? `Delivers to ${suburb?.name}${deliveryFeeCents !== null ? ` · ${formatRand(deliveryFeeCents)} delivery fee` : ''}`
              : o.delivery.reason
          }
          muted={!o.delivery.ok}
        />
      ) : null}

      {offers.collection ? (
        <View style={{ gap: theme.space[1] }}>
          <Line
            title="Collect"
            text={
              o.collection.ok
                ? `Order ahead and collect · ready in about ${o.collection.promisedPrepMinutes} min · no delivery fee · last pickup ${formatClock(o.collection.lastPickup)}`
                : o.collection.reason
            }
            muted={!o.collection.ok}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2], paddingLeft: 72 }}>
            <AppText variant="small" style={{ flex: 1 }}>
              {store.address.line1}, {store.address.suburbName}
            </AppText>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(directionsUrl(store.address))}>
              <AppText variant="label" style={{ textDecorationLine: 'underline' }}>
                Directions
              </AppText>
            </Pressable>
          </View>
        </View>
      ) : null}
    </Card>
  )
}

function Line({ title, text, muted }: { title: string; text: string; muted?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: theme.space[2] }}>
      <AppText variant="label" style={{ width: 64 }}>
        {title}
      </AppText>
      <AppText style={{ flex: 1 }} tone={muted ? 'muted' : undefined}>
        {text}
      </AppText>
    </View>
  )
}
