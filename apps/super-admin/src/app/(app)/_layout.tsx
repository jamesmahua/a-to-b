import { useEffect } from 'react'
import { Platform, View } from 'react-native'
import { Slot } from 'expo-router'
import { RequireRole } from '@repo/app-shell'
import { ArrivalToast } from '../../components/ArrivalToast'
import { ApplicationsProvider, useApplications } from '../../lib/applications'
import { BrandingProvider } from '../../lib/branding-context'
import { adminTitle } from '../../lib/sections'
import { StoresProvider, useStores } from '../../lib/stores-context'

/**
 * Everything inside (app)/ needs a logged-in super_admin. The driver
 * applications, stores and branding listeners live here so every section shares them
 * (header counts, browser tab title, new-application toast).
 */
export default function ProtectedLayout() {
  return (
    <RequireRole>
      <ApplicationsProvider>
        <StoresProvider>
          <BrandingProvider>
            <TabTitle />
            <View style={{ flex: 1 }}>
              <Slot />
              <ArrivalToast />
            </View>
          </BrandingProvider>
        </StoresProvider>
      </ApplicationsProvider>
    </RequireRole>
  )
}

/**
 * Browser only: "(3) K&K Admin" in the tab while driver applications or stores
 * are waiting, so they show even when the admin is on another tab.
 */
function TabTitle() {
  const drivers = useApplications().waitingCount
  const stores = useStores().waitingCount
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = adminTitle(drivers + stores)
  }, [drivers, stores])
  return null
}
