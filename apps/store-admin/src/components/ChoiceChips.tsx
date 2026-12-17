// Copied from apps/driver (v0.9.0). Candidate to move to packages/ui once a third app needs it.
import { Pressable, StyleSheet, View } from 'react-native'
import { AppText, theme } from '@repo/ui'

export interface Choice<T extends string> {
  value: T
  label: string
}

interface ChoiceChipsProps<T extends string> {
  label: string
  options: Choice<T>[]
  /** One value (single choice) or several (pick many). */
  selected: T[]
  onToggle: (value: T) => void
  hint?: string
  error?: string | null
  multi?: boolean
}

/**
 * Tappable answers that wrap onto several lines (unlike ChipTabs, which scrolls).
 * Big enough to hit with a thumb; the selected ones fill with the brand colour.
 */
export function ChoiceChips<T extends string>({ label, options, selected, onToggle, hint, error, multi }: ChoiceChipsProps<T>) {
  return (
    <View style={styles.wrap} accessibilityRole={multi ? undefined : 'radiogroup'} accessibilityLabel={label}>
      <AppText variant="label">{label}</AppText>
      {hint ? <AppText variant="small">{hint}</AppText> : null}
      <View style={styles.row}>
        {options.map((o) => {
          const on = selected.includes(o.value)
          return (
            <Pressable
              key={o.value}
              accessibilityRole={multi ? 'checkbox' : 'radio'}
              accessibilityState={multi ? { checked: on } : { selected: on }}
              onPress={() => onToggle(o.value)}
              style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && { opacity: 0.8 }]}
            >
              <AppText variant="label" style={on ? styles.textOn : undefined}>
                {o.label}
              </AppText>
            </Pressable>
          )
        })}
      </View>
      {error ? (
        <AppText variant="small" style={{ color: theme.color.danger }}>
          {error}
        </AppText>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space[2] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[2] },
  chip: {
    minHeight: theme.touch,
    justifyContent: 'center',
    paddingHorizontal: theme.space[4],
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: theme.color.borderSubtle,
    backgroundColor: theme.color.surfaceCard,
  },
  chipOn: { backgroundColor: theme.color.brandPrimary, borderColor: theme.color.textStrong },
  textOn: { color: theme.color.onBrandPrimary },
})
