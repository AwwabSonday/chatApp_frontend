'use client'

import { ArrowLeft, Ban, Bird, DoorOpen, FileDown, Flame, LogOut, Paperclip, Plus, Search, Send, Settings, SquarePen, User, UserPlus, Video, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import Account from './Account.jsx'
import { api } from './api.js'
import crest from './assets/crest.webp'
import envelope from './assets/envelope.webp'
import { FlooCall, useFloo } from './Floo.jsx'
import PeopleSearch from './PeopleSearch.jsx'
import Portrait, { CRESTS } from './Portrait.jsx'

const MAX_FILE = 10 * 1024 * 1024

const VIEWS = {
  owls: { label: 'Owls', Icon: Bird },
  rooms: { label: 'Common rooms', Icon: DoorOpen },
  floo: { label: 'Floo calls', Icon: Flame },
  profile: { label: 'Profile', Icon: User },
  settings: { label: 'Settings', Icon: Settings },
}

// A chat is a person or a room. Rooms carry kind: 'room' and a crest.
const sameChat = (a, b) => a?.id === b?.id && a?.kind === b?.kind
const messagesPath = (chat) => (chat.kind === 'room' ? `/rooms/${chat.id}/messages` : `/messages/${chat.id}`)

function when(ms, withDay) {
  const date = new Date(ms)
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (date.toDateString() === new Date().toDateString()) return time
  const day = date.toLocaleDateString([], { day: 'numeric', month: 'short' })
  return withDay ? `${day}, ${time}` : day
}

const byId = (messages) => [...new Map(messages.map((m) => [m.id, m])).values()].sort((a, b) => a.id - b.id)

function Profile({ user }) {
  const router = useRouter()
  const [error, setError] = useState()
  async function logout() {
    const { ok, data } = await api('/logout', {})
    if (ok) router.replace('/login')
    else setError(data.error)
  }
  return (
    <div className="profile">
      <Portrait person={user} />
      <h2>{user.name}</h2>
      <p>{user.email}</p>
      <button className="wax-button" onClick={logout}>Leave the castle (log out)</button>
      <p role="alert">{error}</p>
    </div>
  )
}

function NewRoom({ onDone }) {
  const [error, setError] = useState()
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    const { ok, data } = await api('/rooms', Object.fromEntries(new FormData(event.currentTarget)))
    setBusy(false)
    if (ok) onDone(data)
    else setError(data.error)
  }
  return (
    <form className="new-owl" onSubmit={submit}>
      <label htmlFor="room-name">Name the room</label>
      <div>
        <input id="room-name" name="name" maxLength={40} autoComplete="off" placeholder="Gryffindor Tower" aria-describedby="room-error" />
      </div>
      <fieldset>
        <legend>Hang a crest over the door</legend>
        {Object.entries(CRESTS).map(([id, image], i) => (
          <label key={id}>
            <input type="radio" name="crest" value={id} defaultChecked={i === 0} aria-label={id[0].toUpperCase() + id.slice(1)} />
            <img className="portrait" src={image.src} alt="" />
          </label>
        ))}
      </fieldset>
      <button className="wax-button" disabled={busy}>Open the room</button>
      <p id="room-error" role="alert">{error}</p>
    </form>
  )
}

function RoomTools({ room, onLeft }) {
  const [inviting, setInviting] = useState(false)
  const [note, setNote] = useState()
  async function invite(person) {
    const { ok, data } = await api(`/rooms/${room.id}/members/${person.id}`, {})
    if (!ok) return data.error
    setInviting(false)
    setNote(`${person.name} has been let in.`)
  }
  async function leave() {
    if (!confirm(`Leave ${room.name}? You will need a new invitation to come back. If you are the last one here, the room and its messages are deleted.`)) return
    const { ok, status, data } = await api(`/rooms/${room.id}/leave`, {})
    if (ok || status === 404) onLeft()
    else setNote(data.error)
  }
  return (
    <>
      <button className="icon-button" aria-label="Invite someone" title="Invite someone" aria-expanded={inviting} onClick={() => { setInviting(!inviting); setNote() }}>
        <UserPlus size={22} strokeWidth={1.5} />
      </button>
      <button className="icon-button" aria-label="Leave this room" title="Leave this room" onClick={leave}>
        <LogOut size={22} strokeWidth={1.5} />
      </button>
      {inviting && (
        <PeopleSearch label="Who may enter? They will see earlier messages too." onPick={invite} />
      )}
      <p className="room-note" role="status">{note}</p>
    </>
  )
}

