const CATEGORIES = [
  { name: 'Food', color: 'var(--vertical-food)' },
  { name: 'Retail', color: 'var(--vertical-retail)' },
  { name: 'Essentials', color: 'var(--vertical-essentials)' },
  { name: 'Parcels', color: 'var(--vertical-parcels)', soon: true },
  { name: 'Services', color: 'var(--vertical-services)', soon: true },
]

export default function Hero() {
  return (
    <section className="ink hero on-ink">
      <div className="wrap">
        <p className="eyebrow">Now in demo · Gauteng</p>
        <h1 className="display-xl">
          Click it.<br />
          <span className="accent">Get it.</span>
        </h1>
        <p className="lead">
          Food, groceries and essentials from local stores you already know, delivered to your
          door. Every fee is shown before you pay. No queue. No fuss.
        </p>
        <div className="hero-actions">
          <a className="btn btn-primary btn-lg btn-pop" href="/shop">Try the demo</a>
          <a className="btn btn-outline-light btn-lg" href="#vendors">I run a store</a>
        </div>
        <div className="hero-tags" aria-label="Categories">
          {CATEGORIES.map((c) => (
            <span key={c.name} className={c.soon ? 'tag soon' : 'tag'}>
              <span className="dot" style={{ background: c.color }} aria-hidden="true" />
              {c.name}
              {c.soon ? ' (soon)' : ''}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
