import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Link } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { signOut } from '@repo/firebase'
import type { Store } from '@repo/types'
import { AppText, theme } from '@repo/ui'
import { updateAlertSettings, useAlertSettings } from '../lib/alertSettings'
import { TradingStatusControl } from './TradingStatusControl'

const LINKS = [
  { href: '/products', label: 'Products' },
  { href: '/history', label: 'History' },
  { href: '/brand', label: 'Your brand' },
  { href: '/settings', label: 'Settings' },
] as const

/**
 * Top of the store admin app:
 * row 1: store name, order-sound on/off (approved stores only), log out
 * row 2: Open / Paused / Closed (once the store is approved)
 * row 3: Products · History · Your brand · Settings (scrolls sideways on narrow phones)
 */
export function BoardHeader({ store }: { store: Pick<Store, 'id' | 'name' | 'approval' | 'tradingStatus'> }) {
  const insets = useSafeAreaInsets() // keeps clear of the phone's notch / status bar
  const { sound } = useAlertSettings()

  return (
    <View style={[styles.bar, { paddingTop: theme.space[2] + insets.top }]}>
      <View style={styles.inner}>
        <View style={styles.row}>
          <AppText variant="heading" numberOfLines={1} style={{ flex: 1 }}>
            {store.name}
          </AppText>
          {store.approval === 'approved' ? (
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: sound }}
              accessibilityLabel="New-order sound"
              onPress={() => updateAlertSettings({ sound: !sound })}
              style={({ pressed }) => [styles.pill, sound ? styles.pillOn : styles.pillOff, pressed && { opacity: 0.8 }]}
            >
              <View style={[styles.dot, { backgroundColor: sound ? theme.color.success : theme.color.textMuted }]} />
              <AppText variant="label">{sound ? 'Sound on' : 'Muted'}</AppText>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => signOut()}
            style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}
          >
            <AppText variant="label">Log out</AppText>
          </Pressable>
        </View>

        {store.approval === 'approved' ? <TradingStatusControl storeId={store.id} status={store.tradingStatus} /> : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.links}>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} asChild>
              <Pressable accessibilityRole="link" style={styles.link}>
                <AppText variant="label">{l.label}</AppText>
              </Pressable>
            </Link>
          ))}
        </ScrollView>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: theme.space[5],
    paddingBottom: theme.space[2],
    backgroundColor: theme.color.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: theme.color.borderSubtle,
    alignItems: 'center',
  },
  inner: { width: '100%', maxWidth: 640, gap: theme.space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[2] },
  button: { minHeight: theme.touch, justifyContent: 'center', paddingHorizontal: theme.space[2] },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space[2],
    minHeight: 36,
    paddingHorizontal: theme.space[3],
    borderRadius: theme.radius.full,
    borderWidth: 1,
  },
  pillOn: { borderColor: theme.color.success },
  pillOff: { borderColor: theme.color.borderStrong, backgroundColor: theme.color.surfacePage },
  dot: { width: 8, height: 8, borderRadius: 4 },
  links: { gap: theme.space[2], paddingVertical: 2 },
  // Plain style object, not an array or function: Link asChild drops those on web (see admin fix 3a54f11).
  link: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: theme.space[3],
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.color.borderSubtle,
    backgroundColor: theme.color.surfacePage,
  },
})
