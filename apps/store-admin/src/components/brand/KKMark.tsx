import { View } from 'react-native'
import { AppText, theme } from '@repo/ui'

/**
 * The small Klick&Kolleka mark that goes on every printed item: the store's
 * brand leads, K&K stays small (co-branding rule, spec §7).
 * `tone` picks ink-on-light or light-on-dark.
 */
export function KKMark({ size = 10, tone = 'dark', prefix = 'on' }: { size?: number; tone?: 'dark' | 'light'; prefix?: string | null }) {
  const ink = tone === 'dark' ? theme.color.textStrong : theme.color.textInverse
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline' }} accessible accessibilityLabel={`${prefix ? `${prefix} ` : ''}Klick and Kolleka`}>
      {prefix ? <AppText style={{ fontSize: size, lineHeight: size * 1.3, color: ink, opacity: 0.75 }}>{prefix} </AppText> : null}
      <AppText style={{ fontSize: size, lineHeight: size * 1.3, color: ink, fontWeight: theme.weight.bold }}>Klick</AppText>
      {/* The Lime "&" sits on an Ink pill so it stays visible on light paper too. */}
      <View
        style={{
          backgroundColor: theme.color.textStrong,
          borderRadius: size,
          paddingHorizontal: size * 0.25,
          marginHorizontal: size * 0.1,
        }}
      >
        <AppText style={{ fontSize: size, lineHeight: size * 1.3, color: theme.color.brandPrimary, fontWeight: theme.weight.bold }}>&</AppText>
      </View>
      <AppText style={{ fontSize: size, lineHeight: size * 1.3, color: ink, fontWeight: theme.weight.bold }}>Kolleka</AppText>
    </View>
  )
}
