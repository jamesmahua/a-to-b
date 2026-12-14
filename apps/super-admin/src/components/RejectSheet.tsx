import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { DRIVER_REJECT_REASONS, DRIVER_REJECT_REASON_LABELS, DRIVER_REJECT_REASON_TEXT, type DriverRejectReason } from '@repo/types'
import { AppText, Button, Notice, Sheet, theme } from '@repo/ui'

export interface RejectSheetProps {
  visible: boolean
  name: string
  busy: boolean
  error: string | null
  onConfirm: (reason: DriverRejectReason) => void
  onClose: () => void
}

/**
 * Pick a reason, see exactly what the driver will read, then confirm. Fixed
 * reasons only: no free typing, so no personal remarks end up on the record.
 */
export function RejectSheet({ visible, name, busy, error, onConfirm, onClose }: RejectSheetProps) {
  const [reason, setReason] = useState<DriverRejectReason | null>(null)
  useEffect(() => {
    if (visible) setReason(null)
  }, [visible])

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`Reject ${name}’s application?`}
      footer={
        <Button
          label={reason ? 'Reject application' : 'Pick a reason'}
          variant="danger"
          disabled={!reason}
          loading={busy}
          onPress={() => reason && onConfirm(reason)}
        />
      }
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <View style={{ gap: theme.space[2] }} accessibilityRole="radiogroup">
        {DRIVER_REJECT_REASONS.map((r) => (
          <Pressable
            key={r}
            accessibilityRole="radio"
            accessibilityState={{ selected: reason === r }}
            onPress={() => setReason(r)}
            style={[styles.option, reason === r && styles.selected]}
          >
            <View style={[styles.dot, reason === r && styles.dotSelected]} />
            <AppText style={{ flex: 1 }}>{DRIVER_REJECT_REASON_LABELS[r]}</AppText>
          </Pressable>
        ))}
      </View>
      {reason ? (
        <View style={styles.preview}>
          <AppText variant="small">The driver will see:</AppText>
          <AppText>Reason: {DRIVER_REJECT_REASON_TEXT[reason]}</AppText>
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
