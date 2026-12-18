import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { STORE_OFFER_LABELS, VERTICAL_LABELS, offerChoiceOf, storeOffers, type Store } from '@repo/types'
import { AppText, Button, Card, theme } from '@repo/ui'
import { formatClock } from '../lib/order-detail'
import { formatPhone, hoursSummary, suburbLabel } from '../lib/register'

/**
 * The board while a store waits for K&K's approval (spec §10.3, v0.12.0):
 * what they sent, what happens next, and Edit. The approved and rejected
 * messages come with super admin's store approvals (chat #5).
 */
export function WaitingForApproval({ store }: { store: Store }) {
  const router = useRouter()
  const sent = store.vendorTerms?.acceptedAt?.toDate?.() ?? store.createdAt?.toDate?.() ?? null

  const rows: [string, string][] = [
    ['Store name', store.name],
    ['Type', VERTICAL_LABELS[store.vertical]],
    ['Phone', formatPhone(store.phone)],
    ['Address', [store.address.line1, store.address.line2, store.address.suburbName].filter(Boolean).join(', ')],
    ['Offers', STORE_OFFER_LABELS[offerChoiceOf(storeOffers(store))]],
    [storeOffers(store).delivery ? 'Delivers to' : 'Customers from', store.deliverySuburbIds.map(suburbLabel).join(', ')],
    ['Hours', hoursSummary(store.hours)],
  ]
  if (store.description) rows.push(['Description', store.description])

  return (
    <View style={{ gap: theme.space[4] }}>
      <Card style={styles.hero}>
        <AppText variant="label">Waiting for approval</AppText>
        <AppText variant="title">Thanks, we’ve got your store details</AppText>
        {sent ? <AppText variant="small">Sent {formatClock(sent)}</AppText> : null}
        <AppText>Here’s what happens next:</AppText>
        <View style={{ gap: theme.space[1] }}>
          {[
            `We’ll call you on ${formatPhone(store.phone)} to check your details.`,
            'Add your products and prices now, so you’re ready to open (we can help).',
            'We’ll send you the vendor agreement to sign.',
            'Once you’re approved, the Open / Paused / Closed switch appears here and customers can order.',
          ].map((line, i) => (
            <AppText key={line}>
              {i + 1}. {line}
            </AppText>
          ))}
        </View>
        <Button label="Add your products" onPress={() => router.push('/products')} />
      </Card>

      <Card>
        <AppText variant="heading">What you sent</AppText>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <AppText variant="small" style={styles.label}>
              {label}
            </AppText>
            <AppText style={{ flex: 1 }}>{value}</AppText>
          </View>
        ))}
        <Button label="Edit details" variant="secondary" onPress={() => router.push('/setup')} />
        <AppText variant="small">You can change anything until we’ve reviewed your store.</AppText>
      </Card>
    </View>
  )
}

const styles = StyleSheet.create({
  hero: { borderColor: theme.color.brandPrimary, borderWidth: 2 },
  row: {
    flexDirection: 'row',
    gap: theme.space[3],
    paddingVertical: theme.space[2],
    borderTopWidth: 1,
    borderTopColor: theme.color.borderSubtle,
  },
  label: { width: 96 },
})
