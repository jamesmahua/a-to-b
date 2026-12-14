import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { DRIVER_CHECK_LABELS } from '@repo/types'
import { AppText, Button, TextField, theme } from '@repo/ui'
import { formatDate, formatWhen, toInputDate, validateExpiry, type ChecklistRow } from '../lib/drivers'

export interface ChecklistItemProps {
  row: ChecklistRow
  today: string
  /** False once decided: the record shows, nothing can change. */
  editable: boolean
  busy: boolean
  onTick: (expiry: string | null) => void
  onUntick: () => void
}

/**
 * One line of the manual document check. Items with an expiry date ask for the
 * date printed on the real document (pre-filled from the application), so the
 * record holds what was actually seen. Never a document number.
 */
export function ChecklistItem({ row, today, editable, busy, onTick, onUntick }: ChecklistItemProps) {
  const label = DRIVER_CHECK_LABELS[row.item]
  const [expiry, setExpiry] = useState(row.suggestedExpiry ? toInputDate(row.suggestedExpiry) : '')
  const [error, setError] = useState<string | null>(null)

  // Follow the live record (e.g. another admin ticked it, or the driver edited).
  useEffect(() => {
    setExpiry(row.suggestedExpiry ? toInputDate(row.suggestedExpiry) : '')
    setError(null)
  }, [row.suggestedExpiry, row.state])

  const tick = () => {
    if (!row.needsExpiry) return onTick(null)
    const result = validateExpiry(expiry, today)
    if ('error' in result) return setError(result.error)
    setError(null)
    onTick(result.date)
  }

  const done = row.state === 'done'
  return (
    <View style={[styles.row, done && styles.done, row.state === 'stale' && styles.stale]}>
      <View style={styles.titleRow}>
        <View style={[styles.box, done && styles.boxDone]}>
          {done ? <AppText style={styles.tickMark}>✓</AppText> : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" style={{ fontSize: theme.text.base }}>
            {label.title}
          </AppText>
          <AppText variant="small">{label.hint}</AppText>
        </View>
      </View>

      {row.tick ? (
        <AppText variant="small" style={row.state === 'stale' ? { color: theme.color.danger } : undefined}>
          {row.state === 'stale'
            ? `The driver changed their application after ${row.tick.byName} ticked this. Check it again.`
            : `Ticked by ${row.tick.byName}, ${formatWhen(row.tick.at)}${row.tick.expiry ? ` · expires ${formatDate(row.tick.expiry)}` : ''}`}
        </AppText>
      ) : null}

      {editable && !done ? (
        <View style={{ gap: theme.space[2] }}>
          {row.needsExpiry ? (
            <TextField
              label="Expiry date on the document"
              value={expiry}
              onChangeText={setExpiry}
              placeholder="e.g. 28/05/2027"
              error={error}
              inputMode="numeric"
            />
          ) : null}
          <Button label={row.state === 'stale' ? 'Checked again' : 'Checked'} onPress={tick} loading={busy} fullWidth={false} />
        </View>
      ) : null}

      {editable && done ? (
        <Pressable accessibilityRole="button" onPress={onUntick} disabled={busy} style={styles.untick}>
          <AppText variant="label">Untick</AppText>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    gap: theme.space[2],
    padding: theme.space[4],
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.color.borderSubtle,
    backgroundColor: theme.color.surfaceCard,
  },
  done: { borderColor: theme.color.success },
  stale: { borderColor: theme.color.danger },
  titleRow: { flexDirection: 'row', gap: theme.space[3], alignItems: 'flex-start' },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: theme.color.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  boxDone: { backgroundColor: theme.color.brandPrimary, borderColor: theme.color.brandPrimary },
  tickMark: { color: theme.color.onBrandPrimary, fontWeight: '700' },
  untick: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' },
})
