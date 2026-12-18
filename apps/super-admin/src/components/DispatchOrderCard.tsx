import { StyleSheet, View } from 'react-native'
import { ORDER_STATUS_LABELS, formatRand, formatWaiting, isCollectionOrder, minutesSince, pickupLabel, type Order } from '@repo/types'
import { AppText, Button, Card, Tag, theme } from '@repo/ui'
import { canAssign, canCancel, isUrgent, paidAt } from '../lib/dispatch'

const STATUS_COLOURS: Partial<Record<Order['status'], string>> = {
  pending: theme.color.info,
  preparing: theme.color.warning,
  ready: theme.color.success,
  out_for_delivery: theme.color.textMuted,
}

export interface DispatchOrderCardProps {
  order: Order
  now: Date
  /** Opens the assign-driver sheet for this order. */
  onAssign: (order: Order) => void
  /** Opens the cancel sheet for this order (v0.13.0). */
  onCancel: (order: Order) => void
}

/**
 * One order on the dispatch board: where it's going from and to, how long since
 * it was paid, who's driving, an Assign / Change driver button, and Cancel.
 */
export function DispatchOrderCard({ order, now, onAssign, onCancel }: DispatchOrderCardProps) {
  const urgent = isUrgent(order, now)
  const sincePaid = formatWaiting(minutesSince(paidAt(order), now))
  const onTheWay = order.status === 'out_for_delivery'
  const collecting = isCollectionOrder(order)

  return (
    <Card style={urgent ? styles.urgent : undefined}>
      <View style={styles.topRow}>
        <AppText variant="code" style={{ flex: 1 }}>
          {order.code}
        </AppText>
        {collecting ? <Tag label="Collect" color={theme.color.textStrong} /> : null}
        <Tag label={ORDER_STATUS_LABELS[order.status]} color={STATUS_COLOURS[order.status]} />
      </View>

      <View style={{ gap: 2 }}>
        <AppText variant="label" style={{ fontSize: theme.text.base }}>
          {collecting
            ? `${order.storeName} · customer collects · ${pickupLabel(order.pickup)}`
            : `${order.storeName} → ${order.deliveryAddress?.suburbName ?? ''}`}
        </AppText>
        <AppText variant="small">
          {collecting ? 'At' : 'Collect'}: {order.storeAddress.line1}, {order.storeAddress.suburbName}
        </AppText>
        <AppText variant="small">
          For {order.customerFirstName} · {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'} ·{' '}
          {formatRand(order.pricing.totalCents)} · paid {sincePaid === 'Just now' ? 'just now' : `${sincePaid} ago`}
        </AppText>
      </View>

      <View style={styles.driverRow}>
        <View style={{ flex: 1 }}>
          {collecting ? (
            <AppText tone="muted">
              {order.status === 'ready' ? 'Ready at the counter for the customer' : 'No driver needed'}
            </AppText>
          ) : order.driverFirstName ? (
            <AppText>
              {onTheWay ? 'On the way with ' : 'Driver: '}
              <AppText variant="label" style={{ fontSize: theme.text.base }}>
                {order.driverFirstName}
              </AppText>
            </AppText>
          ) : (
            <AppText tone={urgent ? 'danger' : 'muted'}>
              {order.status === 'ready' ? 'Ready at the store, no driver yet' : 'No driver yet'}
            </AppText>
          )}
        </View>
        {canAssign(order) ? (
          <Button
            label={order.driverUid ? 'Change driver' : 'Assign driver'}
            variant={order.driverUid ? 'secondary' : 'primary'}
            fullWidth={false}
            onPress={() => onAssign(order)}
          />
        ) : null}
        {canCancel(order) ? (
          <Button label="Cancel" variant="ghost" fullWidth={false} onPress={() => onCancel(order)} />
        ) : null}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  urgent: { borderColor: theme.color.danger, borderWidth: 2 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space[2] },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.space[3],
    paddingTop: theme.space[3],
    borderTopWidth: 1,
    borderTopColor: theme.color.borderSubtle,
  },
})
