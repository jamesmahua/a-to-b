import { View } from 'react-native'
import { Slot } from 'expo-router'
import { RequireRole } from '@repo/app-shell'
import { ArrivalToast } from '../../components/ArrivalToast'
import { ApplicationsProvider } from '../../lib/applications'

/**
 * Everything inside (app)/ needs a logged-in super_admin. The driver
 * applications listener lives here so every section shares it (header count,
 * browser tab title, new-application toast).
 */
export default function ProtectedLayout() {
  return (
    <RequireRole>
      <ApplicationsProvider>
        <View style={{ flex: 1 }}>
          <Slot />
          <ArrivalToast />
        </View>
      </ApplicationsProvider>
    </RequireRole>
  )
}
