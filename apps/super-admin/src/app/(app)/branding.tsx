import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { updateBrandingRequest, useAuth, type Checker } from '@repo/firebase'
import {
  BRANDING_ACTION_LABELS,
  BRANDING_ADMIN_NOTE_MAX,
  BRANDING_ADMIN_STATUS_LABELS,
  BRANDING_ITEM_LABELS,
  BRANDING_NEXT,
  BRANDING_REQUEST_STATUS_LABELS,
  isBrandingOpen,
  type BrandingRequest,
  type BrandingRequestStatus,
} from '@repo/types'
import { AppText, Button, Card, ChipTabs, Notice, Screen, Sheet, Tag, TextField, theme } from '@repo/ui'
import { AdminHeader } from '../../components/AdminHeader'
import { BRANDING_TABS, groupBranding, type BrandingTab } from '../../lib/branding'
import { useBranding } from '../../lib/branding-context'
import { formatWhen, sentAgo } from '../../lib/drivers'
import { useNow } from '../../lib/hooks'

const STATUS_COLOURS: Record<BrandingRequestStatus, string> = {
  requested: theme.color.info,
  quoted: theme.color.warning,
  in_print: theme.color.warning,
  delivered: theme.color.success,
  cancelled: theme.color.textMuted,
}

const EMPTY_TEXT: Record<BrandingTab, string> = {
  open: 'No open requests. Stores send them from “Your brand” in the store app.',
  done: 'Nothing delivered or cancelled yet.',
}

/**
 * Branding section (spec §10.5 step 6, v0.13.0): every store's requests for
 * posters, menus and stickers. Pricing, design and printing happen outside the
 * app; here admin moves each request on and can leave the store a short note.
 */
export default function BrandingScreen() {
  const now = useNow()
  const { user, profile } = useAuth()
  const me: Checker | null = user ? { uid: user.uid, name: profile?.firstName || 'Admin' } : null
  const { requests, error } = useBranding()
  const [tab, setTab] = useState<BrandingTab>('open')
  const [editingId, setEditingId] = useState<string | null>(null)
  const groups = useMemo(() => groupBranding(requests ?? []), [requests])
  const list = groups[tab]
  const editing = editingId ? ((requests ?? []).find((r) => r.id === editingId) ?? null) : null

  return (
    <View style={{ flex: 1 }}>
      <AdminHeader
        title="Branding"
        summary={requests ? `${groups.open.length} open · ${groups.done.length} done` : undefined}
      />
      <Screen maxWidth={720}>
        <ChipTabs
          accessibilityLabel="Branding requests"
          options={BRANDING_TABS.map((t) => ({
            value: t.value,
            label: groups[t.value].length > 0 ? `${t.label} (${groups[t.value].length})` : t.label,
          }))}
          value={tab}
          onChange={setTab}
        />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {!requests && !error ? <ActivityIndicator color={theme.color.textStrong} /> : null}
        {requests && list.length === 0 ? (
          <Card>
            <AppText>{EMPTY_TEXT[tab]}</AppText>
          </Card>
        ) : null}

        {list.map((r) => (
          <Card key={r.id}>
            <View style={styles.topRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="label" style={{ fontSize: theme.text.base }}>
                  {r.quantity} × {BRANDING_ITEM_LABELS[r.item]}
                </AppText>
                <AppText variant="small">
                  {r.storeName} · {sentAgo(r.createdAt, now)}
                </AppText>
              </View>
              <Tag label={BRANDING_ADMIN_STATUS_LABELS[r.status]} color={STATUS_COLOURS[r.status]} />
            </View>
            {r.note ? <AppText>Store’s note: “{r.note}”</AppText> : null}
            {r.adminNote ? <AppText variant="small">Your note to the store: “{r.adminNote}”</AppText> : null}
            {r.updatedByName ? (
              <AppText variant="small">
                Last updated by {r.updatedByName}, {formatWhen(r.updatedAt)}
              </AppText>
            ) : null}
            <Button
              label={isBrandingOpen(r.status) ? 'Update' : 'Reopen or edit note'}
              variant={isBrandingOpen(r.status) ? 'primary' : 'secondary'}
              disabled={!me}
              onPress={() => setEditingId(r.id)}
            />
          </Card>
        ))}
      </Screen>

      <UpdateSheet request={editing} me={me} onClose={() => setEditingId(null)} />
    </View>
  )
}

function UpdateSheet({ request, me, onClose }: { request: BrandingRequest | null; me: Checker | null; onClose: () => void }) {
  const [status, setStatus] = useState<BrandingRequestStatus>('requested')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const id = request?.id ?? null
  useEffect(() => {
    if (!request) return
    setStatus(request.status)
    setNote(request.adminNote ?? '')
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (!request) return null
  const options = [request.status, ...BRANDING_NEXT[request.status]]
  const tooLong = note.trim().length > BRANDING_ADMIN_NOTE_MAX
  const unchanged = status === request.status && (note.trim() || null) === (request.adminNote ?? null)

  const save = async () => {
    if (!me) return
    setBusy(true)
    setError(null)
    try {
      await updateBrandingRequest(request.id, { status, adminNote: note }, me)
      onClose()
    } catch {
      setError('That didn’t save. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      visible
      onClose={onClose}
      title={`${request.quantity} × ${BRANDING_ITEM_LABELS[request.item]} for ${request.storeName}`}
      footer={<Button label="Save" disabled={tooLong || unchanged} loading={busy} onPress={save} />}
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <AppText variant="label">Status</AppText>
      <ChipTabs
        accessibilityLabel="Status"
        options={options.map((s) => ({
          value: s,
          label: s === request.status ? `${BRANDING_ADMIN_STATUS_LABELS[s]} (now)` : BRANDING_ACTION_LABELS[s],
        }))}
        value={status}
        onChange={setStatus}
      />
      <TextField
        label="Note to the store (optional)"
        value={note}
        onChangeText={setNote}
        multiline
        placeholder="e.g. Quote sent by email. Ready on Friday."
        hint={`${note.trim().length}/${BRANDING_ADMIN_NOTE_MAX}`}
        error={tooLong ? `Keep it under ${BRANDING_ADMIN_NOTE_MAX} characters.` : null}
      />
      <View style={styles.preview}>
        <AppText variant="small">The store will see:</AppText>
        <AppText>{BRANDING_REQUEST_STATUS_LABELS[status]}</AppText>
        {note.trim() ? <AppText variant="small">Klick&Kolleka: {note.trim()}</AppText> : null}
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space[2] },
  preview: { gap: theme.space[1], padding: theme.space[3], borderRadius: theme.radius.md, backgroundColor: theme.color.surfaceSunken },
})
