import { useState } from 'react'
import { Pressable, StyleSheet, Switch, View } from 'react-native'
import { setProductInStock } from '@repo/firebase'
import { formatRand, type Product } from '@repo/types'
import { AppText, theme } from '@repo/ui'

export interface ProductStockRowProps {
  product: Product
  onEditPrice: (product: Product) => void
  onError: (message: string) => void
}

/**
 * One product: name, price (tap to change) and an In stock / Sold out switch.
 * Firestore shows the change on screen straight away (even offline) and syncs
 * it when it can, so the switch never waits for the network.
 */
export function ProductStockRow({ product, onEditPrice, onError }: ProductStockRowProps) {
  const [busy, setBusy] = useState(false)

  const toggle = async (inStock: boolean) => {
    setBusy(true)
    try {
      await setProductInStock(product.storeId, product.id, inStock)
    } catch {
      onError(`We couldn’t update ${product.name}. Check your connection and try again.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={[styles.row, !product.inStock && styles.soldOut]}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText numberOfLines={2}>{product.name}</AppText>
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
      </View>
      <View style={styles.stock}>
        <AppText variant="small" tone={product.inStock ? 'default' : 'danger'}>
          {product.inStock ? 'In stock' : 'Sold out'}
        </AppText>
        <Switch
          accessibilityLabel={`${product.name} in stock`}
          value={product.inStock}
          disabled={busy}
          onValueChange={toggle}
          trackColor={{ false: theme.color.borderStrong, true: theme.color.success }}
        />
      </View>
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
  soldOut: { opacity: 0.6 },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: theme.space[2], alignSelf: 'flex-start', minHeight: 32 },
  stock: { alignItems: 'center', gap: theme.space[1], minWidth: 64 },
})
