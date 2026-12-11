import { StyleSheet, View, type ViewStyle } from 'react-native'
import { VERTICAL_LABELS, type BrandingItem, type Store } from '@repo/types'
import { AppText, theme } from '@repo/ui'
import { printableUrl, type MenuSection } from '../../lib/brand'
import { KKMark } from './KKMark'
import { QrCode } from './QrCode'

/**
 * Previews of the printed branding kit, drawn at a small size from the store's
 * live data. The store's name and colour lead; the Klick&Kolleka mark stays
 * small. Every item carries a QR code to the store's page in the customer app.
 *
 * Until stores can upload a logo and pick colours (needs image storage), the
 * store's colour is its category colour, and the "logo" is its initials.
 */
export interface MockupProps {
  store: Pick<Store, 'name' | 'vertical' | 'description'>
  url: string
  /** Width of the paper on screen. Everything scales from it. */
  width: number
}

const PAPER: ViewStyle = {
  backgroundColor: '#FFFFFF',
  borderWidth: 1,
  borderColor: theme.color.borderSubtle,
  overflow: 'hidden',
  // A soft shadow so it reads as paper on the page.
  shadowColor: '#000',
  shadowOpacity: 0.12,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 3 },
  elevation: 3,
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}

/** A4 window poster (portrait, 1 : 1.414). */
export function PosterMockup({ store, url, width }: MockupProps) {
  const u = width / 100 // one "unit" = 1% of the paper width
  const accent = theme.color.vertical[store.vertical]
  return (
    <View style={[PAPER, { width, height: width * 1.414 }]}>
      <View style={{ backgroundColor: accent, padding: 5 * u, gap: 2 * u, alignItems: 'center' }}>
        <View style={[styles.logo, { width: 22 * u, height: 22 * u, borderRadius: 4 * u }]}>
          <AppText style={{ fontSize: 9 * u, lineHeight: 9 * u * 1.25, fontWeight: theme.weight.bold, color: accent }}>{initials(store.name)}</AppText>
        </View>
        <AppText style={{ fontSize: 9 * u, lineHeight: 9 * u * 1.25, fontWeight: theme.weight.bold, color: '#FFFFFF', textAlign: 'center' }} numberOfLines={2}>
          {store.name}
        </AppText>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2.2 * u, padding: 5 * u }}>
        <AppText style={{ fontSize: 6.5 * u, lineHeight: 6.5 * u * 1.25, fontWeight: theme.weight.bold, color: theme.color.textStrong, textAlign: 'center' }}>
          Order from us online
        </AppText>
        <AppText style={{ fontSize: 3.6 * u, lineHeight: 3.6 * u * 1.25, color: theme.color.textBody, textAlign: 'center' }}>
          Delivered to your door. Every fee shown upfront.
        </AppText>
        <QrCode value={url} size={36 * u} label={`QR code to ${store.name} on Klick and Kolleka`} />
        <AppText style={{ fontSize: 4 * u, lineHeight: 4 * u * 1.25, fontWeight: theme.weight.semibold, color: theme.color.textStrong }}>Scan to order</AppText>
        <AppText style={{ fontSize: 2.6 * u, lineHeight: 2.6 * u * 1.25, color: theme.color.textMuted }} numberOfLines={1}>
          {printableUrl(url)}
        </AppText>
      </View>
      <View style={[styles.footer, { paddingVertical: 2.5 * u, paddingHorizontal: 5 * u }]}>
        <AppText style={{ fontSize: 3 * u, lineHeight: 3 * u * 1.25, color: theme.color.textMuted }}>Click it. Get it.</AppText>
        <KKMark size={3.4 * u} />
      </View>
    </View>
  )
}

/** A6 counter card (landscape, 1.414 : 1). */
export function CounterCardMockup({ store, url, width }: MockupProps) {
  const u = width / 100
  const accent = theme.color.vertical[store.vertical]
  return (
    <View style={[PAPER, { width, height: width / 1.414, flexDirection: 'row' }]}>
      <View style={{ width: 6 * u, backgroundColor: accent }} />
      <View style={{ flex: 1, padding: 5 * u, gap: 2 * u, justifyContent: 'center' }}>
        <AppText style={{ fontSize: 4 * u, lineHeight: 4 * u * 1.25, color: theme.color.textMuted }}>Skip the queue. Order from</AppText>
        <AppText style={{ fontSize: 5.6 * u, lineHeight: 5.6 * u * 1.2, fontWeight: theme.weight.bold, color: theme.color.textStrong }} numberOfLines={3}>
          {store.name}
        </AppText>
        <AppText style={{ fontSize: 3.8 * u, lineHeight: 3.8 * u * 1.25, color: theme.color.textBody }}>Scan, pay, and we bring it to you.</AppText>
        <View style={{ marginTop: 2 * u }}>
          <KKMark size={3.6 * u} />
        </View>
      </View>
      <View style={{ justifyContent: 'center', paddingRight: 4 * u }}>
        <QrCode value={url} size={30 * u} label={`QR code to ${store.name} on Klick and Kolleka`} />
      </View>
    </View>
  )
}

