import type { Metadata } from 'next'
import { themeToCssVars } from '@repo/tokens'
import './landing.css'

export const metadata: Metadata = {
  title: 'Klick&Kolleka: Click it. Get it.',
  description:
    'Food, groceries and essentials from local stores, delivered. Every fee shown before you pay.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-ZA">
      <head>
        {/* Colours come from packages/tokens, the same theme the four apps use. */}
        <style dangerouslySetInnerHTML={{ __html: themeToCssVars() }} />
        {/* Brand fonts (stand-ins until final fonts are chosen; brand guide §4). */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Figtree:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
