import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Chênh: Gold Gap',
  description: 'How far a Vietnamese gold board sits above world gold, signed on Solana devnet.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
