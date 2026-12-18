import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { cancelOrderAsAdmin } from '@repo/firebase'
import {
  ADMIN_CANCEL_REASONS,
  ADMIN_CANCEL_REASON_LABELS,
  ADMIN_CANCEL_REASON_TEXT,
  type AdminCancelReason,
  type Order,
} from '@repo/types'
import { AppText, Button, Notice, Sheet, theme } from '@repo/ui'
import { cancelEffects, cancelError } from '../lib/dispatch'

export interface CancelOrderSheetProps {
  /** The live order, or null when closed. */
  order: Order | null
  onClose: () => void
}

/**
 * Cancel any open order (spec §10.5 step 4, v0.13.0): pick a reason, see what
 * the customer reads and what happens (refund, driver, store), then confirm.
 */
export function CancelOrderSheet({ order, onClose }: CancelOrderSheetProps) {
  const [reason, setReason] = useState<AdminCancelReason | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const orderId = order?.id ?? null
  useEffect(() => {
    setReason(null)
    setError(null)
  }, [orderId])

  const confirm = async () => {
    if (!order || !reason) return
    setBusy(true)
    setError(null)
    try {
      await cancelOrderAsAdmin(order, reason)
      onClose()
    } catch (e) {
      setError(cancelError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      visible={!!order}
      onClose={onClose}
      title={order ? `Cancel ${order.code}?` : 'Cancel order'}
      footer={
        <Button
          label={reason ? 'Cancel order' : 'Pick a reason'}
          variant="danger"
          disabled={!reason}
          loading={busy}
          onPress={confirm}
        />
      }
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {order ? (
        <AppText variant="small">
          {order.storeName} → {order.customerFirstName}, {order.deliveryAddress?.suburbName ?? 'collecting at the store'}
        </AppText>
      ) : null}
      <View style={{ gap: theme.space[2] }} accessibilityRole="radiogroup">
        {ADMIN_CANCEL_REASONS.map((r) => (
          <Pressable
            key={r}
            accessibilityRole="radio"
            accessibilityState={{ selected: reason === r }}
            onPress={() => setReason(r)}
            style={[styles.option, reason === r && styles.selected]}
          >
            <View style={[styles.dot, reason === r && styles.dotSelected]} />
            <AppText style={{ flex: 1 }}>{ADMIN_CANCEL_REASON_LABELS[r]}</AppText>
          </Pressable>
        ))}
      </View>
      {order && reason ? (
        <View style={styles.preview}>
          <AppText variant="small">The customer will see:</AppText>
          <AppText>Klick&Kolleka cancelled this order. {ADMIN_CANCEL_REASON_TEXT[reason]}</AppText>
          <AppText variant="small" style={{ marginTop: theme.space[2] }}>
            What happens:
          </AppText>
          {cancelEffects(order).map((line) => (
            <AppText key={line}>• {line}</AppText>
          ))}
        </View>
      ) : null}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space[3],
    minHeight: theme.touch,
    paddingHorizontal: theme.space[4],
    paddingVertical: theme.space[2],
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.color.borderSubtle,
  },
  selected: { borderColor: theme.color.textStrong, borderWidth: 2 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: theme.color.borderStrong },
  dotSelected: { borderWidth: 6, borderColor: theme.color.textStrong },
  preview: { gap: theme.space[1], padding: theme.space[3], borderRadius: theme.radius.md, backgroundColor: theme.color.surfaceSunken },
})
