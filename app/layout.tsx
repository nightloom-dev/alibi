import type { Metadata } from 'next'
import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next } from 'next/font/google'

const text = Atkinson_Hyperlegible_Next({ subsets: ['latin'], variable: '--font-text' })
const mono = Atkinson_Hyperlegible_Mono({ subsets: ['latin'], variable: '--font-mono' })

const title = 'Alibi: which van took the case?'
const description =
  'Two cameras, two clocks that disagree, two cases that look the same from behind. Alibi reads each photo on its own and lets arithmetic decide whether a van has to turn around.'

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: 'Alibi', type: 'website', locale: 'en_GB' },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // theme.js adds `data-theme` before React starts, which the server cannot know about.
    <html lang="en" className={`${text.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script src="/theme.js" />
      </head>
      <body>{children}</body>
    </html>
  )
}
