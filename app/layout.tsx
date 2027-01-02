import type { Metadata } from 'next'
import { Barlow, Barlow_Condensed } from 'next/font/google'

const text = Barlow({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-text' })
const sign = Barlow_Condensed({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-sign' })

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
    <html lang="en" className={`${text.variable} ${sign.variable}`}>
      <body>{children}</body>
    </html>
  )
}
