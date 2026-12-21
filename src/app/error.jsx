'use client'

export default function ErrorPage() {
  return (
    <main className="scene">
      <div className="letter">
        <h1>No owl could reach the castle</h1>
        <p>The server isn’t answering. Give it a moment, then try again.</p>
        <button className="wax-button" onClick={() => location.reload()}>Try again</button>
      </div>
    </main>
  )
}
