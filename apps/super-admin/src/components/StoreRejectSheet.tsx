import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import {
  STORE_APPROVAL_NOTE_MAX,
  STORE_REJECT_REASONS,
  STORE_REJECT_REASON_LABELS,
  storeRejectNote,
  type StoreRejectReason,
} from '@repo/types'
import { AppText, Button, Notice, Sheet, TextField, theme } from '@repo/ui'

export interface StoreRejectSheetProps {
  visible: boolean
  name: string
  busy: boolean
  error: string | null
  onConfirm: (reason: StoreRejectReason, note: string | null) => void
  onClose: () => void
}

/**
 * Pick a reason, optionally add a short note on what to fix, see exactly what
 * the store will read, then confirm. The note is about the store's details,
 * never about a person: the owner reads it word for word.
 */
export function StoreRejectSheet({ visible, name, busy, error, onConfirm, onClose }: StoreRejectSheetProps) {
  const [reason, setReason] = useState<StoreRejectReason | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    if (visible) {
      setReason(null)
      setNote('')
    }
  }, [visible])

  const tooLong = note.trim().length > STORE_APPROVAL_NOTE_MAX

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`Reject ${name}?`}
      footer={
        <Button
          label={reason ? 'Reject store' : 'Pick a reason'}
          variant="danger"
          disabled={!reason || tooLong}
          loading={busy}
          onPress={() => reason && onConfirm(reason, note.trim() || null)}
        />
      }
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <View style={{ gap: theme.space[2] }} accessibilityRole="radiogroup">
        {STORE_REJECT_REASONS.map((r) => (
          <Pressable
            key={r}
            accessibilityRole="radio"
            accessibilityState={{ selected: reason === r }}
            onPress={() => setReason(r)}
            style={[styles.option, reason === r && styles.selected]}
          >
            <View style={[styles.dot, reason === r && styles.dotSelected]} />
            <AppText style={{ flex: 1 }}>{STORE_REJECT_REASON_LABELS[r]}</AppText>
          </Pressable>
        ))}
      </View>
      <TextField
        label="What should they fix? (optional)"
        value={note}
        onChangeText={setNote}
        multiline
        placeholder="e.g. Please add your street number."
        error={tooLong ? `Keep it under ${STORE_APPROVAL_NOTE_MAX} characters.` : null}
        hint={`${note.trim().length}/${STORE_APPROVAL_NOTE_MAX}`}
      />
      {reason ? (
        <View style={styles.preview}>
          <AppText variant="small">The store will see:</AppText>
          <AppText>{storeRejectNote(reason, note)}</AppText>
          <AppText variant="small">They can fix their details and send the store again.</AppText>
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
