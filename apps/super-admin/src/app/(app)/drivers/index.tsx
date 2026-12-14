import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { watchApprovedDrivers } from '@repo/firebase'
import { saToday, type Driver } from '@repo/types'
import { AppText, Card, ChipTabs, Notice, Screen, theme } from '@repo/ui'
import { AdminHeader } from '../../../components/AdminHeader'
import { DriverCard } from '../../../components/DriverCard'
import { useApplications } from '../../../lib/applications'
import { DRIVER_TABS, groupDrivers, warningTags, type DriverTab } from '../../../lib/drivers'
import { useNow, useSuburbNames } from '../../../lib/hooks'

const EMPTY_TEXT: Record<DriverTab, string> = {
  waiting: 'No new applications. They appear here by themselves when someone applies at /driver/apply.',
  checking: 'Nobody is being checked right now. Tap Check → on a waiting application to start one.',
  approved: 'No approved drivers yet.',
}

/**
 * Drivers section (spec §10.5 step 2): Waiting (applied), Checking (in_review)
 * and Approved, each live. The applications come from the app-wide listener
 * (lib/applications.tsx); approved drivers from the same query dispatch uses.
 */
export default function DriversScreen() {
  const now = useNow()
  const today = saToday(now)
  const suburbName = useSuburbNames()
  const { applications, waitingCount, checkingCount, error } = useApplications()
  const [approved, setApproved] = useState<Driver[]>([])
  const [approvedError, setApprovedError] = useState<string | null>(null)
  const [tab, setTab] = useState<DriverTab>('waiting')

  useEffect(
    () => watchApprovedDrivers(setApproved, () => setApprovedError('We couldn’t load approved drivers. Check your connection.')),
    [],
  )

  const groups = useMemo(() => groupDrivers(applications ?? [], approved, today), [applications, approved, today])
  const needAttention = groups.approved.filter((d) => warningTags(d, today).some((t) => t.tone !== 'info')).length
  const list = groups[tab]

  const summary = applications
    ? `${waitingCount} waiting · ${checkingCount} being checked · ${groups.approved.length} approved`
    : undefined

  return (
    <View style={{ flex: 1 }}>
      <AdminHeader title="Drivers" summary={summary} />
      <Screen maxWidth={720}>
        <ChipTabs
          accessibilityLabel="Driver applications"
          options={DRIVER_TABS.map((t) => ({
            value: t.value,
            label: groups[t.value].length > 0 ? `${t.label} (${groups[t.value].length})` : t.label,
          }))}
          value={tab}
          onChange={setTab}
        />

        {error || approvedError ? <Notice tone="danger">{error ?? approvedError}</Notice> : null}
        {tab === 'approved' && needAttention > 0 ? (
          <Notice tone="danger">
            {needAttention} approved {needAttention === 1 ? 'driver has a document' : 'drivers have documents'} expiring
            within 30 days or already expired. Reminders by push and email come later.
          </Notice>
        ) : null}
        {!applications && !error ? <ActivityIndicator color={theme.color.textStrong} /> : null}

        {applications && list.length === 0 ? (
          <Card>
            <AppText>{EMPTY_TEXT[tab]}</AppText>
          </Card>
        ) : null}

        {list.map((driver) => (
          <DriverCard
            key={driver.uid}
            driver={driver}
            today={today}
            now={now}
            suburbName={suburbName}
            openHref={`/drivers/${driver.uid}`}
          />
        ))}
      </Screen>
    </View>
  )
}
