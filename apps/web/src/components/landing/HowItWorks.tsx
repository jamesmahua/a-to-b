const STEPS = [
  {
    title: 'Klick',
    text: 'Pick your suburb, browse the stores that deliver to you and fill one cart, even from more than one store.',
  },
  {
    title: 'Pay, fees in plain sight',
    text: 'Before you pay you see the item prices, the service fee and the delivery fee. Nothing gets added later.',
  },
  {
    title: 'Kolleka',
    text: 'Follow your order as the store prepares it and the driver brings it to your door.',
  },
]

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="section">
      <div className="wrap">
        <p className="eyebrow muted">How it works</p>
        <h2 className="display-m">Three steps. That’s it.</h2>
        <div className="steps">
          {STEPS.map((s, i) => (
            <div key={s.title} className="card">
              <span className="step-num">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
