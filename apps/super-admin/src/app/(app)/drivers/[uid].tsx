import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { Link, useLocalSearchParams } from 'expo-router'
import {
  approveDriver,
  rejectDriver,
  setDriverCheckItem,
  setDriverCheckMethod,
  startDriverCheck,
  useAuth,
  watchDriver,
  type Checker,
} from '@repo/firebase'
import {
  CHECK_METHODS,
  CHECK_METHOD_LABELS,
  DRIVER_REJECT_REASON_LABELS,
  approvalBlockers,
  saToday,
  type CheckMethod,
  type Driver,
  type DriverCheckItem,
  type DriverRejectReason,
} from '@repo/types'
import { AppText, Button, Card, ChipTabs, Notice, Screen, Sheet, theme } from '@repo/ui'
import { AdminHeader } from '../../../components/AdminHeader'
import { ChecklistItem } from '../../../components/ChecklistItem'
import { DriverCard } from '../../../components/DriverCard'
import { RejectSheet } from '../../../components/RejectSheet'
import { checklistRows, formatWhen, reviewError } from '../../../lib/drivers'
import { useNow, useSuburbNames } from '../../../lib/hooks'

const STATUS_TEXT: Record<Driver['approval'], string> = {
  applied: 'Waiting for a check',
  in_review: 'Being checked',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
}

/**
 * One driver application (spec §10.5 step 2): the details as they applied,
 * then the manual document check and the decision. Live: if another admin acts
 * or the driver edits their application, the screen follows.
 */
