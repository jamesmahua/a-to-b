/** Klick&Kolleka wordmark: type only until a logo mark exists (brand guide §2). */
export default function Wordmark({ href = '/' }: { href?: string }) {
  return (
    <a href={href} className="wordmark" aria-label="Klick&Kolleka home">
      Klick<span className="amp">&amp;</span>Kolleka
    </a>
  )
}