function PersonTools({ person, floo, onBlock }) {
  return (
    <>
      <button className="icon-button" aria-label="Voice call" title="Voice call" onClick={() => floo.start(person, false)}>
        <Flame size={22} strokeWidth={1.5} />
      </button>
      <button className="icon-button" aria-label="Video call" title="Video call" onClick={() => floo.start(person, true)}>
        <Video size={22} strokeWidth={1.5} />
      </button>
      {onBlock && (
        <button className="icon-button" aria-label={`Block ${person.name}`} title={`Block ${person.name}`} onClick={onBlock}>
          <Ban size={20} strokeWidth={1.5} />
        </button>
      )}
    </>
  )
}

const size = (bytes) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)}\u00a0KB` : `${(bytes / 1024 / 1024).toFixed(1)}\u00a0MB`)

const readFile = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ name: file.name, type: file.type, data: reader.result.split(',')[1] })
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

function Parcel({ message }) {
  const href = `/api/files/${message.fileId}`
  if (message.fileType.startsWith('image/')) {
    return <a className="photo" href={href} target="_blank" rel="noreferrer"><img src={href} alt={message.fileName} /></a>
  }
  return (
    <a className="file" href={href} download={message.fileName}>
      <FileDown size={22} strokeWidth={1.5} aria-hidden="true" />
      <span>{message.fileName}</span> {size(message.fileSize)}
    </a>
  )
}

function Composer({ chat, onSent }) {
  const [error, setError] = useState()
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null)

  function pick(event) {
    const [chosen] = event.target.files
    event.target.value = '' // so the same file can be picked again
    if (!chosen) return
    const tooHeavy = chosen.size > MAX_FILE
    setError(tooHeavy ? 'That parcel is too heavy. The limit is 10 MB.' : undefined)
    if (!tooHeavy) setFile(chosen)
  }

  async function send(event) {
    event.preventDefault()
    const input = event.currentTarget.elements.message
    const text = input.value.trim()
    if ((!text && !file) || busy) return
    setBusy(true)
    let parcel
    try {
      parcel = file ? await readFile(file) : undefined
    } catch {
      setBusy(false)
      return setError('That file could not be opened. Pick it again.')
    }
    const { ok, data } = await api(messagesPath(chat), { text, file: parcel })
    setBusy(false)
    setError(ok ? undefined : data.error)
    if (!ok) return
    if (input.value.trim() === text) input.value = ''
    setFile(null)
    onSent(data)
  }

  return (
    <form className="composer" onSubmit={send}>
      <p role="alert">{error}</p>
      {file && (
        <p className="attached">
          <span>{file.name}</span> {busy ? 'Tying it to the owl' : size(file.size)}
          <button type="button" className="icon-button" aria-label="Remove parcel" disabled={busy} onClick={() => setFile(null)}>
            <X size={18} strokeWidth={1.5} />
          </button>
        </p>
      )}
      <div className="quill">
        <input name="message" autoComplete="off" maxLength={2000} placeholder="Write your letter" aria-label={`Message to ${chat.name}`} />
        <label className="icon-button" title="Attach a photo or file, up to 10 MB">
          <input type="file" className="hidden" aria-label="Attach a photo or file, up to 10 MB" disabled={busy} onChange={pick} />
          <Paperclip size={20} strokeWidth={1.5} aria-hidden="true" />
        </label>
      </div>
      <button className="send" aria-label="Send owl" title="Send owl" aria-disabled={busy}>
        <Send size={22} strokeWidth={1.5} />
      </button>
    </form>
  )
}

export default function Chat({ user }) {
  const router = useRouter()
  const [conversations, setConversations] = useState() // undefined until first loaded
  const [rooms, setRooms] = useState()
  const [blocked, setBlocked] = useState([])
  const [messages, setMessages] = useState()
  const [open, setOpen] = useState(null) // the chat on screen
  const [view, setView] = useState('owls')
  const [query, setQuery] = useState('')
  const [writing, setWriting] = useState(false)
  const [owl, setOwl] = useState(null) // { chat, title, note }
  const [offline, setOffline] = useState(false)
  const openNow = useRef(null) // the same chat as `open`, readable from the live stream
  const listRequest = useRef(0)
  const end = useRef(null)
  const floo = useFloo()

  const { label } = VIEWS[view]
  const lists = { owls: conversations, rooms }
  const chats = lists[view]
  const openBlocked = open && open.kind !== 'room' && blocked.some((person) => person.id === open.id)
  const openRoom = open?.kind === 'room' && (rooms?.find((r) => r.id === open.id) ?? open)
  const listed = chats?.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()))

  async function loadList() {
    const request = ++listRequest.current
    const [people, groups, blocks] = await Promise.all([api('/conversations'), api('/rooms'), api('/blocks')])
    if (request !== listRequest.current) return
    if (people.ok) setConversations(people.data)
    if (groups.ok) setRooms(groups.data)
    if (blocks.ok) setBlocked(blocks.data)
  }

  async function loadMessages() {
    const chat = openNow.current
    if (!chat) return
    const { ok, status, data } = await api(messagesPath(chat))
    if (openNow.current !== chat) return
    if (ok) setMessages((shown) => byId([...(shown ?? []), ...data]))
    else if (status === 404) show(null) // left this room in another tab
  }

  async function markRead() {
    if (openNow.current && !document.hidden) await api(`${messagesPath(openNow.current)}/read`, {})
    loadList()
  }

  function receive({ person, room, message, invitedBy, call }) {
    if (call) return floo.onSignal(person, call)
    const chat = room ?? person
    if (invitedBy) setOwl({ chat, title: 'A common room has opened', note: `${invitedBy} let you into ${room.name}. Step inside.` })
    else if (!message) loadMessages() // someone joined or left
    else if (sameChat(openNow.current, chat)) setMessages((shown) => byId([...(shown ?? []), message]))
    else if (!message.mine && !message.deleted) {
      const from = room ? `${message.from} in ${room.name}` : person.name
      setOwl({ chat, title: 'You have received an owl', note: `From ${from}. Break the seal to read it.` })
    }
    markRead()
  }

  async function burn(message) {
    if (!confirm('Burn this letter? It disappears for everyone, along with any parcel.')) return
    const { ok, data } = await api(`${messagesPath(open)}/${message.id}`, undefined, 'DELETE')
    if (ok) receive(data)
    else alert(data.error)
  }

  async function setBlock(person, block) {
    if (block && !confirm(`Block ${person.name}? Neither of you will be able to write, call, or invite the other. You will still see each other in rooms you share.`)) return
    if (floo.call?.person.id === person.id) floo.hangUp()
    const { ok, data } = await api(`/blocks/${person.id}`, block ? {} : undefined, block ? 'POST' : 'DELETE')
    if (!ok) alert(data.error)
    loadList()
  }

  function show(chat) {
    if (!sameChat(openNow.current, chat)) {
      openNow.current = chat
      setOpen(chat)
      setMessages(undefined)
      loadMessages()
    }
    if (!chat) return
    setView(chat.kind === 'room' ? 'rooms' : 'owls')
    setWriting(false)
    setOwl((owl) => (sameChat(owl?.chat, chat) ? null : owl))
    markRead()
  }

  useEffect(() => {
    let source, retry
    function connect() {
      source = new EventSource('/api/stream')
      // Also runs after a reconnect, to fetch whatever was missed.
      source.onopen = () => {
        setOffline(false)
        loadMessages()
        markRead()
      }
      source.onmessage = (event) => receive(JSON.parse(event.data))
      source.onerror = () => {
        setOffline(true)
        if (source.readyState !== EventSource.CLOSED) return // the browser is already retrying
        retry = setTimeout(async () => {
          if ((await api('/me')).status === 401) router.replace('/login')
          else if (source) connect()
        }, 3000)
      }
    }
    connect()
    document.addEventListener('visibilitychange', markRead)
    return () => {
      clearTimeout(retry)
      source.close()
      source = null
      document.removeEventListener('visibilitychange', markRead)
    }
  }, [])

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])

  return (
    <div className={open ? 'castle reading' : 'castle'}>
      <nav className="rail" aria-label="Main">
        <img className="crest" src={crest.src} alt="" />
        {Object.entries(VIEWS).map(([id, { label, Icon }]) => (
          <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => { setView(id); setQuery(''); setWriting(false) }}>
            <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
            {label}
            {lists[id]?.some((c) => c.unread > 0) && <span className="dot"><span className="hidden">, unread</span></span>}
          </button>
        ))}
      </nav>

      <section className="list" aria-label={label}>
        <div className="list-head">
          <h1>{label}</h1>
          {view === 'owls' && (
            <button className="icon-button" aria-label="Write to someone new" title="Write to someone new" aria-expanded={writing} onClick={() => setWriting(!writing)}>
              <SquarePen size={22} strokeWidth={1.5} />
            </button>
          )}
          {view === 'rooms' && (
            <button className="icon-button" aria-label="Open a new room" title="Open a new room" aria-expanded={writing} onClick={() => setWriting(!writing)}>
              <Plus size={24} strokeWidth={1.5} />
            </button>
          )}
        </div>
        {offline && <p className="quiet" role="status">The owls have lost their way. Trying to reach the castle again.</p>}
        {view === 'profile' && <Profile user={user} />}
        {view === 'settings' && <Account user={user} blocked={blocked} onUnblock={(person) => setBlock(person, false)} />}
        {view === 'floo' && (
          <>
            {conversations?.length === 0 && <p className="quiet">Nobody to call yet. Exchange a few owls first.</p>}
            <ul>
              {conversations?.filter((c) => !blocked.some((person) => person.id === c.id)).map((c) => (
                <li key={c.id} className="fireplace">
                  <Portrait person={c} />
                  <span className="row-name">{c.name}</span>
                  <PersonTools person={c} floo={floo} />
                </li>
              ))}
            </ul>
          </>
        )}
        {(view === 'owls' || view === 'rooms') && (
          <>
            {(writing || chats?.length === 0) &&
              (view === 'rooms' ? <NewRoom onDone={show} /> : <PeopleSearch label="Who should the owl fly to?" onPick={show} />)}
            {chats?.length === 0 && (
              <p className="quiet">{view === 'rooms' ? 'No rooms yet. Open one, then invite your friends in.' : 'No owls yet. Find a friend and send the first one.'}</p>
            )}
            {chats?.length > 0 && (
              <label className="search">
                <Search size={18} strokeWidth={1.5} aria-hidden="true" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search conversations" />
              </label>
            )}
            <ul>
              {listed?.map((c) => (
                <li key={c.id}>
                  <button className="row" aria-current={sameChat(c, open) ? 'true' : undefined} onClick={() => show(c)}>
                    <Portrait person={c} />
                    <span className="row-name">{c.name}</span>
                    <time>{when(c.sentAt)}</time>
                    <span className="row-last">{c.mine ? 'You: ' : c.from ? `${c.from.split(' ')[0]}: ` : ''}{c.deleted ? 'Letter burned' : c.text || (c.parcel ? 'Sent a parcel' : 'No owls yet')}</span>
                    {c.unread > 0 && <span className="unread" aria-label={`${c.unread} unread`}>{c.unread}</span>}
                  </button>
                </li>
              ))}
            </ul>
            {chats?.length > 0 && listed.length === 0 && <p className="quiet">Not even the Marauder’s Map shows “{query.trim()}”.</p>}
          </>
        )}
      </section>

      <main className="conversation">
        {open ? (
          <>
            <header>
              <button className="icon-button back" aria-label="Back to the list" onClick={() => show(null)}>
                <ArrowLeft size={22} strokeWidth={1.5} />
              </button>
              <Portrait person={open} />
              <div>
                <h2>{open.name}</h2>
                <p>{openRoom ? openRoom.people : open.email}</p>
              </div>
              {openRoom ? (
                <RoomTools key={open.id} room={open} onLeft={() => { show(null); loadList() }} />
              ) : (
                !openBlocked && <PersonTools person={open} floo={floo} onBlock={() => setBlock(open, true)} />
              )}
            </header>
            <ol className="messages" tabIndex={0} aria-label={`Messages with ${open.name}`} aria-busy={!messages}>
              {messages?.length === 0 && <li className="first">{openRoom ? 'The fire is lit and the room is quiet. Say something.' : `Nothing between you yet. Send ${open.name} the first owl.`}</li>}
              {messages?.map((m, i) => (
                <li key={m.id} className={m.mine ? 'mine' : undefined} ref={i === messages.length - 1 ? end : undefined}>
                  {!m.mine && <Portrait person={openRoom ? { id: m.fromId, name: m.from } : open} />}
                  {Boolean(m.mine) && !m.deleted && (
                    <button className="icon-button burn" aria-label="Burn this letter" title="Burn this letter" onClick={() => burn(m)}>
                      <Flame size={18} strokeWidth={1.5} />
                    </button>
                  )}
                  <div className={m.deleted ? 'bubble burned' : 'bubble'}>
                    {openRoom && !m.mine && <b className="from">{m.from}</b>}
                    {m.fileId && <Parcel message={m} />}
                    {m.deleted ? 'This letter was burned' : m.text} <time>{when(m.sentAt, true)}</time>
                  </div>
                </li>
              ))}
            </ol>
            {openBlocked ? (
              <p className="blocked">
                You have blocked {open.name}. <button className="text-button" onClick={() => setBlock(open, false)}>Unblock</button>
              </p>
            ) : (
              <Composer key={messagesPath(open)} chat={open} onSent={receive} />
            )}
          </>
        ) : (
          <p className="unopened">Pick an owl to read its letter</p>
        )}
      </main>

      <div className="owl-post">
        <FlooCall floo={floo} />
        <div role="status">
        {owl && (
          <div className="owl">
            <button className="owl-open" onClick={() => show(owl.chat)}>
              <img src={envelope.src} alt="" />
              <span>
                <strong>{owl.title}</strong>
                <span>{owl.note}</span>
              </span>
            </button>
            <button className="icon-button" aria-label="Dismiss" onClick={() => setOwl(null)}>
              <X size={18} strokeWidth={1.5} />
            </button>
          </div>
        )}
        </div>
      </div>
    </div>
  )
}
