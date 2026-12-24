import Link from 'next/link'

export const metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <main className="scene">
      <div className="letter">
        <h1>This corridor leads nowhere</h1>
        <p>The page you asked for has moved, or never existed. Not even the Marauder’s Map can find it.</p>
        <Link className="wax-button" href="/">Back to the castle</Link>
      </div>
    </main>
  )
}
