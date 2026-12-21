import { Alegreya, Grenze_Gotisch } from 'next/font/google'
import crest from '../assets/crest.webp'
import './globals.css'

const body = Alegreya({ subsets: ['latin'], variable: '--font-body' })
const blackletter = Grenze_Gotisch({ subsets: ['latin'], weight: '500', variable: '--font-blackletter' })

export const metadata = {
  title: 'Owl post', // stand-in until the app has a name
  icons: crest.src,
}
export const viewport = { themeColor: '#0d0c10' }

export default function Layout({ children }) {
  return (
    <html lang="en" className={`${body.variable} ${blackletter.variable}`}>
      <body>{children}</body>
    </html>
  )
}
