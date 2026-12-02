import Wordmark from './Wordmark'

export default function Footer() {
  return (
    <footer className="footer ink on-ink">
      <div className="wrap">
        <div>
          <Wordmark />
          <p className="muted" style={{ marginTop: 6 }}>Click it. Get it.</p>
        </div>
        <p className="muted">
          Demo version: orders and payments aren’t real. © {new Date().getFullYear()} Klick&amp;Kolleka
        </p>
      </div>
    </footer>
  )
}
