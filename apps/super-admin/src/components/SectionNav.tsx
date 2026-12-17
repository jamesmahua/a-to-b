import { Pressable, StyleSheet, View } from 'react-native'
import { Link, usePathname } from 'expo-router'
import { AppText, theme } from '@repo/ui'
import { useApplications } from '../lib/applications'
import { SECTIONS, activeSection } from '../lib/sections'
import { useBranding } from '../lib/branding-context'
import { useStores } from '../lib/stores-context'

/**
 * Dispatch · Drivers · Stores · Branding · Settings. Real links in the
 * browser; the current section is underlined in Lime. Drivers, Stores and
 * Branding show how many are waiting.
 */
export function SectionNav() {
  const pathname = usePathname()
  const current = activeSection(pathname)
  const { waitingCount } = useApplications()
  const { waitingCount: storesWaiting } = useStores()
  const { newCount: brandingNew } = useBranding()

  return (
    <View style={styles.row} accessibilityRole="tablist">
      {SECTIONS.map((section) => {
        const active = section.href === current
        const count = section.href === '/drivers' ? waitingCount : section.href === '/stores'
              ? storesWaiting
              : section.href === '/branding'
                ? brandingNew
                : 0
        return (
          <Link key={section.href} href={section.href} asChild>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={count > 0 ? `${section.label}, ${count} waiting` : section.label}
              // Link asChild needs ONE style object: it drops function styles
              // (({ pressed }) => …) and refuses arrays, so merge them first.
              style={StyleSheet.flatten([styles.tab, active && styles.active])}
            >
              <AppText variant="label" style={active ? styles.activeText : undefined}>
                {section.label}
              </AppText>
              {count > 0 ? (
                <View style={styles.badge}>
                  <AppText variant="small" style={styles.badgeText}>
                    {count}
                  </AppText>
                </View>
              ) : null}
            </Pressable>
          </Link>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: theme.space[1], flexWrap: 'wrap' },
  tab: {
    minHeight: theme.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space[2],
    paddingHorizontal: theme.space[3],
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  active: { borderBottomColor: theme.color.brandPrimary },
  activeText: { color: theme.color.textStrong },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.brandPrimary,
  },
  badgeText: { color: theme.color.onBrandPrimary, fontWeight: '700' },
})
