import { useState } from 'react'
import { Pressable, StyleSheet, Switch, View } from 'react-native'
import { setProductActive, setProductInStock, type ProductEditor } from '@repo/firebase'
import { formatRand, type Product } from '@repo/types'
import { AppText, Tag, theme } from '@repo/ui'
import { productSaveError } from './errors'

export interface ProductRowProps {
  product: Product
  editor: ProductEditor
  /** Whose screen this is: the store sees "Changed by K&K"; K&K sees who changed it last. */
  viewer: 'store' | 'admin'
  onEdit: (product: Product) => void
  onEditPrice: (product: Product) => void
  onError: (message: string) => void
}

/**
 * One product: name (tap to edit), price (tap to change) and an In stock / Sold
 * out switch. Hidden products show **Show again** instead of the switch. The
 * switch never waits for the network: Firestore shows it at once and syncs.
 */
export function ProductRow({ product, editor, viewer, onEdit, onEditPrice, onError }: ProductRowProps) {
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } catch (e) {
      onError(`We couldn’t update ${product.name}. ${productSaveError(e)}`)
    } finally {
      setBusy(false)
    }
  }

  const byKK = product.changedBy?.role === 'super_admin'
  const note =
    viewer === 'store'
      ? byKK
        ? 'Changed by K&K'
        : null
      : product.changedBy
        ? `Last changed by ${product.changedBy.name} (${byKK ? 'K&K' : 'store'})`
        : null

  return (
    <View style={StyleSheet.flatten([styles.row, (!product.inStock || !product.active) && styles.dim])}>
      <View style={{ flex: 1, gap: 2 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${product.name}`} onPress={() => onEdit(product)} hitSlop={6}>
          <AppText numberOfLines={2} style={styles.name}>
            {product.name}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Price ${formatRand(product.basePriceCents)}. Change price`}
          onPress={() => onEditPrice(product)}
          hitSlop={8}
          style={({ pressed }) => [styles.price, pressed && { opacity: 0.6 }]}
        >
          <AppText variant="label">{formatRand(product.basePriceCents)}</AppText>
          <AppText variant="small">Change</AppText>
        </Pressable>
        {note ? (
          <View style={{ flexDirection: 'row' }}>
            <Tag label={note} color={byKK ? theme.color.info : theme.color.textMuted} variant="outline" />
          </View>
        ) : null}
      </View>
      {product.active ? (
        <View style={styles.stock}>
          <AppText variant="small" tone={product.inStock ? 'default' : 'danger'}>
            {product.inStock ? 'In stock' : 'Sold out'}
          </AppText>
          <Switch
            accessibilityLabel={`${product.name} in stock`}
            value={product.inStock}
            disabled={busy}
            onValueChange={(v) => run(() => setProductInStock(product.storeId, product.id, v, editor))}
            trackColor={{ false: theme.color.borderStrong, true: theme.color.success }}
          />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => run(() => setProductActive(product.storeId, product.id, true, editor))}
          style={styles.show}
        >
          <AppText variant="label">Show again</AppText>
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space[3],
    paddingVertical: theme.space[3],
    borderTopWidth: 1,
    borderTopColor: theme.color.borderSubtle,
  },
  dim: { opacity: 0.65 },
  name: { textDecorationLine: 'underline', textDecorationColor: theme.color.borderSubtle },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: theme.space[2], alignSelf: 'flex-start', minHeight: 32 },
  stock: { alignItems: 'center', gap: theme.space[1], minWidth: 64 },
  show: {
    minHeight: theme.touch,
    justifyContent: 'center',
    paddingHorizontal: theme.space[4],
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.color.borderStrong,
  },
})
