import { useEffect, useState } from 'react'
import { setProductPrice, type ProductEditor } from '@repo/firebase'
import {
  formatRand,
  getCustomerUnitPrice,
  isBigPriceChange,
  parsePriceInput,
  priceInputValue,
  type PricingConfig,
  type Product,
} from '@repo/types'
import { AppText, Button, Notice, Sheet, TextField } from '@repo/ui'
import { productSaveError } from './errors'

export interface PriceSheetProps {
  /** The product being edited. `null` keeps the sheet closed. */
  product: Product | null
  /** Today's fees, to show what customers will pay. Optional: the sheet works without it. */
  pricing: PricingConfig | null
  editor: ProductEditor
  onClose: () => void
}

/**
 * Change one product's price: the store's own price, without the K&K markup.
 * Shared by store admin and super admin (moved to app-shell in v0.14.0).
 * Shows what the customer will pay, because transparency starts with the store.
 */
export function PriceSheet({ product, pricing, editor, onClose }: PriceSheetProps) {
  const [text, setText] = useState('')
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  /** The price (in cents) the store has confirmed despite a big jump, so a second tap saves. */
  const [confirmedCents, setConfirmedCents] = useState<number | null>(null)

  // Fill the box with the current price each time the sheet opens.
  useEffect(() => {
    if (!product) return
    setText(priceInputValue(product.basePriceCents))
    setTouched(false)
    setSaveError(null)
    setConfirmedCents(null)
  }, [product?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const parsed = parsePriceInput(text)
  const unchanged = parsed.ok && product !== null && parsed.cents === product.basePriceCents
  const bigJump = parsed.ok && product !== null && isBigPriceChange(product.basePriceCents, parsed.cents)
  const needsConfirm = bigJump && parsed.ok && confirmedCents !== parsed.cents

  const save = async () => {
    setTouched(true)
    if (!product || !parsed.ok) return
    if (unchanged) return onClose()
    if (needsConfirm) {
      // First tap shows the warning; the button then reads "Yes, save R…".
      setConfirmedCents(parsed.cents)
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      await setProductPrice(product.storeId, product.id, parsed.cents, editor)
      onClose()
    } catch (e) {
      setSaveError(productSaveError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      visible={product !== null}
      onClose={onClose}
      title={product ? `Price: ${product.name}` : ''}
      footer={
        <Button
          label={
            unchanged
              ? 'Done'
              : bigJump && parsed.ok && confirmedCents === parsed.cents
                ? `Yes, save ${formatRand(parsed.cents)}`
                : 'Save price'
          }
          loading={saving}
          onPress={save}
        />
      }
    >
      <TextField
        label="Your price (R)"
        value={text}
        onChangeText={(t) => {
          setText(t)
          setTouched(true)
        }}
        keyboardType="decimal-pad"
        inputMode="decimal"
        autoFocus
        selectTextOnFocus
        onSubmitEditing={save}
        returnKeyType="done"
        error={touched && !parsed.ok ? parsed.error : null}
        hint={
          parsed.ok && pricing
            ? `Customers pay ${formatRand(getCustomerUnitPrice(parsed.cents, pricing))}, including the Klick&Kolleka markup.`
            : undefined
        }
      />
      {bigJump && parsed.ok && product && confirmedCents === parsed.cents ? (
        <Notice tone="info">
          That’s a big change from {formatRand(product.basePriceCents)}. Is {formatRand(parsed.cents)} right? Check for a
          missing or extra digit.
        </Notice>
      ) : null}
      <AppText variant="small">Orders already placed keep their old price.</AppText>
      {saveError ? <Notice tone="danger">{saveError}</Notice> : null}
    </Sheet>
  )
}
