import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import type { Store } from '@repo/types'
import { AppText, Button, Card, theme } from '@repo/ui'
import { formatPhone } from '../lib/register'

/**
 * The board when K&K couldn't approve the store (v0.13.0): why, and a way to
 * fix the details and send the store again.
 */
export function StoreNotApproved({ store }: { store: Store }) {
  const router = useRouter()
  return (
    <Card style={styles.card}>
      <AppText variant="label">Not approved yet</AppText>
      <AppText variant="title">We couldn’t approve {store.name} this time</AppText>
      <AppText>{store.approvalNote ?? 'We couldn’t approve your store this time.'}</AppText>
      <View style={{ gap: theme.space[1] }}>
        <AppText>You can fix your details and send your store to us again. We’ll take another look.</AppText>
        <AppText variant="small">We’ll call you on {formatPhone(store.phone)} if we have questions.</AppText>
      </View>
      <Button label="Fix and send again" onPress={() => router.push('/setup')} />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { borderColor: theme.color.warning, borderWidth: 2 },
})
