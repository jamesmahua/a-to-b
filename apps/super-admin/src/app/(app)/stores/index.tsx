import { useMemo, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { AppText, Card, ChipTabs, Notice, Screen, theme } from '@repo/ui'
import { AdminHeader } from '../../../components/AdminHeader'
import { StoreCard } from '../../../components/StoreCard'
import { useNow, useSuburbNames } from '../../../lib/hooks'
import { STORE_TABS, groupStores, type StoreTab } from '../../../lib/stores'
import { useStores } from '../../../lib/stores-context'

const EMPTY_TEXT: Record<StoreTab, string> = {
  waiting: 'No stores waiting. They appear here by themselves when someone registers at /store/register.',
  approved: 'No approved stores yet.',
  rejected: 'No rejected stores.',
}

/**
 * Stores section (spec §10.5 step 3, v0.13.0): Waiting (pending), Approved
 * (suspended included) and Rejected, all live from the app-wide listener.
 */
export default function StoresScreen() {
  const now = useNow()
  const suburbName = useSuburbNames()
  const { stores, error } = useStores()
  const [tab, setTab] = useState<StoreTab>('waiting')
  const groups = useMemo(() => groupStores(stores ?? []), [stores])
  const list = groups[tab]

  const summary = stores
    ? `${groups.waiting.length} waiting · ${groups.approved.length} approved · ${groups.rejected.length} rejected`
    : undefined

  return (
    <View style={{ flex: 1 }}>
      <AdminHeader title="Stores" summary={summary} />
      <Screen maxWidth={720}>
        <ChipTabs
          accessibilityLabel="Stores"
          options={STORE_TABS.map((t) => ({
            value: t.value,
            label: groups[t.value].length > 0 ? `${t.label} (${groups[t.value].length})` : t.label,
          }))}
          value={tab}
          onChange={setTab}
        />

        {error ? <Notice tone="danger">{error}</Notice> : null}
        {!stores && !error ? <ActivityIndicator color={theme.color.textStrong} /> : null}

        {stores && list.length === 0 ? (
          <Card>
            <AppText>{EMPTY_TEXT[tab]}</AppText>
          </Card>
        ) : null}

        {list.map((store) => (
          <StoreCard key={store.id} store={store} now={now} suburbName={suburbName} openHref={`/stores/${store.id}`} />
        ))}
      </Screen>
    </View>
  )
}
