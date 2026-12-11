import { Pressable, StyleSheet, View } from 'react-native'
import { Link } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { signOut } from '@repo/firebase'
import type { Store } from '@repo/types'
import { AppText, theme } from '@repo/ui'
import { TradingStatusControl } from './TradingStatusControl'

/**
 * Top of the store admin app: store name, Products and Your brand links, log out, and the
 * Open / Paused / Closed switch (only once the store is approved, because a
 * pending store isn't visible to customers anyway).
 */
export function BoardHeader({ store }: { store: Pick<Store, 'id' | 'name' | 'approval' | 'tradingStatus'> }) {
  const insets = useSafeAreaInsets() // keeps clear of the phone's notch / status bar
  return (
    <View style={[styles.bar, { paddingTop: theme.space[2] + insets.top }]}>
      <View style={styles.inner}>
        <View style={styles.row}>
          <AppText variant="heading" numberOfLines={1} style={{ flex: 1 }}>
            {store.name}
          </AppText>
          <Link href="/products" asChild>
            <Pressable accessibilityRole="link" style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}>
              <AppText variant="label">Products</AppText>
            </Pressable>
          </Link>
          <Link href="/brand" asChild>
            <Pressable accessibilityRole="link" style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}>
              <AppText variant="label">Your brand</AppText>
            </Pressable>
          </Link>
          <Pressable
            accessibilityRole="button"
            onPress={() => signOut()}
            style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}
          >
            <AppText variant="label">Log out</AppText>
          </Pressable>
        </View>
        {store.approval === 'approved' ? <TradingStatusControl storeId={store.id} status={store.tradingStatus} /> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: theme.space[5],
    paddingBottom: theme.space[3],
    backgroundColor: theme.color.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: theme.color.borderSubtle,
    alignItems: 'center',
  },
  inner: { width: '100%', maxWidth: 640, gap: theme.space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[1] },
  button: { minHeight: theme.touch, justifyContent: 'center', paddingHorizontal: theme.space[2] },
})
