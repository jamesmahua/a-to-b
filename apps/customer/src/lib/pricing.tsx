/**
 * Today's fees, live from `config/pricing` and shared with every screen. Live
 * since v0.13.0: when super admin changes the fees, totals update by themselves,
 * and checkout refuses an order priced with older fees (PricingChangedError).
 *
 * Products only store the store's own price. Every price a customer sees goes
 * through `unitPrice()`, which adds the markup from this config. If the revenue
 * model changes (spec §12.1), the screens don't change: only the config does.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { watchPricingConfig } from '@repo/firebase'
import { customerUnitPriceFor, type Cents, type Fulfilment, type PricingConfig } from '@repo/types'

interface PricingContextValue {
  config: PricingConfig | null
  error: string | null
  /** What the customer pays per unit, for delivery (default) or collection. Only call once `config` is loaded. */
  unitPrice: (basePriceCents: Cents, fulfilment?: Fulfilment) => Cents
}

const PricingContext = createContext<PricingContextValue | null>(null)

export function PricingProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<PricingConfig | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(
    () =>
      watchPricingConfig(
        (c) => {
          setConfig(c)
          setError(c ? null : 'Prices aren’t set up yet. Please try again later.')
        },
        () => setError('We couldn’t load prices. Check your connection and try again.'),
      ),
    [],
  )

  const value = useMemo<PricingContextValue>(
    () => ({
      config,
      error,
      unitPrice: (base, fulfilment = 'delivery') => (config ? customerUnitPriceFor(base, config, fulfilment) : base),
    }),
    [config, error],
  )

  return <PricingContext.Provider value={value}>{children}</PricingContext.Provider>
}

export function usePricing(): PricingContextValue {
  const ctx = useContext(PricingContext)
  if (!ctx) throw new Error('usePricing must be used inside <PricingProvider>')
  return ctx
}
