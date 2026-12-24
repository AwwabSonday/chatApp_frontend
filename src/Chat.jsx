'use client'

import { ArrowLeft, Ban, Bird, Check, CheckCheck, DoorOpen, Ellipsis, Hourglass, FileDown, Flame, LogOut, Mic, Paperclip, PhoneIncoming, PhoneMissed, PhoneOutgoing, Plus, Reply, Search, Send, Settings, Square, SquarePen, User, Users, Video, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import Account, { Profile } from './Account.jsx'
import { api } from './api.js'
import crest from './assets/crest.webp'
import envelope from './assets/envelope.webp'
import { FlooCall, TAB, useFloo } from './Floo.jsx'
import Pensieve from './Pensieve.jsx'
import PeopleSearch from './PeopleSearch.jsx'
import { readFile } from './picture.js'
import Portrait, { CRESTS } from './Portrait.jsx'

const MAX_FILE = 10 * 1024 * 1024
const MAX_HOWLER = 5 * 60 // seconds

const VIEWS = {
  owls: { label: 'Owls', Icon: Bird },
  rooms: { label: 'Common rooms', Icon: DoorOpen },
  pensieve: { label: 'Pensieve', Icon: Hourglass },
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

const gist = (m) => (m.deleted ? 'Letter burned' : m.text || (m.parcel?.startsWith('audio/') ? 'Sent a Howler' : m.parcel ? 'Sent a parcel' : 'No owls yet'))
const EMOJI = { '❤️': 'Heart', '😂': 'Laughing', '😮': 'Surprised', '😢': 'Crying', '👍': 'Thumbs up', '⚡': 'Lightning bolt' }
// Returns nothing, because React would take the promise some browsers give back for a cleanup.
const intoView = (element) => { element?.scrollIntoView({ block: 'nearest' }) }

const byId = (messages) => [...new Map(messages.map((m) => [m.id, m])).values()].sort((a, b) => a.id - b.id)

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

function RoomTools({ room, user, floo, onLeft }) {
  const [showing, setShowing] = useState(false)
  const [people, setPeople] = useState([]) // the first one is the keeper
  const [note, setNote] = useState()

  // room.people changes whenever someone enters or leaves.
  useEffect(() => {
    if (!showing) return
    let stale = false
    api(`/rooms/${room.id}/members`).then(({ ok, data }) => {
      if (stale) return
      if (ok) setPeople(data)
      else setNote(data.error)
    })
    return () => { stale = true }
  }, [showing, room.people])

  async function invite(person) {
    const { ok, data } = await api(`/rooms/${room.id}/members/${person.id}`, {})
    if (!ok) return data.error
    setNote(`${person.name} has been let in.`)
  }
  async function remove(person) {
    if (!confirm(`Remove ${person.name} from ${room.name}? They lose sight of the room and its messages until someone invites them again.`)) return
    const { ok, data } = await api(`/rooms/${room.id}/members/${person.id}`, undefined, 'DELETE')
    setNote(ok ? `${person.name} has been removed.` : data.error)
  }
  async function leave() {
    if (!confirm(`Leave ${room.name}? You will need a new invitation to come back. If you are the last one here, the room and its messages are deleted.`)) return
    const { ok, status, data } = await api(`/rooms/${room.id}/leave`, {})
    if (ok || status === 404) onLeft()
    else setNote(data.error)
  }
  return (
    <>
      {room.calling === undefined ? <CallButtons chat={room} floo={floo} />
        : floo.call?.chat.kind === 'room' && floo.call.chat.id === room.id ? null
        : <button className="floo-answer" onClick={() => floo.start(room, room.calling)}><Flame size={20} strokeWidth={1.5} aria-hidden="true" /> Join call</button>}
      <button className="icon-button" aria-label="People in this room" title="People in this room" aria-expanded={showing} onClick={() => { setShowing(!showing); setNote() }}>
        <Users size={22} strokeWidth={1.5} />
      </button>
      <button className="icon-button" aria-label="Leave this room" title="Leave this room" onClick={leave}>
        <LogOut size={22} strokeWidth={1.5} />
      </button>
      {showing && (
        <div className="room-people">
          <ul aria-label="People in this room">
            {people.map((person, i) => (
              <li key={person.id} className="fireplace">
                <Portrait person={person} />
                <span className="row-name">{person.name}{person.id === user.id && ' (you)'}</span>
                {(i === 0 || person.status) && <span className="keeper">{[i === 0 && 'Keeper of the room', person.status].filter(Boolean).join(', ')}</span>}
                {i > 0 && people[0].id === user.id && (
                  <button className="text-button" aria-label={`Remove ${person.name}`} onClick={() => remove(person)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
          <PeopleSearch label="Who else may enter? They will see earlier messages too." onPick={invite} />
        </div>
      )}
      <p className="room-note" role="status">{note}</p>
    </>
  )
}

function CallButtons({ chat, floo }) {
  return (
    <>
      <button className="icon-button" aria-label={`Voice call ${chat.name}`} title="Voice call" onClick={() => floo.start(chat, false)}>
        <Flame size={22} strokeWidth={1.5} />
      </button>
      <button className="icon-button" aria-label={`Video call ${chat.name}`} title="Video call" onClick={() => floo.start(chat, true)}>
        <Video size={22} strokeWidth={1.5} />
      </button>
    </>
  )
}

function lasted(ms) {
  if (ms < 60_000) return `${Math.ceil(ms / 1000)} sec`
  const minutes = Math.floor(ms / 60_000)
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

function PastCall({ past, floo }) {
  const { chat, video, mine, state, startedAt, answeredAt, endedAt } = past
  const missed = !mine && state === 'missed'
  const Icon = missed ? PhoneMissed : mine ? PhoneOutgoing : PhoneIncoming
  const kind = missed ? 'Missed' : state === 'declined' ? 'Declined' : mine ? 'Outgoing' : 'Incoming'
  const result = !endedAt ? 'going on now' : mine && !answeredAt ? 'no answer' : state === 'joined' && endedAt > answeredAt ? lasted(endedAt - answeredAt) : ''
  return (
    <li className="fireplace">
      <Portrait person={chat} />
      <div className="row-name">
        {chat.name}
        <p className={missed ? 'past missed' : 'past'}>
          <Icon size={16} strokeWidth={1.5} aria-hidden="true" /> {kind}{video ? ' video call' : ' call'}{result && `, ${result}`}
        </p>
        <time className="past">{when(startedAt, true)}</time>
      </div>
      <button className="icon-button" aria-label={`Call ${chat.name}`} title="Call again" onClick={() => floo.start(chat, Boolean(video))}>
        {video ? <Video size={22} strokeWidth={1.5} /> : <Flame size={22} strokeWidth={1.5} />}
      </button>
    </li>
  )
}

const size = (bytes) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)}\u00a0KB` : `${(bytes / 1024 / 1024).toFixed(1)}\u00a0MB`)

// A voice note, named after the letter that speaks for its sender.
function Howler({ src, name }) {
  // Chrome records without a length and only learns it by jumping to the end.
  function findLength({ target }) {
    if (target.duration !== Infinity) return
    target.addEventListener('durationchange', () => { target.currentTime = 0 }, { once: true })
    target.currentTime = 1e9
  }
  return (
    <span className="howler">
      <span>{name.replace(/^(Howler)\.\w+$/, '$1')}</span>
      <audio controls preload="metadata" src={src} aria-label={name} onLoadedMetadata={findLength} />
    </span>
  )
}

function Parcel({ message }) {
  const href = `/api/v1/files/${message.fileId}`
  if (message.fileType.startsWith('image/')) {
    return <a className="photo" href={href} target="_blank" rel="noreferrer"><img src={href} alt={message.fileName} /></a>
  }
  if (message.fileType.startsWith('audio/')) return <Howler src={href} name={message.fileName} />
  return (
    <a className="file" href={href} download={message.fileName}>
      <FileDown size={22} strokeWidth={1.5} aria-hidden="true" />
      <span>{message.fileName}</span> {size(message.fileSize)}
    </a>
  )
}

// What can be done with the selected letter.
function LetterTools({ message, user, onReact, onReply, onBurn }) {
  const mine = message.reactions?.find((r) => r.userId === user.id)?.emoji
  return (
    <div className="letter-tools" role="group" aria-label="Letter options" ref={intoView}>
      {Object.entries(EMOJI).map(([emoji, name]) => (
        <button key={emoji} aria-label={`React: ${name}`} title={name} aria-pressed={mine === emoji} onClick={() => onReact(message, emoji)}>{emoji}</button>
      ))}
      <button onClick={() => onReply(message)}><Reply size={18} strokeWidth={1.5} aria-hidden="true" /> Reply</button>
      {Boolean(message.mine) && <button onClick={() => onBurn(message)}><Flame size={18} strokeWidth={1.5} aria-hidden="true" /> Burn</button>}
    </div>
  )
}

function Reactions({ message, user, onReact }) {
  const groups = Object.entries(Object.groupBy(message.reactions ?? [], (r) => r.emoji))
  if (!groups.length) return null
  return (
    <div className="reactions">
      {groups.map(([emoji, from]) => {
        const names = from.map((r) => (r.userId === user.id ? 'You' : r.name)).join(', ')
        return (
          <button key={emoji} title={names} aria-label={`${EMOJI[emoji] ?? emoji} from ${names}`} aria-pressed={from.some((r) => r.userId === user.id)} onClick={() => onReact(message, emoji)}>
            {emoji} {from.length > 1 && from.length}
          </button>
        )
      })}
    </div>
  )
}

// One tick: sent. Two: it reached them. Two in blue: they read it.
function Receipt({ message, inRoom }) {
  const { delivered, seen } = message
  const Icon = delivered || seen ? CheckCheck : Check
  const label = seen ? (inRoom ? `Read by ${seen}` : 'Read') : delivered ? 'Delivered' : 'Sent'
  return (
    <span className={seen ? 'receipt read' : 'receipt'} title={label}>
      <Icon size={18} strokeWidth={2.25} aria-hidden="true" />
      {inRoom && seen > 0 ? label : <span className="hidden">{label}</span>}
    </span>
  )
}

function Composer({ chat, reply, onReplyDone, onSent }) {
  const [error, setError] = useState()
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState() // address of a Howler that is ready to send
  const [seconds, setSeconds] = useState(null) // how long the Howler being recorded is
  const recorder = useRef(null)
  const here = useRef(true)
  const quill = useRef(null)

  useEffect(() => {
    if (reply) quill.current.focus()
  }, [reply])

  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
      discard()
    }
  }, [])

  useEffect(() => {
    if (!file?.type.startsWith('audio/')) return setPreview(undefined)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    if (seconds === null) return
    if (seconds >= MAX_HOWLER) return recorder.current?.stop()
    const timer = setTimeout(() => setSeconds(seconds + 1), 1000)
    return () => clearTimeout(timer)
  }, [seconds])

  async function record() {
    if (recorder.current) return
    recorder.current = { stop() {} } // holds the place while the browser asks for the microphone
    setError()
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!here.current) return stream.getTracks().forEach((track) => track.stop())
      const howler = new MediaRecorder(stream, { audioBitsPerSecond: 32_000 })
      howler.ondataavailable = ({ data }) => {
        if (recorder.current !== howler || !data.size) return // thrown away
        const type = data.type.split(';')[0]
        howler.file = new File([data], `Howler.${type.split('/')[1]}`, { type })
        setFile(howler.file)
      }
      howler.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        howler.onDone?.(howler.file)
        if (recorder.current !== howler) return
        recorder.current = null
        setSeconds(null)
      }
      howler.start()
      recorder.current = howler
      setSeconds(0)
    } catch {
      stream?.getTracks().forEach((track) => track.stop())
      recorder.current = null
      setError('A Howler needs your microphone. Allow it in the browser, then try again.')
    }
  }

  function discard() {
    const howler = recorder.current
    recorder.current = null
    howler?.stop()
    setSeconds(null)
  }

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
    if ((!text && !file && seconds === null) || busy) return
    setBusy(true)
    let attached = file
    if (seconds !== null) {
      // Sending while still recording finishes the Howler first.
      attached = await new Promise((resolve) => {
        recorder.current.onDone = resolve
        recorder.current.stop()
      })
      if (!attached) return setBusy(false)
    }
    let parcel
    try {
      parcel = attached ? await readFile(attached) : undefined
    } catch {
      setBusy(false)
      return setError('That file could not be opened. Pick it again.')
    }
    const { ok, data } = await api(messagesPath(chat), { text, file: parcel, replyTo: reply?.id })
    setBusy(false)
    setError(ok ? undefined : data.error)
    if (!ok) return
    if (input.value.trim() === text) input.value = ''
    setFile(null)
    onReplyDone()
    onSent(data)
  }

  return (
    <form className="composer" onSubmit={send}>
      <p role="alert">{error}</p>
      {reply && (
        <p className="attached">
          <Reply size={18} strokeWidth={1.5} aria-hidden="true" />
          <span className="reply-gist">Replying to {reply.mine ? 'yourself' : reply.from ?? chat.name}: {gist({ ...reply, parcel: reply.fileType })}</span>
          <button type="button" className="icon-button" aria-label="Do not reply to this letter" title="Cancel reply" disabled={busy} onClick={onReplyDone}>
            <X size={18} strokeWidth={1.5} />
          </button>
        </p>
      )}
      {file && (
        <p className="attached">
          {preview ? <Howler src={preview} name={file.name} /> : <span>{file.name}</span>} {busy ? 'Tying it to the owl' : size(file.size)}
          <button type="button" className="icon-button" aria-label="Remove parcel" disabled={busy} onClick={() => setFile(null)}>
            <X size={18} strokeWidth={1.5} />
          </button>
        </p>
      )}
      {seconds !== null && (
        <p className="attached">
          <span role="status">Recording a Howler</span>
          <time>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</time>
          <button type="button" className="icon-button" aria-label="Throw away the Howler" title="Throw away" onClick={discard}>
            <X size={18} strokeWidth={1.5} />
          </button>
          <button type="button" className="icon-button" aria-label="Finish the Howler and listen first" title="Finish and listen first" onClick={() => recorder.current?.stop()}>
            <Square size={18} strokeWidth={1.5} />
          </button>
        </p>
      )}
      <div className="quill">
        <input ref={quill} name="message" autoComplete="off" maxLength={2000} placeholder="Write your letter" aria-label={`Message to ${chat.name}`} />
        <label className="icon-button" title="Attach a photo or file, up to 10 MB">
          <input type="file" className="hidden" aria-label="Attach a photo or file, up to 10 MB" disabled={busy || seconds !== null} onChange={pick} />
          <Paperclip size={20} strokeWidth={1.5} aria-hidden="true" />
        </label>
        <button type="button" className="icon-button" aria-label="Record a Howler (voice note)" title="Record a Howler (voice note)" disabled={busy || seconds !== null} onClick={record}>
          <Mic size={20} strokeWidth={1.5} />
        </button>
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
  const [calls, setCalls] = useState()
  const [messages, setMessages] = useState()
  const [memories, setMemories] = useState([])
  const [selected, setSelected] = useState(null) // id of the letter whose options are showing
  const [reply, setReply] = useState(null) // the letter being answered
  const [open, setOpen] = useState(null) // the chat on screen
  const [view, setView] = useState('owls')
  const [query, setQuery] = useState('')
  const [writing, setWriting] = useState(false)
  const [owl, setOwl] = useState(null) // { chat, title, note }
  const [offline, setOffline] = useState(false)
  const openNow = useRef(null) // the same chat as `open`, readable from the live stream
  const listRequest = useRef(0)
  const messagesRequest = useRef(0)
  const end = useRef(null)
  const floo = useFloo()

  const { label } = VIEWS[view]
  const lists = { owls: conversations, rooms }
  const chats = lists[view]
  const openBlocked = open && open.kind !== 'room' && blocked.some((person) => person.id === open.id)
  const openRoom = open?.kind === 'room' && (rooms?.find((r) => r.id === open.id) ?? open)
  const openPerson = conversations?.find((person) => person.id === open?.id) ?? open // with their latest name and picture
  const listed = chats?.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()))

  async function loadList() {
    const request = ++listRequest.current
    const [people, groups, blocks, past, basin] = await Promise.all([api('/conversations'), api('/rooms'), api('/blocks'), api('/calls'), api('/memories')])
    if (request !== listRequest.current) return
    if (people.ok) setConversations(people.data)
    if (groups.ok) setRooms(groups.data)
    if (blocks.ok) setBlocked(blocks.data)
    if (past.ok) setCalls(past.data)
    if (basin.ok) setMemories(basin.data)
  }

  async function loadMessages() {
    const chat = openNow.current
    if (!chat) return
    const request = ++messagesRequest.current
    const { ok, status, data } = await api(messagesPath(chat))
    if (openNow.current !== chat || request !== messagesRequest.current) return
    if (ok) setMessages((shown) => byId([...(shown ?? []), ...data]))
    else if (status === 404) show(null) // left this room in another tab
  }

  async function markRead() {
    if (openNow.current && !document.hidden) await api(`${messagesPath(openNow.current)}/read`, {})
    loadList()
  }

  function receive({ person, room, message, invitedBy, removedBy, gone, call, refresh, memories }) {
    if (call) {
      floo.onSignal(person, room, call)
      if (call.type === 'ring' || call.type === 'handled' || call.type === 'end') loadList()
      return
    }
    const chat = room ?? person
    if (memories) return loadList()
    if (refresh) {
      // Someone read or reacted.
      if (sameChat(openNow.current, chat)) loadMessages()
      return
    }
    if (gone) {
      // Their account is deleted, and what they wrote with it.
      if (sameChat(openNow.current, { id: gone })) show(null)
      setMessages(undefined)
      setOwl((owl) => (sameChat(owl?.chat, { id: gone }) ? null : owl))
    }
    if (removedBy) {
      if (sameChat(openNow.current, room)) show(null)
      setOwl({ title: 'The door has closed', note: `${removedBy} removed you from ${room.name}.` })
    } else if (invitedBy) setOwl({ chat, title: 'A common room has opened', note: `${invitedBy} let you into ${room.name}. Step inside.` })
    else if (!message) loadMessages() // someone joined, left or changed
    // The same letter can arrive twice, and the later copy may have older ticks.
    else if (sameChat(openNow.current, chat)) setMessages((shown) => (!message.deleted && shown?.some((m) => m.id === message.id) ? shown : byId([...(shown ?? []), message])))
    else if (!message.mine && !message.deleted) {
      const from = room ? `${message.from} in ${room.name}` : person.name
      setOwl({ chat, title: 'You have received an owl', note: `From ${from}. Break the seal to read it.` })
    }
    markRead()
  }

  // Closes a letter's options and hands the focus back to the button that opened them.
  function deselect() {
    document.getElementById(`letter-${selected}`)?.querySelector('.more')?.focus()
    setSelected(null)
  }

  async function react(message, emoji) {
    const again = message.reactions?.some((r) => r.userId === user.id && r.emoji === emoji)
    deselect()
    const { ok, data } = await api(`${messagesPath(open)}/${message.id}/reaction`, { emoji: again ? null : emoji })
    if (!ok) alert(data.error)
  }

  async function burn(message) {
    if (!confirm('Burn this letter? It disappears for everyone, along with any parcel.')) return
    const { ok, data } = await api(`${messagesPath(open)}/${message.id}`, undefined, 'DELETE')
    if (ok) receive(data)
    else alert(data.error)
  }

  async function setBlock(person, block) {
    if (block && !confirm(`Block ${person.name}? Neither of you will be able to write, call, or invite the other. You will still see each other in rooms you share.`)) return
    const { ok, data } = await api(`/blocks/${person.id}`, block ? {} : undefined, block ? 'POST' : 'DELETE')
    if (!ok) alert(data.error)
    loadList()
  }

  function show(chat) {
    if (!sameChat(openNow.current, chat)) {
      openNow.current = chat
      setOpen(chat)
      setMessages(undefined)
      setSelected(null)
      setReply(null)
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
      source = new EventSource(`/api/v1/stream?tab=${TAB}`)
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

  // Only for a new letter, so a reaction or a receipt does not move someone reading further up.
  const newest = messages?.at(-1)?.id
  useEffect(() => intoView(end.current), [newest])

  useEffect(() => {
    loadMessages()
  }, [user.receipts])

  // Takes a memory off the screen when its 24 hours are over.
  useEffect(() => {
    if (!memories.length) return
    const timer = setTimeout(loadList, Math.max(1000, Math.min(...memories.map((m) => m.fadesIn)) + 500))
    return () => clearTimeout(timer)
  }, [memories])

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
        {view === 'pensieve' && <Pensieve user={user} memories={memories} when={when} />}
        {view === 'profile' && <Profile user={user} onLeave={floo.hangUp} />}
        {view === 'settings' && <Account user={user} blocked={blocked} onUnblock={(person) => setBlock(person, false)} />}
        {view === 'floo' && (
          <>
            {conversations?.length === 0 && <p className="quiet">Nobody to call yet. Exchange a few owls first.</p>}
            {calls?.length > 0 && (
              <>
                <h2 className="shelf">Recent calls</h2>
                <ul>{calls.map((past) => <PastCall key={past.id} past={past} floo={floo} />)}</ul>
              </>
            )}
            {conversations?.length > 0 && <h2 className="shelf">Call someone</h2>}
            <ul>
              {conversations?.filter((c) => !blocked.some((person) => person.id === c.id)).map((c) => (
                <li key={c.id} className="fireplace">
                  <Portrait person={c} />
                  <span className="row-name">{c.name}</span>
                  <CallButtons chat={c} floo={floo} />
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
                    <span className="row-last">{c.mine ? 'You: ' : c.from ? `${c.from.split(' ')[0]}: ` : ''}{gist(c)}</span>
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
              <Portrait person={openRoom || openPerson} />
              <div>
                <h2>{(openRoom || openPerson).name}</h2>
                <p>{openRoom ? openRoom.people : openPerson.status ?? open.email}</p>
              </div>
              {openRoom ? (
                <RoomTools key={open.id} room={openRoom} user={user} floo={floo} onLeft={() => { show(null); loadList() }} />
              ) : (
                !openBlocked && (
                  <>
                    <CallButtons chat={openPerson} floo={floo} />
                    <button className="icon-button" aria-label={`Block ${open.name}`} title={`Block ${open.name}`} onClick={() => setBlock(open, true)}>
                      <Ban size={20} strokeWidth={1.5} />
                    </button>
                  </>
                )
              )}
            </header>
            <ol className="messages" tabIndex={0} aria-label={`Messages with ${open.name}`} aria-busy={!messages} onKeyDown={({ key }) => key === 'Escape' && selected && deselect()}>
              {messages?.length === 0 && <li className="first">{openRoom ? 'The fire is lit and the room is quiet. Say something.' : `Nothing between you yet. Send ${open.name} the first owl.`}</li>}
              {messages?.map((m, i) => (
                <li key={m.id} id={`letter-${m.id}`} className={m.mine ? 'mine' : undefined} ref={i === messages.length - 1 ? end : undefined}>
                  {!m.mine && <Portrait person={openRoom ? { id: m.fromId, name: m.from, avatar: m.avatar } : openPerson} />}
                  <div className="said">
                    <div className={m.deleted ? 'bubble burned' : 'bubble'} onClick={(event) => {
                      // Links, players and marked text keep their own meaning.
                      if (m.deleted || openBlocked || event.target.closest('a, button, audio') || getSelection().toString()) return
                      setSelected(selected === m.id ? null : m.id)
                    }}>
                      {openRoom && !m.mine && <b className="from">{m.from}</b>}
                      {m.reply && !m.deleted && (
                        <button className="quote" aria-label={`Go to the letter being answered: ${gist(m.reply)}`} onClick={() => document.getElementById(`letter-${m.reply.id}`)?.scrollIntoView({ block: 'center' })}>
                          <b>{m.reply.fromId === user.id ? 'You' : m.reply.from}</b>
                          <span>{gist(m.reply)}</span>
                        </button>
                      )}
                      {m.fileId && <Parcel message={m} />}
                      {m.deleted ? 'This letter was burned' : m.text} <time>{when(m.sentAt, true)}{Boolean(m.mine && !m.deleted) && <Receipt message={m} inRoom={Boolean(openRoom)} />}</time>
                    </div>
                    <Reactions message={m} user={user} onReact={react} />
                    {selected === m.id && !m.deleted && !openBlocked && (
                      <LetterTools message={m} user={user} onReact={react} onBurn={burn} onReply={(message) => { setReply(message); setSelected(null) }} />
                    )}
                  </div>
                  {!m.deleted && !openBlocked && (
                    <button className="icon-button more" aria-label="Letter options" title="Reply, react or more" aria-expanded={selected === m.id} onClick={() => setSelected(selected === m.id ? null : m.id)}>
                      <Ellipsis size={20} strokeWidth={1.5} />
                    </button>
                  )}
                </li>
              ))}
            </ol>
            {openBlocked ? (
              <p className="blocked">
                You have blocked {open.name}. <button className="text-button" onClick={() => setBlock(open, false)}>Unblock</button>
              </p>
            ) : (
              <Composer key={messagesPath(open)} chat={open} reply={reply} onReplyDone={() => setReply(null)} onSent={receive} />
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
            <button className="owl-open" onClick={() => (owl.chat ? show(owl.chat) : setOwl(null))}>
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
