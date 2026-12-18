import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { acceptOrder, markOrderReady } from '@repo/firebase'
import { isCollectionOrder, nextStatusesFor, orderFulfilment, type Order, type Store } from '@repo/types'
import { AppText, Button, Notice, theme } from '@repo/ui'
import { boardActionError } from '../lib/board'
import { HandoverSheet } from './HandoverSheet'

/**
 * Accept / Decline / Ready for collection, for one order. Used on the board
 * card and on the order detail screen, so both behave the same. Collection
 * orders (v0.15.0) end with "Customer collected it", behind the typed code.
 *
 * Which buttons show comes from the shared status tables (`nextStatusesFor`),
 * the same tables the security rules enforce.
 *
 * `store` lets Ready add this order to the store's prep-time average.
 */
export function OrderActions({
  order,
  store,
  onDecline,
}: {
  order: Order
  store?: Pick<Store, 'id'> & Pick<Partial<Store>, 'prep'>
  onDecline: (order: Order) => void
}) {
  const [busy, setBusy] = useState<'accept' | 'ready' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [handingOver, setHandingOver] = useState(false)
  const moves = nextStatusesFor('store_admin', order.status, orderFulfilment(order))

  const run = async (action: 'accept' | 'ready') => {
    setBusy(action)
    setError(null)
    try {
      await (action === 'accept' ? acceptOrder(order) : markOrderReady(order, store))
      // The live listener brings in the new status; nothing else to update here.
    } catch (e) {
      setError(boardActionError(e))
    } finally {
      setBusy(null)
    }
  }

  if (moves.length === 0) return null

  return (
    <View style={{ gap: theme.space[3] }}>
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {moves.includes('preparing') || moves.includes('rejected') ? (
        <View style={styles.row}>
          {moves.includes('rejected') ? (
            <Button
              label="Decline"
              variant="secondary"
              fullWidth={false}
              style={{ flex: 1 }}
              disabled={busy !== null}
              onPress={() => onDecline(order)}
            />
          ) : null}
          {moves.includes('preparing') ? (
            <Button label="Accept" fullWidth={false} style={{ flex: 2 }} loading={busy === 'accept'} onPress={() => run('accept')} />
          ) : null}
        </View>
      ) : null}

      {moves.includes('ready') ? (
        <Button
          label={isCollectionOrder(order) ? 'Ready: customer can collect' : 'Ready for collection'}
          loading={busy === 'ready'}
          onPress={() => run('ready')}
        />
      ) : null}

      {moves.includes('collected') ? (
        <Button label="Customer is here: check code" onPress={() => setHandingOver(true)} />
      ) : null}
      <HandoverSheet order={handingOver ? order : null} onClose={() => setHandingOver(false)} />
    </View>
  )
}

/**
 * Delivery: the 4-digit code the driver shows at pickup, plus who's coming.
 * Collection (v0.15.0): no code on screen; the customer shows theirs and the
 * store types it to hand over.
 */
export function CollectionPanel({ order }: { order: Pick<Order, 'collectionCode' | 'driverFirstName' | 'customerFirstName' | 'fulfilment'> }) {
  if (isCollectionOrder(order)) {
    return (
      <View style={styles.collect}>
        <AppText variant="label">Waiting for {order.customerFirstName} to collect</AppText>
        <AppText variant="small" center>
          When they arrive, ask for their 4-digit code and tap “Customer is here”.
        </AppText>
      </View>
    )
  }
  return (
    <View style={styles.collect}>
      <AppText variant="small">Collection code: the driver shows you this</AppText>
      <AppText
        variant="code"
        style={styles.bigCode}
        accessibilityLabel={`Collection code ${order.collectionCode.split('').join(' ')}`}
      >
        {order.collectionCode}
      </AppText>
      <AppText variant="small">{order.driverFirstName ? `Driver: ${order.driverFirstName}` : 'No driver assigned yet'}</AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: theme.space[3] },
  collect: {
    alignItems: 'center',
    gap: theme.space[1],
    padding: theme.space[4],
    borderRadius: theme.radius.md,
    backgroundColor: theme.color.surfacePage,
  },
  bigCode: { fontSize: theme.text['3xl'], letterSpacing: 8 },
})
