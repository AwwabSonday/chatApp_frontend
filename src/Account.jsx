import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { shrink } from './picture.js'
import Portrait from './Portrait.jsx'
import { chosenRingtone, play, RINGTONES } from './ringtones.js'
import { THEMES } from './themes.js'

function AccountForm({ title, path, action, done, ask, onSaved, children }) {
  const [result, setResult] = useState({})
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    if (ask && !confirm(ask)) return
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

const PLACES = ['At Hogwarts', 'In Diagon Alley', 'In Hogsmeade', 'On the Hogwarts Express', 'In the Great Hall', 'In the library', 'On the Quidditch pitch', 'In the Forbidden Forest', 'At the Ministry', 'At the Burrow']

export function Profile({ user, onLeave }) {
  const router = useRouter()
  const [error, setError] = useState()
  const [busy, setBusy] = useState(false)

  async function savePicture(file) {
    setBusy(true)
    let result
    try {
      result = await (file ? api('/account/picture', { data: await shrink(file, 256, true) }) : api('/account/picture', undefined, 'DELETE'))
    } catch {
      result = { data: { error: 'That file is not a picture this browser can open. Try a JPEG or PNG.' } }
    }
    setBusy(false)
    setError(result.ok ? undefined : result.data.error)
    if (result.ok) router.refresh()
  }
  async function logout() {
    onLeave()
    const { ok, data } = await api('/logout', {})
    if (ok) router.replace('/login')
    else setError(data.error)
  }

  return (
    <>
      <div className="profile">
        <Portrait person={user} />
        <div>
          <h2>{user.name}</h2>
          <p>{user.email}</p>
        </div>
        <div className="picture-tools">
          <label className="text-button">
            {user.avatar ? 'Change picture' : 'Add a picture'}
            <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(event) => {
              const [file] = event.target.files
              if (file) savePicture(file)
              event.target.value = '' // so the same file can be picked again
            }} />
          </label>
          {user.avatar && <button className="text-button" disabled={busy} onClick={() => savePicture(null)}>Remove picture</button>}
        </div>
        <p role="alert">{error}</p>
      </div>
      <AccountForm title="Your name" path="/account" action="Save name" done="The register has your new name." onSaved={() => router.refresh()}>
        <input name="name" defaultValue={user.name} maxLength={40} autoComplete="name" aria-label="Name" />
      </AccountForm>
      <AccountForm title="Your whereabouts" path="/account/status" action="Save whereabouts" done="The Marauder’s Map is up to date." onSaved={() => router.refresh()}>
        <label htmlFor="status">Where are you, or what are you up to?</label>
        <input id="status" name="status" list="places" defaultValue={user.status ?? ''} maxLength={60} autoComplete="off" placeholder="In Diagon Alley" />
        <p className="quiet">Shown to people you exchange owls with or share a room with. Leave it empty to stay off the map.</p>
        <datalist id="places">{PLACES.map((place) => <option key={place} value={place} />)}</datalist>
      </AccountForm>
      <div className="account">
        <button className="wax-button" onClick={logout}>Leave the castle (log out)</button>
      </div>
    </>
  )
}

function Ringtone() {
  const [chosen, setChosen] = useState(chosenRingtone)
  const stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])
  function choose(id) {
    setChosen(id)
    localStorage.ringtone = id
    stop.current()
    stop.current = play(id, 1)
  }
  return (
    <fieldset className="account choices">
      <legend>Ringtone on this device</legend>
      {Object.entries(RINGTONES).map(([id, label]) => (
        <label key={id}>
          <input type="radio" name="ringtone" checked={chosen === id} onChange={() => choose(id)} />
          {label}
        </label>
      ))}
    </fieldset>
  )
}

function Theme() {
  const [chosen, setChosen] = useState(() => document.documentElement.dataset.theme)
  function choose(id) {
    setChosen(id)
    document.documentElement.dataset.theme = id
    // A cookie, so the server already draws the next page in the right colors.
    document.cookie = `theme=${id}; path=/; max-age=31536000; samesite=lax`
  }
  return (
    <fieldset className="account choices">
      <legend>Theme on this device</legend>
      {Object.entries(THEMES).map(([id, label]) => (
        <label key={id}>
          <input type="radio" name="theme" checked={chosen === id} onChange={() => choose(id)} />
          {label}
          <span className="swatch" data-theme={id} aria-hidden="true" />
        </label>
      ))}
    </fieldset>
  )
}

function Receipts({ user }) {
  const router = useRouter()
  const [on, setOn] = useState(Boolean(user.receipts))
  const [error, setError] = useState()
  const [busy, setBusy] = useState(false)
  async function change(event) {
    const next = event.target.checked
    setOn(next)
    setBusy(true)
    const { ok, data } = await api('/account/receipts', { on: next })
    setBusy(false)
    setError(ok ? undefined : data.error)
    if (ok) router.refresh()
    else setOn(!next)
  }
  return (
    <fieldset className="account choices">
      <legend>Read receipts</legend>
      <label>
        <input type="checkbox" checked={on} disabled={busy} onChange={change} aria-describedby="receipts-note" />
        Show when owls have been read
      </label>
      <p id="receipts-note" className="quiet">When this is off, others cannot see that you read their owls, and you cannot see whether they read yours.</p>
      <p role="alert">{error}</p>
    </fieldset>
  )
}

export default function Account({ user, blocked, onUnblock }) {
  const router = useRouter()
  return (
    <>
      <Theme />
      <Receipts user={user} />
      <Ringtone />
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
      <AccountForm
        title="Delete account"
        path="/account/delete"
        action="Delete my account"
        ask="Delete your account for good? This cannot be undone."
        onSaved={() => router.replace('/login')}
      >
        <p>This erases your profile, your calls, your conversations for both sides, and everything you wrote in common rooms. It cannot be undone.</p>
        <label htmlFor="farewell">Your password</label>
        <input id="farewell" name="password" type="password" autoComplete="current-password" />
      </AccountForm>
    </>
  )
}
