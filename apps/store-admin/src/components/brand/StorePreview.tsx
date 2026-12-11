import { StyleSheet, View } from 'react-native'
import { TRADING_STATUS_LABELS, VERTICAL_LABELS, type Store } from '@repo/types'
import { AppText, ImageTile, Tag, theme } from '@repo/ui'

/**
 * How customers see the store in the customer app: the card on the Home list
 * and the header of the store page. Same layout as the customer app's
 * StoreCard and store header, built from the store's live data.
 */
export function StorePreview({ store }: { store: Store }) {
  const accent = theme.color.vertical[store.vertical]
  const open = store.tradingStatus === 'open'
  const categories = [...store.categories].sort((a, b) => a.sort - b.sort)

  return (
    <View style={{ gap: theme.space[4] }}>
      <View style={{ gap: theme.space[2] }}>
        <AppText variant="label">On the Home list</AppText>
        <View style={[styles.card, !open && { opacity: 0.7 }]}>
          <ImageTile imageUrl={store.imageUrl} label={store.name} color={accent} size={64} />
          <View style={{ flex: 1, gap: theme.space[1] }}>
            <AppText variant="heading" numberOfLines={1}>
              {store.name}
            </AppText>
            {store.description ? (
              <AppText variant="small" numberOfLines={2}>
                {store.description}
              </AppText>
            ) : null}
            <View style={styles.tags}>
              <Tag label={VERTICAL_LABELS[store.vertical]} color={accent} />
              {open ? null : <Tag label={TRADING_STATUS_LABELS[store.tradingStatus]} color={theme.color.textMuted} variant="solid" />}
            </View>
          </View>
        </View>
      </View>

      <View style={{ gap: theme.space[2] }}>
        <AppText variant="label">At the top of your store page</AppText>
        <View style={styles.page}>
          <View style={{ flexDirection: 'row', gap: theme.space[4], alignItems: 'center' }}>
            <ImageTile imageUrl={store.imageUrl} label={store.name} color={accent} size={64} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="title" numberOfLines={2}>
                {store.name}
              </AppText>
              <AppText variant="small" numberOfLines={1}>
                {store.address.line1}, {store.address.suburbName}
              </AppText>
              <View style={styles.tags}>
                <Tag label={VERTICAL_LABELS[store.vertical]} color={accent} />
                <Tag label={TRADING_STATUS_LABELS[store.tradingStatus]} color={open ? theme.color.success : theme.color.textMuted} />
              </View>
            </View>
          </View>
          {store.description ? <AppText>{store.description}</AppText> : null}
          <View style={styles.tags}>
            {categories.slice(0, 4).map((c) => (
              <View key={c.id} style={styles.chip}>
                <AppText variant="small">{c.name}</AppText>
              </View>
            ))}
            {categories.length > 4 ? <AppText variant="small">+{categories.length - 4}</AppText> : null}
          </View>
        </View>
      </View>

      <AppText variant="small">
        Photo and logo: coming soon. Until then customers see your initials on your category colour, which costs them no data.
      </AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: theme.space[4],
    padding: theme.space[4],
    backgroundColor: theme.color.surfaceCard,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.color.borderSubtle,
  },
  page: {
    gap: theme.space[3],
    padding: theme.space[4],
    backgroundColor: theme.color.surfacePage,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.color.borderSubtle,
  },
  tags: { flexDirection: 'row', gap: theme.space[2], flexWrap: 'wrap', alignItems: 'center' },
  chip: {
    paddingHorizontal: theme.space[3],
    paddingVertical: theme.space[1],
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.color.borderSubtle,
    backgroundColor: theme.color.surfaceCard,
  },
})
