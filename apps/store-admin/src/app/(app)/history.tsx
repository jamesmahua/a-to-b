import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { Link } from 'expo-router'
import { watchStoreOrderHistory } from '@repo/firebase'
import { formatRand, type Order } from '@repo/types'
import { AppText, Card, ChipTabs, Notice, Screen, Tag, theme } from '@repo/ui'
import { ScreenHeader } from '../../components/ScreenHeader'
import {
  HISTORY_LIMIT,
  HISTORY_RANGES,
  HISTORY_STATUS_LABELS,
  rangeBounds,
  rowEarning,
  storeVisibleOrders,
  summarize,
  type HistoryRange,
} from '../../lib/history'
import { useMyStore } from '../../lib/hooks'
import { formatClock } from '../../lib/order-detail'

/**
 * History and earnings: the store's orders for a date range (South African
 * days), what it earned, and how orders ended. Live, so "Today" keeps up.
 * URL: /history
 */
export default function History() {
  const myStore = useMyStore()
  const storeId = myStore.status === 'ready' ? myStore.store.id : null
  const [range, setRange] = useState<HistoryRange>('today')
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!storeId) return
    setOrders(null)
    setError(null)
    const { since, until } = rangeBounds(range, new Date())
    return watchStoreOrderHistory(storeId, { since, until, max: HISTORY_LIMIT }, setOrders, () =>
      setError('We couldn’t load your history. Check your connection.'),
    )
  }, [storeId, range])

  const visible = useMemo(() => storeVisibleOrders(orders ?? []), [orders])
  const summary = useMemo(() => summarize(orders ?? []), [orders])

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="History" />
      <Screen maxWidth={640}>
        <ChipTabs accessibilityLabel="Date range" options={HISTORY_RANGES} value={range} onChange={setRange} />

        {error ? <Notice tone="danger">{error}</Notice> : null}
        {!orders && !error ? <ActivityIndicator color={theme.color.textStrong} /> : null}

        {orders ? (
          <Card>
            <AppText variant="small">You earned</AppText>
            <AppText variant="title">{formatRand(summary.earnedCents)}</AppText>
            <AppText variant="small">From orders handed to a driver, at your prices after any commission.</AppText>
            <View style={styles.stats}>
              <Stat label="Completed" value={summary.completed} />
              <Stat label="In progress" value={summary.inProgress} />
              <Stat label="Declined" value={summary.declined} />
              <Stat label="Cancelled" value={summary.cancelled} />
            </View>
            {summary.avgPrepMinutes !== null ? (
              <AppText variant="small">Average prep time: {summary.avgPrepMinutes} min (accept to ready)</AppText>
            ) : null}
          </Card>
        ) : null}

        {orders && visible.length === 0 ? (
          <Card>
            <AppText>No orders in this period.</AppText>
          </Card>
        ) : null}

        {visible.length > 0 ? (
          <Card>
            {visible.map((o) => (
              <Link key={o.id} href={`/orders/${o.id}`} asChild>
                <Pressable accessibilityRole="link" style={styles.row}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="code">{o.code}</AppText>
                    <AppText variant="small">
                      {o.timestamps.createdAt ? formatClock(o.timestamps.createdAt.toDate()) : ''} · {o.customerFirstName} ·{' '}
                      {o.itemCount} {o.itemCount === 1 ? 'item' : 'items'}
                    </AppText>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <AppText
                      variant="label"
                      style={rowEarning(o) === 'none' ? { textDecorationLine: 'line-through', opacity: 0.5 } : undefined}
                    >
                      {formatRand(o.pricing.storePayoutCents)}
                    </AppText>
                    <Tag
                      label={HISTORY_STATUS_LABELS[o.status] ?? o.status}
                      color={rowEarning(o) === 'earned' ? theme.color.success : theme.color.textMuted}
                    />
                  </View>
                </Pressable>
              </Link>
            ))}
            {orders && orders.length >= HISTORY_LIMIT ? (
              <AppText variant="small" center>
                Showing the newest {HISTORY_LIMIT} orders in this period.
              </AppText>
            ) : null}
          </Card>
        ) : null}
      </Screen>
    </View>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <AppText variant="heading">{value}</AppText>
      <AppText variant="small">{label}</AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[3] },
  stat: {
    flexGrow: 1,
    minWidth: 72,
    padding: theme.space[3],
    borderRadius: theme.radius.md,
    backgroundColor: theme.color.surfacePage,
  },
  // Plain style object: Link asChild drops arrays/functions on web.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space[3],
    paddingVertical: theme.space[3],
    borderTopWidth: 1,
    borderTopColor: theme.color.borderSubtle,
  },
})
