const POINTS = [
  ['Go online when you’re ready.', 'One tap on, one tap off.'],
  ['Clear jobs.', 'Where to collect, the code to show, where to drop off, with directions.'],
  ['Know your pay first.', 'Every job shows what you earn before you set off.'],
]

export default function ForDrivers() {
  return (
    <section id="drivers" className="section ink on-ink">
      <div className="wrap split">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand-primary)' }}>For drivers</p>
          <h2 className="display-l">Ride on your own time.</h2>
          <ul className="points">
            {POINTS.map(([title, text]) => (
              <li key={title}>
                <span className="tick" aria-hidden="true" />
                <span><strong>{title}</strong> {text}</span>
              </li>
            ))}
          </ul>
          <p className="muted" style={{ margin: '0 0 24px' }}>
            Motorbike, car or bicycle. Applying takes about 3 minutes; we check your documents with you in person.
          </p>
          <a className="btn btn-primary btn-lg btn-pop" href="/driver/apply">Apply to drive</a>
        </div>
        <div className="job" aria-label="Example driver job">
          <div className="top">
            <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-strong)' }}>KK-4810</strong>
            <span className="pill">Ready to collect</span>
          </div>
          <div className="pin">
            <span className="muted" style={{ fontSize: 13 }}>Show this code at the counter</span>
            <strong>4821</strong>
          </div>
          <p style={{ margin: '0 0 14px' }}>Pick up: Mama Thandi’s Spaza<br />Drop off: Thabo, Northmead</p>
          <div className="earn">
            <span>You earn</span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>R15</span>
          </div>
        </div>
      </div>
    </section>
  )
}
