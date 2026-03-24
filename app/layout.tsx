import './globals.css'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Paastumise ja kaalu jälgija',
  description: 'Tume ja lihtne veebirakendus paastumise ja kaalu jälgimiseks.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="et">
      <body>{children}</body>
    </html>
  )
}
