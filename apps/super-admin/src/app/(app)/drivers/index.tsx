import { View } from 'react-native'
import { AppText, Card, Notice, Screen } from '@repo/ui'
import { AdminHeader } from '../../../components/AdminHeader'
import { useApplications } from '../../../lib/applications'

/**
 * Drivers section (spec §10.5 step 2). Step 2.2 adds the section switcher only;
 * the Waiting / Checking / Approved lists arrive in step 2.3.
 */
export default function DriversScreen() {
  const { applications, waitingCount, checkingCount, error } = useApplications()
  const summary = applications ? `${waitingCount} waiting · ${checkingCount} being checked` : undefined

  return (
    <View style={{ flex: 1 }}>
      <AdminHeader title="Drivers" summary={summary} />
      <Screen maxWidth={720}>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Card>
          <AppText>Driver applications will be listed here, with the document checklist.</AppText>
          {applications?.map((d) => (
            <AppText key={d.uid} variant="small">
              {d.displayName} · {d.approval === 'applied' ? 'Waiting' : 'Being checked'}
            </AppText>
          ))}
        </Card>
      </Screen>
    </View>
  )
}
