import { Linking, Pressable, StyleSheet, View } from 'react-native'
import { Link } from 'expo-router'
import { STORE_OFFER_LABELS, VERTICAL_LABELS, offerChoiceOf, storeOffers, storeReadinessHints, type Store } from '@repo/types'
import { AppText, Card, Tag, theme } from '@repo/ui'
import { callHref, displayPhone, formatWhen, sentAgo } from '../lib/drivers'
import { decisionLine, hoursLine, isResent } from '../lib/stores'

export interface StoreCardProps {
  store: Store
  now: Date
  suburbName: (id: string) => string
  /** Show an "Open" link to the store's detail screen (list screen only). */
  openHref?: string
}

/**
 * One store in the Stores section (v0.13.0): what the owner sent, readiness
 * hints, the last decision, and Call. On the list it links to stores/[id].
 */
export function StoreCard({ store, now, suburbName, openHref }: StoreCardProps) {
  const call = callHref(store.phone)
  const hints = store.approval === 'pending' ? storeReadinessHints(store) : []
  const decision = decisionLine(store, formatWhen)

  const rows: [string, string][] = [
    ['Type', VERTICAL_LABELS[store.vertical]],
    ['Address', [store.address.line1, store.address.line2, store.address.suburbName].filter(Boolean).join(', ')],
    ['Offers', STORE_OFFER_LABELS[offerChoiceOf(storeOffers(store))]],
    [
      storeOffers(store).delivery ? 'Delivers to' : 'Customers from',
      store.deliverySuburbIds.map(suburbName).join(', ') || 'None',
    ],
    ['Hours', hoursLine(store.hours)],
  ]
  if (store.description) rows.push(['About', store.description])
  if (store.vendorTerms) rows.push(['Terms', `Agreed ${formatWhen(store.vendorTerms.acceptedAt)} (version ${store.vendorTerms.version})`])

  return (
    <Card>
      <View style={styles.topRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" style={{ fontSize: theme.text.base }}>
            {store.name}
          </AppText>
          <AppText variant="small">
            {store.approval === 'pending' ? sentAgo(store.updatedAt, now) : decision ?? 'Added before in-app approvals'}
          </AppText>
        </View>
        {openHref ? (
          <Link href={openHref} asChild>
            {/* One plain style object: Link asChild drops function styles and refuses arrays. */}
            <Pressable accessibilityRole="link" accessibilityLabel={`Open ${store.name}`} style={styles.open}>
              <AppText variant="label">{store.approval === 'pending' ? 'Review →' : 'Open →'}</AppText>
            </Pressable>
          </Link>
        ) : null}
      </View>

      {isResent(store) || store.approval === 'suspended' || hints.length > 0 ? (
        <View style={styles.tags}>
          {isResent(store) ? <Tag label="Sent again" color={theme.color.info} variant="solid" /> : null}
          {store.approval === 'suspended' ? <Tag label="Suspended" color={theme.color.danger} variant="solid" /> : null}
          {hints.length > 0 ? <Tag label={`${hints.length} to check`} color={theme.color.warning} variant="outline" /> : null}
        </View>
      ) : null}

      {rows.map(([label, value]) => (
        <View key={label} style={styles.detail}>
          <AppText variant="small" style={styles.detailLabel}>
            {label}
          </AppText>
          <AppText style={{ flex: 1 }}>{value}</AppText>
        </View>
      ))}

      <View style={styles.contactRow}>
        <AppText style={{ flex: 1 }}>{displayPhone(store.phone)}</AppText>
        {call ? (
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(call)} style={styles.contact}>
            <AppText variant="label">Call</AppText>
          </Pressable>
        ) : null}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space[2] },
  open: {
    minHeight: theme.touch,
    justifyContent: 'center',
    paddingHorizontal: theme.space[4],
    borderRadius: theme.radius.full,
    backgroundColor: theme.color.brandPrimary,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[2] },
  detail: { flexDirection: 'row', gap: theme.space[3] },
  detailLabel: { width: 96, paddingTop: 2 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space[2],
    paddingTop: theme.space[3],
    borderTopWidth: 1,
    borderTopColor: theme.color.borderSubtle,
  },
  contact: {
    minHeight: theme.touch,
    justifyContent: 'center',
    paddingHorizontal: theme.space[4],
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.color.borderStrong,
  },
})
