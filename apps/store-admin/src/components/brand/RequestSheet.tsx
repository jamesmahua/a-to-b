import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { requestBranding } from '@repo/firebase'
import { BRANDING_ITEM_LABELS, BRANDING_ITEM_SIZES, BRANDING_QUANTITIES, type BrandingItem } from '@repo/types'
import { AppText, Button, Notice, Sheet, TextField, theme } from '@repo/ui'
import { cleanNote, isValidQuantity } from '../../lib/brand'

export interface RequestSheetProps {
  /** The item being requested. `null` keeps the sheet closed. */
  item: BrandingItem | null
  storeId: string
  storeName: string
  uid: string
  onClose: () => void
  onSent: (item: BrandingItem) => void
}

/**
 * "Request this": pick how many, add an optional note, send. Nothing is charged
 * here: Klick&Kolleka confirms the price before anything is printed.
 */
export function RequestSheet({ item, storeId, storeName, uid, onClose, onSent }: RequestSheetProps) {
  const [quantity, setQuantity] = useState<number>(BRANDING_QUANTITIES[0])
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!item) return
    setQuantity(item === 'bag_sticker' ? 50 : 1)
    setNote('')
    setError(null)
  }, [item])

  const send = async () => {
    if (!item || !isValidQuantity(quantity)) return
    setSending(true)
    setError(null)
    try {
      await requestBranding({ storeId, storeName, requestedByUid: uid, item, quantity, note: cleanNote(note) })
      onSent(item)
    } catch {
      setError('We couldn’t send your request. Check your connection and try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Sheet
      visible={item !== null}
      onClose={onClose}
      title={item ? `Request: ${BRANDING_ITEM_LABELS[item]}` : ''}
      footer={<Button label="Send request" loading={sending} onPress={send} />}
    >
      {item ? <AppText variant="small">{BRANDING_ITEM_SIZES[item]}</AppText> : null}

      <AppText variant="label">How many?</AppText>
      <View style={styles.row} accessibilityRole="radiogroup">
        {BRANDING_QUANTITIES.map((q) => {
          const selected = q === quantity
          return (
            <Pressable
              key={q}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setQuantity(q)}
              style={({ pressed }) => [styles.qty, selected && styles.selected, pressed && { opacity: 0.8 }]}
            >
              <AppText variant="label" tone={selected ? 'inverse' : 'default'}>
                {q}
              </AppText>
            </Pressable>
          )
        })}
      </View>

      <TextField
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        placeholder="e.g. one for each window"
        maxLength={500}
        multiline
      />

      <Notice tone="info">
        We’ll contact you with a price before anything is printed. You can say no; sending a request costs nothing.
      </Notice>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[2] },
  qty: {
    minWidth: 56,
    minHeight: theme.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.color.borderSubtle,
    paddingHorizontal: theme.space[3],
  },
  selected: { backgroundColor: theme.color.textStrong, borderColor: theme.color.textStrong },
})
