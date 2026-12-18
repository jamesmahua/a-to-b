import { ActivityIndicator, View } from 'react-native'
import { ProductsManager } from '@repo/app-shell'
import { useAuth } from '@repo/firebase'
import { Notice, Screen, theme } from '@repo/ui'
import { RegisterStoreCard } from '../../components/RegisterStoreCard'
import { ScreenHeader } from '../../components/ScreenHeader'
import { useMyStore } from '../../lib/hooks'

/**
 * Products (URL: /products): add, edit and hide products, categories, the
 * sold-out switch and prices. The screen itself is shared with super admin
 * (`ProductsManager` in @repo/app-shell, v0.14.0). Works while the store is
 * waiting for approval too, so it can open with a full menu.
 */
export default function Products() {
  const myStore = useMyStore()
  const { user, profile } = useAuth()
  const store = myStore.status === 'ready' ? myStore.store : null
  const editor = user ? { uid: user.uid, name: profile?.firstName || 'Store', role: 'store_admin' as const } : null

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Products" />
      <Screen maxWidth={640}>
        {myStore.status === 'no_store' ? <RegisterStoreCard /> : null}
        {myStore.status === 'error' ? <Notice tone="danger">We couldn’t load your store. Check your connection.</Notice> : null}
        {myStore.status === 'loading' ? <ActivityIndicator color={theme.color.textStrong} /> : null}
        {store?.approval === 'rejected' ? (
          <Notice tone="info">Fix your store details and send them again first. You can add products once your store is back with us.</Notice>
        ) : null}
        {store && store.approval !== 'rejected' ? <ProductsManager store={store} editor={editor} viewer="store" /> : null}
      </Screen>
    </View>
  )
}
