import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Link, useLocalSearchParams } from 'expo-router'
import { approveStore, rejectStore, useAuth, type Checker } from '@repo/firebase'
import { storeReadinessHints, type Store, type StoreRejectReason } from '@repo/types'
import { AppText, Button, Card, Notice, Screen, Sheet, theme } from '@repo/ui'
import { AdminHeader } from '../../../../components/AdminHeader'
import { StoreCard } from '../../../../components/StoreCard'
import { StoreRejectSheet } from '../../../../components/StoreRejectSheet'
import { formatWhen } from '../../../../lib/drivers'
import { useNow, useSuburbNames } from '../../../../lib/hooks'
import { decisionLine, isResent, storeReviewError } from '../../../../lib/stores'
import { useStores } from '../../../../lib/stores-context'

const STATUS_TEXT: Record<Store['approval'], string> = {
  pending: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
}

/**
 * One store (spec §10.5 step 3, v0.13.0): what the owner sent, things worth a
 * look, and Approve / Reject. Live from the app-wide stores listener, so if
 * another admin decides, or the owner edits, the screen follows.
 */
export default function StoreDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user, profile } = useAuth()
  const now = useNow()
  const suburbName = useSuburbNames()
  const { stores, error: loadError } = useStores()
  const store = useMemo(() => (stores ? (stores.find((s) => s.id === id) ?? null) : undefined), [stores, id])

  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [approving, setApproving] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const me: Checker | null = user ? { uid: user.uid, name: profile?.firstName || 'Admin' } : null

  const run = async (key: 'approve' | 'reject', action: () => Promise<void>): Promise<boolean> => {
    setBusy(key)
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      setError(storeReviewError(e))
      return false
    } finally {
      setBusy(null)
    }
  }

  if (store === undefined) {
    return (
      <View style={{ flex: 1 }}>
        <AdminHeader title="Store" />
        <Screen maxWidth={720}>{loadError ? <Notice tone="danger">{loadError}</Notice> : null}</Screen>
      </View>
    )
  }
  if (store === null) {
    return (
      <View style={{ flex: 1 }}>
        <AdminHeader title="Store" />
        <Screen maxWidth={720}>
          <BackLink />
          <Card>
            <AppText>This store doesn’t exist (any more).</AppText>
          </Card>
        </Screen>
      </View>
    )
  }

  const hints = storeReadinessHints(store)
  const decision = decisionLine(store, formatWhen)

  return (
    <View style={{ flex: 1 }}>
      <AdminHeader title={store.name} summary={STATUS_TEXT[store.approval]} />
      <Screen maxWidth={720}>
        <BackLink />
        {error ? <Notice tone="danger">{error}</Notice> : null}

        <StoreCard store={store} now={now} suburbName={suburbName} />

        <Link href={`/stores/${store.id}/products`} asChild>
          {/* One plain style object: Link asChild drops function styles and refuses arrays. */}
          <Pressable accessibilityRole="link" style={styles.productsLink}>
            <AppText variant="label">Products →</AppText>
            <AppText variant="small">Add, edit or hide this store’s products (the store sees “Changed by K&K”).</AppText>
          </Pressable>
        </Link>

        {store.approval === 'pending' ? (
          <Card>
            <AppText variant="heading">Your decision</AppText>
            {isResent(store) ? (
              <Notice tone="info">
                Sent again after a rejection. Last time: {decision}. They were told: “{store.approvalNote}”
              </Notice>
            ) : null}
            <AppText>
              Call the store to check their details before you decide. Approved stores start Closed: the owner opens
              once their products are in.
            </AppText>
            {hints.length > 0 ? (
              <View style={styles.hints}>
                <AppText variant="label">Worth a look (won’t stop you approving)</AppText>
                {hints.map((h) => (
                  <AppText key={h}>• {h}</AppText>
                ))}
              </View>
            ) : null}
            <View style={styles.actions}>
              <Button label="Approve" disabled={!me} onPress={() => setApproving(true)} />
              <Button label="Reject" variant="ghost" disabled={!me} onPress={() => setRejecting(true)} />
            </View>
          </Card>
        ) : (
          <Card>
            <AppText variant="heading">Decision</AppText>
            <AppText>{decision ?? 'Added before in-app approvals (seed or console).'}</AppText>
            {store.approval === 'rejected' && store.approvalNote ? (
              <AppText variant="small">They were told: “{store.approvalNote}” They can fix their details and send it again.</AppText>
            ) : null}
          </Card>
        )}

        <Sheet
          visible={approving}
          onClose={() => setApproving(false)}
          title={`Approve ${store.name}?`}
          footer={
            <Button
              label="Approve store"
              loading={busy === 'approve'}
              onPress={async () => {
                if (me && (await run('approve', () => approveStore(store.id, me)))) setApproving(false)
              }}
            />
          }
        >
          <AppText>
            {store.name} will show to customers in its delivery suburbs as Closed. The owner sees “You’re approved” and
            opens the store when their products and prices are in.
          </AppText>
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </Sheet>

        <StoreRejectSheet
          visible={rejecting}
          name={store.name}
          busy={busy === 'reject'}
          error={rejecting ? error : null}
          onClose={() => setRejecting(false)}
          onConfirm={async (reason: StoreRejectReason, note) => {
            if (me && (await run('reject', () => rejectStore(store.id, me, reason, note)))) setRejecting(false)
          }}
        />
      </Screen>
    </View>
  )
}

function BackLink() {
  return (
    <Link href="/stores" asChild>
      <Pressable accessibilityRole="link" style={styles.back}>
        <AppText variant="label">← Stores</AppText>
      </Pressable>
    </Link>
  )
}

const styles = StyleSheet.create({
  actions: { gap: theme.space[2] },
  hints: { gap: theme.space[1], padding: theme.space[3], borderRadius: theme.radius.md, backgroundColor: theme.color.surfaceSunken },
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' },
  productsLink: {
    gap: 2,
    padding: theme.space[4],
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.color.borderStrong,
    backgroundColor: theme.color.surfaceCard,
  },
})
