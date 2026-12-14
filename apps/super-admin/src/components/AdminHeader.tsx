import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { signOut } from '@repo/firebase'
import { AppText, theme } from '@repo/ui'
import { SectionNav } from './SectionNav'

/**
 * Top of every super admin screen: "K&K Admin" and log out, the section
 * switcher (Dispatch · Drivers, more later), then this screen's title and a
 * one-line live summary.
 */
export function AdminHeader({ title, summary }: { title: string; summary?: string }) {
  const insets = useSafeAreaInsets() // keeps clear of the phone's notch / status bar
  return (
    <View style={[styles.bar, { paddingTop: theme.space[2] + insets.top }]}>
      <View style={styles.inner}>
        <View style={styles.row}>
          <AppText variant="small" style={{ flex: 1 }}>
            K&K Admin
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => signOut()}
            style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}
          >
            <AppText variant="label">Log out</AppText>
          </Pressable>
        </View>
        <SectionNav />
        <View style={{ gap: 2, paddingTop: theme.space[2] }}>
          <AppText variant="heading" numberOfLines={1}>
            {title}
          </AppText>
          {summary ? <AppText variant="small">{summary}</AppText> : null}
        </View>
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
  inner: { width: '100%', maxWidth: 720 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[2] },
  button: { minHeight: theme.touch, justifyContent: 'center', paddingHorizontal: theme.space[2] },
})
