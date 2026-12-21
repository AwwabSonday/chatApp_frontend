import { Alegreya, Grenze_Gotisch } from 'next/font/google'
import { cookies } from 'next/headers'
import crest from '../assets/crest.webp'
import { THEMES } from '../themes.js'
import './globals.css'

const body = Alegreya({ subsets: ['latin'], variable: '--font-body' })
const blackletter = Grenze_Gotisch({ subsets: ['latin'], weight: '500', variable: '--font-blackletter' })

export const metadata = {
  title: 'Owl post', // stand-in until the app has a name
  icons: crest.src,
}
export const viewport = { themeColor: '#0d0c10' }

export default async function Layout({ children }) {
  const theme = (await cookies()).get('theme')?.value
  return (
    <html lang="en" data-theme={theme in THEMES ? theme : 'castle'} className={`${body.variable} ${blackletter.variable}`}>
      <body>{children}</body>
    </html>
  )
}
