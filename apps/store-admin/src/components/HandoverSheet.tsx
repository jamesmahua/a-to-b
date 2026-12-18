import { useEffect, useState } from 'react'
import { markOrderHandedOver } from '@repo/firebase'
import { collectionCodeMatches, type Order } from '@repo/types'
import { AppText, Button, Notice, Sheet, TextField } from '@repo/ui'
import { boardActionError, handoverHint } from '../lib/board'

/**
 * Collection orders (v0.15.0): the customer shows their 4-digit code at the
 * counter; the store types it, and Collected unlocks only when it matches. The
 * code isn't shown on the store's screen, so the check means something.
 */
export function HandoverSheet({ order, onClose }: { order: Order | null; onClose: () => void }) {
  const [code, setCode] = useState('')
  const [tries, setTries] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setCode('')
    setTries(0)
    setProblem(null)
  }, [order?.id])

  if (!order) return null

  const confirm = async () => {
    if (!collectionCodeMatches(order, code)) {
      setProblem(handoverHint(tries))
      setTries((t) => t + 1)
      return
    }
    setSaving(true)
    setProblem(null)
    try {
      await markOrderHandedOver(order)
      onClose()
    } catch (e) {
      setProblem(boardActionError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      visible
      onClose={onClose}
      title={`Hand over ${order.code}`}
      footer={
        <Button
          label="Code matches: customer has it"
          loading={saving}
          disabled={code.replace(/\D/g, '').length !== 4}
          onPress={confirm}
        />
      }
    >
      <AppText>
        Ask {order.customerFirstName} for their 4-digit collection code and type it here. It’s in their Klick&Kolleka app.
      </AppText>
      <TextField
        label="Customer’s code"
        value={code}
        onChangeText={(t) => {
          setCode(t.replace(/\D/g, '').slice(0, 4))
          setProblem(null)
        }}
        keyboardType="number-pad"
        maxLength={4}
        placeholder="0000"
        autoFocus
        error={problem}
      />
      {tries >= 2 ? <Notice tone="info">Never hand over an order without the right code.</Notice> : null}
    </Sheet>
  )
}