/** A4 menu (portrait). Product names only: prices live in the app (see menuSections). */
export function MenuMockup({ store, url, width, sections, moreSections }: MockupProps & { sections: MenuSection[]; moreSections: number }) {
  const u = width / 100
  const accent = theme.color.vertical[store.vertical]
  return (
    <View style={[PAPER, { width, height: width * 1.414 }]}>
      <View style={{ borderBottomWidth: 1.2 * u, borderBottomColor: accent, padding: 6 * u, paddingBottom: 3 * u }}>
        <AppText style={{ fontSize: 3.4 * u, lineHeight: 3.4 * u * 1.25, color: accent, fontWeight: theme.weight.bold, letterSpacing: 0.5 * u }}>
          {VERTICAL_LABELS[store.vertical].toUpperCase()}
        </AppText>
        <AppText style={{ fontSize: 8 * u, lineHeight: 8 * u * 1.25, fontWeight: theme.weight.bold, color: theme.color.textStrong }} numberOfLines={2}>
          {store.name}
        </AppText>
      </View>
      <View style={{ flex: 1, paddingHorizontal: 6 * u, paddingTop: 3 * u, gap: 3 * u }}>
        {sections.length === 0 ? (
          <AppText style={{ fontSize: 3.6 * u, lineHeight: 3.6 * u * 1.25, color: theme.color.textMuted }}>Your products will appear here.</AppText>
        ) : null}
        {sections.map((s) => (
          <View key={s.name} style={{ gap: 0.6 * u }}>
            <AppText style={{ fontSize: 4.2 * u, lineHeight: 4.2 * u * 1.25, fontWeight: theme.weight.bold, color: theme.color.textStrong }}>{s.name}</AppText>
            {s.items.map((item) => (
              <AppText key={item} style={{ fontSize: 3.4 * u, lineHeight: 3.4 * u * 1.25, color: theme.color.textBody }} numberOfLines={1}>
                {item}
              </AppText>
            ))}
            {s.more > 0 ? (
              <AppText style={{ fontSize: 3 * u, lineHeight: 3 * u * 1.25, color: theme.color.textMuted }}>and {s.more} more</AppText>
            ) : null}
          </View>
        ))}
        {moreSections > 0 ? (
          <AppText style={{ fontSize: 3 * u, lineHeight: 3 * u * 1.25, color: theme.color.textMuted }}>
            + {moreSections} more {moreSections === 1 ? 'section' : 'sections'} on the back
          </AppText>
        ) : null}
      </View>
      <View style={[styles.footer, { padding: 4 * u, gap: 3 * u }]}>
        <View style={{ flex: 1, gap: 1 * u }}>
          <AppText style={{ fontSize: 3.6 * u, lineHeight: 3.6 * u * 1.25, fontWeight: theme.weight.semibold, color: theme.color.textStrong }}>
            See today’s prices and order online
          </AppText>
          <KKMark size={3.2 * u} />
        </View>
        <QrCode value={url} size={18 * u} label={`QR code to ${store.name} on Klick and Kolleka`} />
      </View>
    </View>
  )
}

/** Round 60 mm bag sticker. */
export function StickerMockup({ store, url, width }: MockupProps) {
  const u = width / 100
  const accent = theme.color.vertical[store.vertical]
  return (
    <View
      style={[
        PAPER,
        {
          width,
          height: width,
          borderRadius: width / 2,
          backgroundColor: accent,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2.5 * u,
          padding: 11 * u,
        },
      ]}
    >
      <AppText style={{ fontSize: 9 * u, lineHeight: 9 * u * 1.25, fontWeight: theme.weight.bold, color: '#FFFFFF', textAlign: 'center' }} numberOfLines={2}>
        {store.name}
      </AppText>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 2 * u, padding: 1.5 * u }}>
        <QrCode value={url} size={30 * u} label={`QR code to ${store.name} on Klick and Kolleka`} />
      </View>
      <AppText style={{ fontSize: 4.2 * u, lineHeight: 4.2 * u * 1.25, color: '#FFFFFF' }}>Order again: scan me</AppText>
      <KKMark size={4 * u} tone="light" />
    </View>
  )
}

/** Picks the right mockup for an item. */
export function BrandMockup({
  item,
  ...props
}: MockupProps & { item: BrandingItem; sections: MenuSection[]; moreSections: number }) {
  switch (item) {
    case 'window_poster':
      return <PosterMockup {...props} />
    case 'counter_card':
      return <CounterCardMockup {...props} />
    case 'menu':
      return <MenuMockup {...props} />
    case 'bag_sticker':
      return <StickerMockup {...props} />
  }
}

const styles = StyleSheet.create({
  logo: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.color.surfacePage,
  },
})
