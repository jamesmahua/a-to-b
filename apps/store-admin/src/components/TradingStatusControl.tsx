import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { setTradingStatus } from '@repo/firebase'
import { TRADING_STATUSES, TRADING_STATUS_LABELS, type TradingStatus } from '@repo/types'
import { AppText, Button, Notice, Sheet, theme } from '@repo/ui'
import { TRADING_STATUS_HELP, needsConfirm } from '../lib/products'

const DOT: Record<TradingStatus, string> = {
  open: theme.color.success,
  paused: theme.color.warning,
  closed: theme.color.textMuted,
}

/**
 * Open / Paused / Closed as three big buttons. Leaving Open stops new orders,
 * so that one asks first; going back to Open is instant.
 */
export function TradingStatusControl({ storeId, status }: { storeId: string; status: TradingStatus }) {
  const [confirming, setConfirming] = useState<TradingStatus | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const apply = async (next: TradingStatus) => {
    setSaving(true)
    setError(null)
    try {
      await setTradingStatus(storeId, next)
      setConfirming(null)
    } catch {
      setError('We couldn’t change your store status. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const choose = (next: TradingStatus) => {
    if (next === status || saving) return
    if (needsConfirm(status, next)) setConfirming(next)
    else void apply(next)
  }

  return (
    <View style={{ gap: theme.space[1], alignSelf: 'stretch' }}>
      <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="Store status">
        {TRADING_STATUSES.map((s) => {
          const selected = s === status
          return (
            <Pressable
              key={s}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => choose(s)}
              style={({ pressed }) => [styles.option, selected && styles.selected, pressed && { opacity: 0.8 }]}
            >
              <View style={[styles.dot, { backgroundColor: DOT[s] }]} />
              <AppText variant="label" tone={selected ? 'inverse' : 'default'}>
                {TRADING_STATUS_LABELS[s]}
              </AppText>
            </Pressable>
          )
        })}
      </View>
      {error && !confirming ? <Notice tone="danger">{error}</Notice> : null}

      <Sheet
        visible={confirming !== null}
        onClose={() => setConfirming(null)}
        title={confirming === 'paused' ? 'Pause new orders?' : 'Close your store?'}
        footer={
          <Button
            label={confirming === 'paused' ? 'Pause new orders' : 'Close store'}
            loading={saving}
            onPress={() => confirming && apply(confirming)}
          />
        }
      >
        <AppText>{confirming ? TRADING_STATUS_HELP[confirming] : ''}</AppText>
        <AppText variant="small">You can switch back to Open at any time.</AppText>
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </Sheet>
    </View>
  )
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: theme.color.borderSubtle,
    borderRadius: theme.radius.full,
    padding: 3,
    gap: 3,
  },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space[2],
    minHeight: 40,
    borderRadius: theme.radius.full,
  },
  selected: { backgroundColor: theme.color.textStrong },
  dot: { width: 8, height: 8, borderRadius: 4 },
})
