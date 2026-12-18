import { useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Link, useLocalSearchParams } from 'expo-router'
import { ProductsManager } from '@repo/app-shell'
import { useAuth } from '@repo/firebase'
import { AppText, Card, Notice, Screen, theme } from '@repo/ui'
import { AdminHeader } from '../../../../components/AdminHeader'
import { useStores } from '../../../../lib/stores-context'

/**
 * One store's products, edited by K&K (v0.14.0): the same editor the store has
 * (`ProductsManager`). Works for waiting stores too, so K&K can load a menu
 * before approval. Each change is recorded as K&K's; the store sees "Changed by K&K".
 */
export default function StoreProductsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user, profile } = useAuth()
  const { stores, error } = useStores()
  const store = useMemo(() => (stores ? (stores.find((s) => s.id === id) ?? null) : undefined), [stores, id])
  const editor = user ? { uid: user.uid, name: profile?.firstName || 'Admin', role: 'super_admin' as const } : null

  return (
    <View style={{ flex: 1 }}>
      <AdminHeader title={store ? `${store.name}: products` : 'Products'} summary={store ? 'Changes show to the store as “Changed by K&K”' : undefined} />
      <Screen maxWidth={720}>
        <Link href={`/stores/${id}`} asChild>
          {/* One plain style object: Link asChild drops function styles and refuses arrays. */}
          <Pressable accessibilityRole="link" style={styles.back}>
            <AppText variant="label">← {store?.name ?? 'Store'}</AppText>
          </Pressable>
        </Link>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {store === null ? (
          <Card>
            <AppText>This store doesn’t exist (any more).</AppText>
          </Card>
        ) : null}
        {store ? <ProductsManager store={store} editor={editor} viewer="admin" /> : null}
      </Screen>
    </View>
  )
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' },
})
