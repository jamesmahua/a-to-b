import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native'
import { AppText, Button, Card, Screen, theme } from '@repo/ui'
import { CollectionSettingsCard } from '../../components/CollectionSettingsCard'
import { ScreenHeader } from '../../components/ScreenHeader'
import { useMyStore, useNow } from '../../lib/hooks'
import { REPEAT_LABELS, REPEAT_OPTIONS } from '../../lib/alerts'
import { updateAlertSettings, useAlertSettings } from '../../lib/alertSettings'
import { playChime, vibrate } from '../../lib/chime'

/**
 * Settings: delivery and collection (v0.15.0, saved on the store), then order
 * alerts (sound, repeat, vibrate, test; saved on this device only). Store
 * profile and notification preferences come here later (spec §10.3 "Later",
 * §10.4 planned additions). URL: /settings
 */
export default function Settings() {
  const settings = useAlertSettings()
  const myStore = useMyStore()
  const now = useNow()
  const isPhone = Platform.OS !== 'web'

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Settings" />
      <Screen maxWidth={640}>
        {myStore.status === 'ready' && myStore.store.approval !== 'rejected' ? (
          <CollectionSettingsCard store={myStore.store} now={now} />
        ) : null}

        <Card>
          <AppText variant="heading">Order alerts</AppText>

          <Row
            label="Sound for new orders"
            hint="A chime when a new order arrives."
            value={settings.sound}
            onChange={(sound) => updateAlertSettings({ sound })}
          />

          <View style={{ gap: theme.space[2], opacity: settings.sound || settings.vibrate ? 1 : 0.5 }}>
            <AppText variant="label">Remind me while a new order waits</AppText>
            <View style={styles.options} accessibilityRole="radiogroup">
              {REPEAT_OPTIONS.map((seconds) => {
                const selected = settings.repeatSeconds === seconds
                return (
                  <Pressable
                    key={seconds}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => updateAlertSettings({ repeatSeconds: seconds })}
                    style={({ pressed }) => [styles.option, selected && styles.selected, pressed && { opacity: 0.8 }]}
                  >
                    <AppText variant="label" tone={selected ? 'inverse' : 'default'}>
                      {REPEAT_LABELS[seconds]}
                    </AppText>
                  </Pressable>
                )
              })}
            </View>
            <AppText variant="small">Stops as soon as you accept or decline the order.</AppText>
          </View>

          {isPhone ? (
            <Row
              label="Vibrate"
              hint="Buzz the phone with each alert."
              value={settings.vibrate}
              onChange={(v) => updateAlertSettings({ vibrate: v })}
            />
          ) : null}

          <Button
            label="Test the alert"
            variant="secondary"
            onPress={() => {
              playChime()
              if (settings.vibrate) vibrate()
            }}
          />

          <AppText variant="small">
            Alerts play only while the store app is open. Keep it open on the counter phone or tablet, with the volume
            up. These settings are saved on this device only, so each phone or tablet can be set differently.
          </AppText>
        </Card>

        <Card>
          <AppText variant="heading">Coming later</AppText>
          <AppText variant="small">Store profile (hours, phone, delivery areas) and notification preferences.</AppText>
        </Card>
      </Screen>
    </View>
  )
}

function Row({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="small">{hint}</AppText>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: theme.color.borderStrong, true: theme.color.success }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[3] },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[2] },
  option: {
    minHeight: theme.touch,
    justifyContent: 'center',
    paddingHorizontal: theme.space[4],
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.color.borderSubtle,
  },
  selected: { backgroundColor: theme.color.textStrong, borderColor: theme.color.textStrong },
})
