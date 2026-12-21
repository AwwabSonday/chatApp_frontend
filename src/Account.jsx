import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { api } from './api.js'

function AccountForm({ title, path, action, done, onSaved, children }) {
  const [result, setResult] = useState({})
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    const { ok, data } = await api(path, Object.fromEntries(new FormData(form)))
    setBusy(false)
    setResult(ok ? { done } : data)
    if (ok) onSaved(form)
  }
  return (
    <form className="account" onSubmit={submit}>
      <h2>{title}</h2>
      {children}
      <p role="alert">{result.error}</p>
      <p className="quiet" role="status">{result.done}</p>
      <button className="wax-button" disabled={busy}>{action}</button>
    </form>
  )
}

export default function Account({ user, blocked, onUnblock }) {
  const router = useRouter()
  return (
    <>
      <AccountForm title="Your name" path="/account" action="Save name" done="The register has your new name." onSaved={() => router.refresh()}>
        <input name="name" defaultValue={user.name} maxLength={40} autoComplete="name" aria-label="Name" />
      </AccountForm>
      <AccountForm title="Password" path="/account/password" action="Change password" done="Password changed. Your other devices have been logged out." onSaved={(form) => form.reset()}>
        <label htmlFor="current">Current password</label>
        <input id="current" name="current" type="password" autoComplete="current-password" />
        <label htmlFor="next">New password, at least 8 characters</label>
        <input id="next" name="next" type="password" autoComplete="new-password" />
      </AccountForm>
      <section className="account">
        <h2>Blocked</h2>
        {blocked.length === 0 && <p>Nobody. Block someone from the top of your conversation with them.</p>}
        <ul>
          {blocked.map((person) => (
            <li key={person.id}>
              {person.name}
              <button className="text-button" aria-label={`Unblock ${person.name}`} onClick={() => onUnblock(person)}>Unblock</button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
