import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { rejectOrder, watchStoreOrders } from '@repo/firebase'
import type { Order, RejectReason } from '@repo/types'
import { AppText, Button, Card, ChipTabs, Notice, Screen, theme } from '@repo/ui'
import { BoardHeader } from '../../components/BoardHeader'
import { RegisterStoreCard } from '../../components/RegisterStoreCard'
import { StoreNotApproved } from '../../components/StoreNotApproved'
import { WaitingForApproval } from '../../components/WaitingForApproval'
import { BoardOrderCard } from '../../components/BoardOrderCard'
import { DeclineSheet } from '../../components/DeclineSheet'
import { BOARD_STATUSES, BOARD_TABS, boardActionError, groupByTab, tabLabel, type BoardTab } from '../../lib/board'
import { playChime } from '../../lib/chime'
import { useMyStore, useNow } from '../../lib/hooks'
import { showApprovedWelcome } from '../../lib/register'
import { useOrderAlert } from '../../lib/useOrderAlert'

const EMPTY_TEXT: Record<BoardTab, string> = {
  new: 'No new orders right now. Keep this page open: new orders appear here by themselves.',
  preparing: 'Nothing being prepared. Accept a new order to start.',
  ready: 'Nothing waiting for a driver.',
}

/**
 * The live orders board: the store admin's home screen (/store in the browser).
 * One real-time listener brings in every open order; the tabs just filter it.
 */
export default function OrdersBoard() {
  const myStore = useMyStore()
  const storeId = myStore.status === 'ready' ? myStore.store.id : null
  const now = useNow()

  const [orders, setOrders] = useState<Order[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<BoardTab>('new')
  const [declining, setDeclining] = useState<Order | null>(null)
  const [declineError, setDeclineError] = useState<string | null>(null)

  useEffect(() => {
    if (!storeId) return
    setOrders(null)
    setLoadError(null)
    // Returning the unsubscribe function stops the listener when the screen closes.
    return watchStoreOrders(storeId, BOARD_STATUSES, setOrders, () =>
      setLoadError('We couldn’t load your orders. Check your connection.'),
    )
  }, [storeId])

  const groups = useMemo(() => groupByTab(orders ?? []), [orders])

  // New-order alert: chime, vibration and "(2) New orders" in the tab title.
  const pendingIds = useMemo(() => (orders ? groups.new.map((o) => o.id) : null), [orders, groups])
  const alert = useOrderAlert(pendingIds, myStore.status === 'ready' ? myStore.store.name : null)

  const confirmDecline = async (reason: RejectReason) => {
    if (!declining) return
    try {
      await rejectOrder(declining, reason)
      setDeclining(null)
    } catch (e) {
      setDeclining(null)
      setDeclineError(boardActionError(e))
    }
  }

  // ── Before the store has loaded ──
  if (myStore.status !== 'ready') {
    return (
      <Screen centered maxWidth={480}>
        {myStore.status === 'loading' ? <ActivityIndicator color={theme.color.textStrong} /> : null}
        {myStore.status === 'no_store' ? <RegisterStoreCard showLogOut /> : null}
        {myStore.status === 'error' ? (
          <Notice tone="danger">We couldn’t load your store. Check your connection and refresh.</Notice>
        ) : null}
      </Screen>
    )
  }

  const { store } = myStore
  const list = groups[tab]

  // Registered but not yet approved: show what they sent and what's next, no order tabs.
  // Rejected (v0.13.0): K&K's reason and "Fix and send again".
  if (store.approval === 'pending' || store.approval === 'rejected') {
    return (
      <View style={{ flex: 1 }}>
        <BoardHeader store={store} />
        <Screen maxWidth={640}>
          {store.approval === 'pending' ? <WaitingForApproval store={store} /> : <StoreNotApproved store={store} />}
        </Screen>
      </View>
    )
  }

  return (
    <View style={{ flex: 1 }}>
      <BoardHeader store={store} />
      <Screen maxWidth={640}>
        {alert.needsTap ? (
          <Card>
            <AppText variant="label">Turn on order sounds</AppText>
            <AppText variant="small">
              Your browser plays sounds only after you tap the page once. Tap below so new orders ring.
            </AppText>
            <Button label="Turn on sounds" variant="secondary" onPress={() => playChime()} />
          </Card>
        ) : null}
        {store.approval !== 'approved' ? (
          <Notice tone="info">
            Your store isn’t active on Klick&Kolleka right now, so customers can’t see it. Contact K&K support to find out more.
          </Notice>
        ) : null}
        {showApprovedWelcome(store, now) ? (
          <Card>
            <AppText variant="title">You’re approved 🎉</AppText>
            <AppText>
              Welcome to Klick&Kolleka. Your store starts Closed. Once your products and prices are in (Products, above), tap Open and customers can order.
            </AppText>
          </Card>
        ) : store.approval === 'approved' && store.tradingStatus !== 'open' ? (
          <Notice tone="info">
            Your store is {store.tradingStatus}, so customers can’t place new orders. Orders already placed still show here. Tap Open above when you’re ready.
          </Notice>
        ) : null}

        <ChipTabs
          accessibilityLabel="Order stages"
          options={BOARD_TABS.map((t) => ({ value: t.value, label: tabLabel(t.label, groups[t.value].length) }))}
          value={tab}
          onChange={setTab}
        />

        {loadError ? <Notice tone="danger">{loadError}</Notice> : null}
        {declineError ? <Notice tone="danger">{declineError}</Notice> : null}
        {!orders && !loadError ? <ActivityIndicator color={theme.color.textStrong} /> : null}

        {orders && list.length === 0 ? (
          <Card>
            <AppText>{EMPTY_TEXT[tab]}</AppText>
          </Card>
        ) : null}

        {list.map((order) => (
          <BoardOrderCard
            key={order.id}
            order={order}
            now={now}
            store={store}
            onDecline={(o) => {
              setDeclineError(null)
              setDeclining(o)
            }}
          />
        ))}

        {orders && orders.length >= 50 ? (
          <AppText variant="small" center>
            Showing the 50 newest open orders.
          </AppText>
        ) : null}
      </Screen>

      <DeclineSheet orderCode={declining?.code ?? null} onClose={() => setDeclining(null)} onConfirm={confirmDecline} />
    </View>
  )
}
