import { useEffect, useState } from 'react'
import { api } from './api.js'
import Portrait from './Portrait.jsx'

// onPick may return an error message to show.
export default function PeopleSearch({ label, onPick }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState()
  const [error, setError] = useState()

  useEffect(() => {
    if (!query.trim()) return setFound(undefined)
    let stale = false
    const timer = setTimeout(async () => {
      const { ok, data } = await api('/people/search', { q: query })
      if (stale) return
      setFound(ok ? data : undefined)
      setError(ok ? undefined : data.error)
    }, 200)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query])

  return (
    <div className="new-owl">
      <label htmlFor="people">{label}</label>
      <div>
        <input id="people" type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or email" />
      </div>
      <p className="hidden" role="status">{found && `${found.length} people found`}</p>
      {found?.length === 0 && <p className="quiet">No witch or wizard by that name. Check the spelling.</p>}
      <ul>
        {found?.map((person) => (
          <li key={person.id}>
            <button className="row" onClick={async () => setError(await onPick(person))}>
              <Portrait person={person} />
              <span className="row-name">{person.name}</span>
              <span className="row-last">{person.email}</span>
            </button>
          </li>
        ))}
      </ul>
      <p role="alert">{error}</p>
    </div>
  )
}
