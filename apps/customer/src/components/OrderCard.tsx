import { Pressable, View } from 'react-native'
import { Link } from 'expo-router'
import { formatRand, isCollectionOrder, pickupLabel, pickupReminderDue, type Order } from '@repo/types'
import { AppText, Card, Tag, theme } from '@repo/ui'
import { useNow } from '../lib/now'
import { customerStatusLabel } from '../lib/tracking'

/** "25 Nov, 21:10" */
export function formatOrderTime(order: Pick<Order, 'timestamps'>): string {
  const d = order.timestamps.createdAt?.toDate?.()
  if (!d) return ''
  return `${d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })}`
}

/**
 * One order as a tappable card that opens its tracking page.
 * Used on "Order placed" and "My orders", so both look and behave the same.
 */
export function OrderCard({ order, showDate }: { order: Order; showDate?: boolean }) {
  const ended = order.status === 'rejected' || order.status === 'cancelled'
  const now = useNow()
  const collecting = isCollectionOrder(order)
  const remind = pickupReminderDue(order, now)
  return (
    // Link + asChild: the whole card is the link (a real <a> in the browser).
    <Link href={`/track/${order.id}`} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Track order ${order.code} from ${order.storeName}, ${customerStatusLabel(order)}`}
        style={({ pressed }) => pressed && { opacity: 0.85 }}
      >
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
            <AppText variant="heading" style={{ flex: 1 }} numberOfLines={1}>
              {order.storeName}
            </AppText>
            <Tag
              label={customerStatusLabel(order)}
              color={ended ? theme.color.textMuted : theme.color.vertical[order.storeVertical]}
              variant={ended ? 'solid' : 'outline'}
            />
          </View>
          <AppText variant="code">{order.code}</AppText>
          <AppText variant="small">
            {showDate ? `${formatOrderTime(order)} · ` : ''}
            {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'} · {formatRand(order.pricing.totalCents)}
            {showDate
              ? ''
              : order.deliveryAddress
                ? ` · to ${order.deliveryAddress.line1}, ${order.deliveryAddress.suburbName}`
                : ` · collect at ${order.storeAddress.line1}, ${order.storeAddress.suburbName}`}
          </AppText>
          {collecting && order.pickup && !ended && order.status !== 'collected' ? (
            <>
              <AppText variant="label" tone={remind ? 'danger' : undefined}>
                {order.status === 'ready'
                  ? 'Ready to collect now'
                  : `${remind ? `Time to head to ${order.storeName}: ` : 'Collect · '}${pickupLabel(order.pickup)}`}
              </AppText>
              {/* Not the KK- order number: the 4 digits the store asks for at the counter. */}
              <AppText variant="small">
                Collection code at the counter: <AppText variant="code">{order.collectionCode}</AppText>
              </AppText>
            </>
          ) : null}
          <AppText variant="label">Track this order →</AppText>
        </Card>
      </Pressable>
    </Link>
  )
}
