import { Linking, Pressable, StyleSheet, View } from 'react-native'
import { Link } from 'expo-router'
import {
  CHECK_METHOD_LABELS,
  checkItemsFor,
  isTickCurrent,
  type Driver,
  type VehicleType,
} from '@repo/types'
import { AppText, Card, Tag, theme } from '@repo/ui'
import {
  ageOn,
  callHref,
  displayPhone,
  documentLine,
  formatDate,
  licenceLine,
  sentAgo,
  warningTags,
  whatsappHref,
  type TagTone,
} from '../lib/drivers'

const VEHICLE_LABELS: Record<VehicleType, string> = {
  motorbike: 'Motorbike',
  scooter: 'Scooter',
  car: 'Car',
  bicycle: 'Bicycle',
}

const TONE_COLOURS: Record<TagTone, string> = {
  danger: theme.color.danger,
  warning: theme.color.warning,
  info: theme.color.info,
}

export interface DriverCardProps {
  driver: Driver
  /** YYYY-MM-DD in SA time. */
  today: string
  now: Date
  suburbName: (id: string) => string
  /** Show an "Open" link to the application and checklist (list screen only). */
  openHref?: string
}

/**
 * One driver in the Drivers section: who they are, their documents and
 * vehicle as they applied, warning tags, and Call / WhatsApp to book the check.
 * On the list it links to the full application and checklist (drivers/[uid]).
 */
export function DriverCard({ driver, today, now, suburbName, openHref }: DriverCardProps) {
  const app = driver.application
  const tags = warningTags(driver, today)
  const call = callHref(driver.phone)
  const whatsapp = whatsappHref(driver.phone, driver.firstName)
  const doc = documentLine(driver)
  const licence = licenceLine(driver)

  return (
    <Card>
      <View style={styles.topRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" style={{ fontSize: theme.text.base }}>
            {driver.displayName}
            {app ? <AppText variant="small">{`  ·  age ${ageOn(app.dateOfBirth, today)}`}</AppText> : null}
          </AppText>
          <AppText variant="small">{statusLine(driver, now)}</AppText>
        </View>
        {openHref ? (
          <Link href={openHref} asChild>
            {/* One plain style object: Link asChild drops function styles and refuses arrays. */}
            <Pressable accessibilityRole="link" accessibilityLabel={`Open ${driver.displayName}`} style={styles.open}>
              <AppText variant="label">{driver.approval === 'applied' || driver.approval === 'in_review' ? 'Check →' : 'Open →'}</AppText>
            </Pressable>
          </Link>
        ) : null}
      </View>

      {tags.length > 0 ? (
        <View style={styles.tags}>
          {tags.map((t) => (
            <Tag key={t.label} label={t.label} color={TONE_COLOURS[t.tone]} />
          ))}
        </View>
      ) : null}

      <View style={{ gap: theme.space[1] }}>
        {doc ? <Detail label="Right to work" value={doc} /> : null}
        <Detail
          label="Vehicle"
          value={`${VEHICLE_LABELS[driver.vehicle.type]}${driver.vehicle.registration ? ` · ${driver.vehicle.registration}` : ''}`}
        />
        {licence ? <Detail label="Licence" value={licence} /> : null}
        {driver.operatingSuburbIds.length > 0 ? (
          <Detail label="Areas" value={driver.operatingSuburbIds.map(suburbName).join(', ')} />
        ) : null}
        {!app ? <AppText variant="small">No application form on file (driver added before v0.9.0).</AppText> : null}
      </View>

      <View style={styles.contactRow}>
        <AppText style={{ flex: 1 }}>{displayPhone(driver.phone)}</AppText>
        {call ? <ContactButton label="Call" onPress={() => Linking.openURL(call)} /> : null}
        {whatsapp ? <ContactButton label="WhatsApp" onPress={() => Linking.openURL(whatsapp)} /> : null}
      </View>
    </Card>
  )
}

/** Second line under the name: when they applied, how far the check is, or when approved. */
function statusLine(driver: Driver, now: Date): string {
  const checks = driver.checks
  if (driver.approval === 'in_review' && checks) {
    const items = checkItemsFor(driver.vehicle.type)
    const done = items.filter((i) => isTickCurrent(checks.items[i], driver.application?.submittedAt)).length
    const how = checks.method ? `${CHECK_METHOD_LABELS[checks.method]} · ` : ''
    return `${done} of ${items.length} checked · ${how}started by ${checks.startedByName ?? 'K&K'}`
  }
  if (driver.approval === 'approved') {
    const at = checks?.decidedAt?.toDate()
    if (at && checks?.decidedByName) {
      const date = formatDate(new Date(at.getTime() + 2 * 3_600_000).toISOString().slice(0, 10))
      return `Approved ${date} by ${checks.decidedByName}`
    }
    return 'Approved'
  }
  return sentAgo(driver.application?.submittedAt ?? driver.createdAt, now)
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <AppText variant="small" style={styles.detailLabel}>
        {label}
      </AppText>
      <AppText style={{ flex: 1 }}>{value}</AppText>
    </View>
  )
}

function ContactButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [styles.contact, pressed && { opacity: 0.7 }]}
    >
      <AppText variant="label">{label}</AppText>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space[2] },
  open: {
    minHeight: theme.touch,
    justifyContent: 'center',
    paddingHorizontal: theme.space[4],
    borderRadius: theme.radius.full,
    backgroundColor: theme.color.brandPrimary,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[2] },
  detail: { flexDirection: 'row', gap: theme.space[3] },
  detailLabel: { width: 96, paddingTop: 2 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.space[2],
    paddingTop: theme.space[3],
    borderTopWidth: 1,
    borderTopColor: theme.color.borderSubtle,
  },
  contact: {
    minHeight: theme.touch,
    justifyContent: 'center',
    paddingHorizontal: theme.space[4],
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.color.borderStrong,
  },
})
