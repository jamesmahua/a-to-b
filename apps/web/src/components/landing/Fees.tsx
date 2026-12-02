/**
 * The transparency pitch, shown as a receipt. Figures follow today's demo pricing
 * (config/pricing: 12% markup, R15 service, R15 delivery) and are labelled as an example,
 * because the pricing model is still under review (spec §3).
 */
const ROWS = [
  ['Your items (store prices)', 'R120.00'],
  ['K&K markup (12%)', 'R14.40'],
  ['Service fee', 'R15.00'],
  ['Delivery fee', 'R15.00'],
]

export default function Fees() {
  return (
    <section className="section" style={{ paddingTop: 0 }}>
      <div className="wrap split">
        <div>
          <p className="eyebrow muted">Fees in plain sight</p>
          <h2 className="display-m">See every rand before you pay.</h2>
          <p className="lead muted" style={{ marginTop: 16 }}>
            Some delivery apps quietly raise item prices and bury the fees. We show you exactly
            what you pay for, on every order.
          </p>
        </div>
        <div className="receipt" aria-label="Example order receipt">
          <p className="eyebrow muted" style={{ marginBottom: 8 }}>
            Example order · <span className="code">KK-4821</span>
          </p>
          {ROWS.map(([label, value]) => (
            <div key={label} className="row">
              <span>{label}</span>
              <span>{value}</span>
            </div>
          ))}
          <div className="row total">
            <span>Total</span>
            <span>R164.40</span>
          </div>
        </div>
      </div>
    </section>
  )
}
