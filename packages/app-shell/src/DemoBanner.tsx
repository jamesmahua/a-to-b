import { Platform, StyleSheet, View } from 'react-native'
import { AppText, theme } from '@repo/ui'

/**
 * A thin strip across the top of every app on the hosted demo, so nobody mistakes
 * it for the live service. Shown only in a build made with EXPO_PUBLIC_DEMO_MODE=true
 * (`npm run build:hosting` sets it), and only in the browser.
 */
const SHOW = process.env.EXPO_PUBLIC_DEMO_MODE === 'true' && Platform.OS === 'web'

export function DemoBanner() {
  if (!SHOW) return null
  return (
    <View style={styles.bar} accessibilityRole="alert">
      <AppText variant="small" style={styles.text}>
        Demo version: orders and payments aren’t real.
      </AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: theme.color.brandPrimary,
    paddingVertical: theme.space[1],
    paddingHorizontal: theme.space[3],
    alignItems: 'center',
  },
  text: { color: theme.color.onBrandPrimary, textAlign: 'center' },
})
