import { useEffect } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Link } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText, theme } from '@repo/ui'
import { useApplications } from '../lib/applications'
import { arrivalMessage } from '../lib/sections'

const SHOW_FOR_MS = 12_000

/**
 * "New driver application: Thabo · View" at the top of the screen when an
 * application arrives while the admin app is open. Hides itself after 12 s.
 * Push and email for admins come later, with Cloud Functions (spec §9.4).
 */
export function ArrivalToast() {
  const { arrivals, dismissArrivals } = useApplications()
  const insets = useSafeAreaInsets()

  useEffect(() => {
    if (arrivals.length === 0) return
    const timer = setTimeout(dismissArrivals, SHOW_FOR_MS)
    return () => clearTimeout(timer)
  }, [arrivals, dismissArrivals])

  if (arrivals.length === 0) return null

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + theme.space[2] }]}>
      <View style={styles.toast} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <AppText style={styles.text} numberOfLines={2}>
          {arrivalMessage(arrivals)}
        </AppText>
        <Link href={arrivals.length === 1 ? `/drivers/${arrivals[0]!.uid}` : '/drivers'} asChild>
          <Pressable accessibilityRole="link" onPress={dismissArrivals} style={styles.action}>
            <AppText variant="label" style={styles.actionText}>
              View
            </AppText>
          </Pressable>
        </Link>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={dismissArrivals} style={styles.action}>
          <AppText variant="label" style={styles.text}>
            ✕
          </AppText>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: theme.space[4], zIndex: 50 },
  toast: {
    width: '100%',
    maxWidth: 560,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space[2],
    paddingLeft: theme.space[4],
    paddingRight: theme.space[1],
    paddingVertical: theme.space[1],
    borderRadius: theme.radius.md,
    backgroundColor: theme.color.textStrong, // Ink
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: { flex: 1, color: theme.color.textInverse },
  action: { minHeight: theme.touch, minWidth: theme.touch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.space[2] },
  actionText: { color: theme.color.brandPrimary }, // Lime on Ink
})
