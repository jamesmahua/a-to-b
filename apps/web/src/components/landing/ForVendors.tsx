const POINTS = [
  ['Fees you can read.', 'What K&K charges is shown on every order. No surprises at month end.'],
  ['Orders straight to your phone.', 'A live board: accept, prepare, mark ready. Built for a busy counter.'],
  ['No delivery staff needed.', 'A K&K driver collects from your counter with a short code.'],
  ['Made for local stores.', 'Spaza shops, restaurants, cafés, small retailers and home kitchens.'],
]

export default function ForVendors() {
  return (
    <section id="vendors" className="section lime">
      <div className="wrap split">
        <div>
          <p className="eyebrow">For stores</p>
          <h2 className="display-l">Keep more of every sale.</h2>
          <ul className="points">
            {POINTS.map(([title, text]) => (
              <li key={title}>
                <span className="tick" aria-hidden="true" />
                <span><strong>{title}</strong> {text}</span>
              </li>
            ))}
          </ul>
          <a className="btn btn-ink btn-lg" href="/store">See the store app</a>
        </div>
        <div className="card" style={{ maxWidth: 420, justifySelf: 'center', width: '100%' }}>
          <p className="eyebrow muted" style={{ marginBottom: 8 }}>New order</p>
          <h3>
            <span className="code" style={{ fontFamily: 'var(--font-mono)' }}>KK-4810</span> · Thabo
          </h3>
          <p style={{ margin: '8px 0 16px' }}>2 × White bread · 1 × Milk 2L · 3 × Chips 125g</p>
          <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-strong)' }}>R89 at your prices</p>
        </div>
      </div>
    </section>
  )
}
