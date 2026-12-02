import Wordmark from './Wordmark'

export default function Header() {
  return (
    <header className="header">
      <div className="wrap">
        <Wordmark />
        <nav className="nav" aria-label="Main">
          <a className="link" href="#how-it-works">How it works</a>
          <a className="link" href="#vendors">For stores</a>
          <a className="link" href="#drivers">For drivers</a>
          <a className="btn btn-primary" href="/shop">Try the demo</a>
        </nav>
      </div>
    </header>
  )
}