export default function DriverDetailScreen() {
  const { uid } = useLocalSearchParams<{ uid: string }>()
  const { user, profile } = useAuth()
  const now = useNow()
  const today = saToday(now)
  const suburbName = useSuburbNames()

  const [driver, setDriver] = useState<Driver | null | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null) // which action is saving
  const [error, setError] = useState<string | null>(null)
  const [method, setMethod] = useState<CheckMethod>('video_call')
  const [approving, setApproving] = useState(false)
  const [rejecting, setRejecting] = useState(false)

  useEffect(() => {
    if (!uid) return
    return watchDriver(uid, setDriver, () => setLoadError('We couldn’t load this driver. Check your connection.'))
  }, [uid])

  const me: Checker | null = user ? { uid: user.uid, name: profile?.firstName || 'Admin' } : null
  const rows = useMemo(() => (driver ? checklistRows(driver) : []), [driver])
  const blockers = driver ? approvalBlockers(driver, today) : []

  /** Runs one review action with a busy flag and a plain-language error. */
  const run = async (key: string, action: () => Promise<void>): Promise<boolean> => {
    setBusy(key)
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      setError(reviewError(e))
      return false
    } finally {
      setBusy(null)
    }
  }

  if (driver === undefined || !uid) {
    return (
      <View style={{ flex: 1 }}>
        <AdminHeader title="Driver" />
        <Screen maxWidth={720}>
          {loadError ? <Notice tone="danger">{loadError}</Notice> : <ActivityIndicator color={theme.color.textStrong} />}
        </Screen>
      </View>
    )
  }

  if (driver === null) {
    return (
      <View style={{ flex: 1 }}>
        <AdminHeader title="Driver" />
        <Screen maxWidth={720}>
          <BackLink />
          <Card>
            <AppText>This driver doesn’t exist (any more).</AppText>
          </Card>
        </Screen>
      </View>
    )
  }

  const checks = driver.checks
  const decided = driver.approval !== 'applied' && driver.approval !== 'in_review'

  return (
    <View style={{ flex: 1 }}>
      <AdminHeader title={driver.displayName} summary={STATUS_TEXT[driver.approval]} />
      <Screen maxWidth={720}>
        <BackLink />
        {error ? <Notice tone="danger">{error}</Notice> : null}

        <DriverCard driver={driver} today={today} now={now} suburbName={suburbName} />

        {/* ── Waiting: book the check, then start it ── */}
        {driver.approval === 'applied' ? (
          <Card>
            <AppText variant="heading">Check their documents</AppText>
            <AppText>
              Arrange a quick check in person or on a video call (use Call or WhatsApp above). Ask them to show their
              ID or passport, their right-to-work document
              {driver.vehicle.type === 'bicycle' ? '' : ', their driver’s licence and the vehicle’s licence disc'}. Record
              only what you see: never write down document numbers.
            </AppText>
            <AppText variant="label">How will you check?</AppText>
            <ChipTabs
              accessibilityLabel="How the documents are checked"
              options={CHECK_METHODS.map((m) => ({ value: m, label: CHECK_METHOD_LABELS[m] }))}
              value={method}
              onChange={setMethod}
            />
            <View style={styles.actions}>
              <Button
                label="Start check"
                loading={busy === 'start'}
                disabled={!me}
                onPress={() => me && run('start', () => startDriverCheck(driver.uid, me, method))}
              />
              <Button label="Reject" variant="ghost" onPress={() => setRejecting(true)} />
            </View>
          </Card>
        ) : null}

        {/* ── Checking (or decided): the checklist ── */}
        {checks && (driver.approval === 'in_review' || decided) ? (
          <Card>
            <AppText variant="heading">Document check</AppText>
            <AppText variant="small">
              {checks.startedByName
                ? `Started by ${checks.startedByName}, ${formatWhen(checks.startedAt)}`
                : 'Decided without a document check.'}
            </AppText>

            {driver.approval === 'in_review' ? (
              <ChipTabs
                accessibilityLabel="How the documents are checked"
                options={CHECK_METHODS.map((m) => ({ value: m, label: CHECK_METHOD_LABELS[m] }))}
                value={checks.method ?? 'video_call'}
                onChange={(m) => run('method', () => setDriverCheckMethod(driver.uid, m))}
              />
            ) : checks.method ? (
              <AppText>Checked by {CHECK_METHOD_LABELS[checks.method].toLowerCase()}.</AppText>
            ) : null}

            {checks.startedByName ? (
              <View style={{ gap: theme.space[3] }}>
                {rows.map((row) => (
                  <ChecklistItem
                    key={row.item}
                    row={row}
                    today={today}
                    editable={driver.approval === 'in_review'}
                    busy={busy === row.item}
                    onTick={(expiry) =>
                      me && run(row.item, () => setDriverCheckItem(driver.uid, row.item as DriverCheckItem, true, me, expiry))
                    }
                    onUntick={() => me && run(row.item, () => setDriverCheckItem(driver.uid, row.item, false, me))}
                  />
                ))}
              </View>
            ) : null}

            {driver.approval === 'in_review' ? (
              <>
                {blockers.length > 0 ? (
                  <View style={styles.blockers}>
                    <AppText variant="label">Before you can approve:</AppText>
                    {blockers.map((b) => (
                      <AppText key={b} variant="small">
                        • {b}
                      </AppText>
                    ))}
                  </View>
                ) : (
                  <Notice tone="success">All checks done. You can approve {driver.firstName}.</Notice>
                )}
                <View style={styles.actions}>
                  <Button label="Approve" disabled={blockers.length > 0} onPress={() => setApproving(true)} />
                  <Button label="Reject" variant="ghost" onPress={() => setRejecting(true)} />
                </View>
              </>
            ) : null}
          </Card>
        ) : null}

        {/* ── Decided ── */}
        {decided ? (
          <Card>
            <AppText variant="heading">{STATUS_TEXT[driver.approval]}</AppText>
            {checks?.decidedByName ? (
              <AppText variant="small">
                By {checks.decidedByName}, {formatWhen(checks.decidedAt)}
              </AppText>
            ) : null}
            {driver.approval === 'rejected' && checks?.rejectReason ? (
              <AppText>
                {DRIVER_REJECT_REASON_LABELS[checks.rejectReason]}. The driver sees: “{driver.approvalNote}”
              </AppText>
            ) : null}
            {driver.approval === 'approved' ? (
              <AppText>They can go online in the driver app and appear on the dispatch board.</AppText>
            ) : null}
          </Card>
        ) : null}
      </Screen>

      <Sheet
        visible={approving && driver.approval === 'in_review'}
        onClose={() => setApproving(false)}
        title={`Approve ${driver.firstName}?`}
        footer={
          <Button
            label={`Yes, approve ${driver.firstName}`}
            loading={busy === 'approve'}
            disabled={!me}
            onPress={async () => {
              if (me && (await run('approve', () => approveDriver(driver.uid, me)))) setApproving(false)
            }}
          />
        }
      >
        <AppText>
          {driver.firstName} can go online and get jobs straight away. This records a passed manual check by{' '}
          {me?.name ?? 'you'}.
        </AppText>
        <AppText variant="small">
          Demo approvals only for now: real drivers wait for the lawyer’s review of the driver requirements (spec §12.2).
        </AppText>
      </Sheet>

      <RejectSheet
        visible={rejecting && !decided}
        name={driver.firstName}
        busy={busy === 'reject'}
        error={rejecting ? error : null}
        onConfirm={async (reason: DriverRejectReason) => {
          if (me && (await run('reject', () => rejectDriver(driver.uid, me, reason)))) setRejecting(false)
        }}
        onClose={() => setRejecting(false)}
      />
    </View>
  )
}

function BackLink() {
  return (
    <Link href="/drivers" asChild>
      <Pressable accessibilityRole="link" style={styles.back}>
        <AppText variant="label">← Drivers</AppText>
      </Pressable>
    </Link>
  )
}

const styles = StyleSheet.create({
  actions: { gap: theme.space[2] },
  blockers: { gap: theme.space[1], padding: theme.space[3], borderRadius: theme.radius.md, backgroundColor: theme.color.surfaceSunken },
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' },
})
