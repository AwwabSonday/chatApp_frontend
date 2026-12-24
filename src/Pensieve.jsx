import { ImagePlus, Pause, Play, Plus, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { readFile, shrink } from './picture.js'
import Portrait from './Portrait.jsx'

function Dialog({ label, onClose, children, ...rest }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])
  return (
    <dialog ref={dialog} aria-label={label} onClose={onClose} onClick={(event) => event.target === dialog.current && onClose()} {...rest}>
      {children}
    </dialog>
  )
}

const MAX_VIDEO = 30 * 1024 * 1024
const MAX_SECONDS = 60

// Reads how long a video is, and fails when this browser cannot play it.
const videoLength = (src) =>
  new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => (video.videoWidth ? resolve(video.duration) : reject(new Error('No picture')))
    video.onerror = () => reject(video.error)
    video.src = src
  })

function NewMemory({ onClose }) {
  const [media, setMedia] = useState() // { src, data in base64, video }
  const [error, setError] = useState()
  const [busy, setBusy] = useState(false)

  async function pick(event) {
    const [file] = event.target.files
    event.target.value = '' // so the same file can be picked again
    if (!file) return
    const video = file.type.startsWith('video/')
    if (video && file.size > MAX_VIDEO) return setError('That video is too heavy. The limit is 30 MB.')
    setBusy(true)
    setError()
    const src = video ? URL.createObjectURL(file) : undefined
    try {
      if (video) {
        const seconds = await videoLength(src)
        if (Number.isFinite(seconds) && seconds > MAX_SECONDS + 1) setError('That video is too long. The limit is one minute.')
        else setMedia({ src, video, data: (await readFile(file)).data })
      } else {
        const data = await shrink(file, 1280)
        setMedia({ src: `data:image/jpeg;base64,${data}`, data })
      }
    } catch {
      setError(`This browser cannot open that file. Try ${video ? 'an MP4' : 'a JPEG or PNG'}.`)
    }
    setBusy(false)
  }
  useEffect(() => () => { if (media?.video) URL.revokeObjectURL(media.src) }, [media])
  async function submit(event) {
    event.preventDefault()
    const text = event.currentTarget.elements.text.value
    setBusy(true)
    const { ok, data } = await api('/memories', { text, media: media?.data })
    setBusy(false)
    if (ok) onClose()
    else setError(data.error)
  }
  return (
    <Dialog className="basin" label="Add a memory" onClose={onClose}>
      <form className="account" onSubmit={submit}>
        <div className="basin-head">
          <h2>Add a memory</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={20} strokeWidth={1.5} /></button>
        </div>
        <p>Everyone you have sent an owl to can see it for 24 hours. Then it is gone for good.</p>
        {media && (media.video
          ? <video className="chosen-media" src={media.src} controls playsInline aria-label="Your chosen video" />
          : <img className="chosen-media" src={media.src} alt="Your chosen photo" />)}
        <div className="picture-tools">
          <label className="text-button">
            <ImagePlus size={20} strokeWidth={1.5} aria-hidden="true" /> {media ? 'Change it' : 'Add a photo or video'}
            <input type="file" accept="image/*,video/*" className="hidden" disabled={busy} onChange={pick} />
          </label>
          {media && <button type="button" className="text-button" disabled={busy} onClick={() => setMedia()}>Remove it</button>}
        </div>
        <label htmlFor="memory-text">Words, up to 280 characters</label>
        <textarea id="memory-text" name="text" rows={3} maxLength={280} />
        <p role="alert">{error}</p>
        <button className="wax-button" disabled={busy}>{busy ? 'One moment' : 'Pour into the Pensieve'}</button>
      </form>
    </Dialog>
  )
}

// One memory on screen. The bar fills while it shows, waits while it loads, and then moves on by itself.
function Showing({ memory, siblings, stopped, muted, onMuted, onDone }) {
  const video = useRef(null)
  const film = memory.type?.startsWith('video/')
  const [ready, setReady] = useState(!memory.type)
  const [failed, setFailed] = useState(false)
  const [length, setLength] = useState(Math.max(5000, memory.text.length * 60)) // long enough to read
  const src = `/api/v1/memories/${memory.id}/media`
  const now = siblings.indexOf(memory)

  useEffect(() => {
    if (!film) return
    if (stopped) video.current.pause()
    // Browsers may refuse to start with sound.
    else video.current.play().catch((error) => { if (error.name === 'NotAllowedError') onMuted() })
  }, [stopped, muted])

  function fail() {
    setFailed(true)
    setReady(true)
  }
  return (
    <>
      <div className="showing">
        {failed ? <p>This memory could not be shown.</p>
          : film ? (
            <video ref={video} src={src} muted={muted} playsInline aria-label={`Video from ${memory.person.name}`}
              onLoadedMetadata={({ target }) => { if (Number.isFinite(target.duration)) setLength(target.duration * 1000) }}
              onPlaying={() => setReady(true)} onWaiting={() => setReady(false)} onEnded={onDone} onError={fail} />
          )
          : memory.type && <img src={src} alt={`Photo from ${memory.person.name}`} onLoad={() => setReady(true)} onError={fail} />}
        {memory.text && <p className={memory.type ? 'caption' : 'words'}>{memory.text}</p>}
      </div>
      <div className="bars" aria-hidden="true">
        {siblings.map((m, i) => (
          <span key={m.id}>
            {i < now && <i />}
            {i === now && <i className="filling" style={{ animationDuration: `${length}ms`, animationPlayState: ready && !stopped ? 'running' : 'paused' }} onAnimationEnd={film && !failed ? undefined : onDone} />}
          </span>
        ))}
      </div>
    </>
  )
}

// Plays memories one after the other, like a story: tap the sides to move, hold to pause.
function Viewer({ memory, siblings, mine, when, onStep, onClose, onRemove, error }) {
  const [paused, setPaused] = useState(false)
  const [held, setHeld] = useState(false)
  const [muted, setMuted] = useState(false)
  const pressedAt = useRef(0)

  // A long press only pauses. It must not also turn the page when let go.
  const side = (by) => ({
    onPointerDown: () => { pressedAt.current = Date.now(); setHeld(true) },
    onPointerUp: () => setHeld(false),
    onPointerLeave: () => setHeld(false),
    onPointerCancel: () => setHeld(false),
    onContextMenu: (event) => event.preventDefault(),
    onClick: (event) => { if (!event.detail || Date.now() - pressedAt.current < 300) onStep(by) },
  })
  return (
    <Dialog
      className="story"
      data-theme="castle"
      label={`A memory of ${memory.person.name}`}
      onClose={onClose}
      onKeyDown={({ key }) => { if (key === 'ArrowLeft') onStep(-1); else if (key === 'ArrowRight') onStep(1) }}
    >
      <Showing key={memory.id} memory={memory} siblings={siblings} stopped={paused || held} muted={muted} onMuted={() => setMuted(true)} onDone={() => onStep(1)} />
      <button className="side" aria-label="Previous memory" {...side(-1)} />
      <button className="side next" aria-label="Next memory" {...side(1)} />
      <div className="story-head">
        <Portrait person={memory.person} />
        <div>
          <h2>{memory.person.name}</h2>
          <time>{when(memory.sentAt, true)}</time>
        </div>
        <button className="icon-button" aria-label={paused ? 'Play' : 'Pause'} title={paused ? 'Play' : 'Pause'} onClick={() => setPaused(!paused)}>{paused ? <Play size={20} strokeWidth={1.5} /> : <Pause size={20} strokeWidth={1.5} />}</button>
        {memory.type?.startsWith('video/') && (
          <button className="icon-button" aria-label={muted ? 'Sound on' : 'Sound off'} title={muted ? 'Sound on' : 'Sound off'} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={20} strokeWidth={1.5} /> : <Volume2 size={20} strokeWidth={1.5} />}</button>
        )}
        {mine && <button className="icon-button" aria-label="Take it out of the Pensieve" title="Take it out" onClick={onRemove}><Trash2 size={20} strokeWidth={1.5} /></button>}
        <button className="icon-button" aria-label="Close" title="Close" onClick={onClose}><X size={22} strokeWidth={1.5} /></button>
      </div>
      <p className="story-error" role="alert">{error}</p>
    </Dialog>
  )
}

// Memories (stories), in a section of their own. `when` writes a time the way the rest of the page does.
export default function Pensieve({ user, memories, when }) {
  const [adding, setAdding] = useState(false)
  const [watching, setWatching] = useState(null) // id of the memory on screen
  const [watched, setWatched] = useState([]) // ids already seen on this device
  const [error, setError] = useState()

  useEffect(() => {
    try { setWatched(JSON.parse(localStorage.watchedMemories)) } catch { /* nothing seen yet */ }
  }, [])

  // Your own first, then everyone else's, each person's from old to new.
  const people = [...new Map(memories.map((m) => [m.person.id, m.person])).values()].sort((a, b) => (b.id === user.id) - (a.id === user.id))
  const of = (person) => memories.filter((m) => m.person.id === person.id)
  const isNew = (m) => !watched.includes(m.id)
  const inOrder = people.flatMap(of)
  const at = inOrder.findIndex((m) => m.id === watching)
  const memory = inOrder[at] // undefined once it has faded

  function watch(id) {
    setError()
    setWatching(id)
    const seen = [...watched.filter((old) => old !== id && memories.some((m) => m.id === old)), id]
    setWatched(seen)
    localStorage.watchedMemories = JSON.stringify(seen)
  }
  function step(by) {
    const next = inOrder[at + by]
    if (next) watch(next.id)
    else if (by > 0) setWatching(null) // that was the last one
  }
  async function remove() {
    if (!confirm('Take this memory out of the Pensieve? Nobody will be able to see it again.')) return
    const { ok, data } = await api(`/memories/${memory.id}`, undefined, 'DELETE')
    if (ok) setWatching(null)
    else setError(data.error)
  }

  return (
    <>
      <button className="row pensieve-add" onClick={() => setAdding(true)}>
        <span className="portrait add"><Plus size={24} strokeWidth={1.5} aria-hidden="true" /></span>
        <span className="row-name">Add a memory</span>
        <span className="row-last">Gone after 24 hours</span>
      </button>
      {people.length === 0 && <p className="quiet">Nobody has shared a memory yet. Memories from people who have written to you show up here.</p>}
      {people.length > 0 && <h2 className="shelf">Recent memories</h2>}
      <ul className="pensieve">
        {people.map((person) => {
          const theirs = of(person)
          const unseen = theirs.find(isNew)
          const count = theirs.length === 1 ? '1 memory' : `${theirs.length} memories`
          return (
            <li key={person.id} className={unseen ? undefined : 'watched'}>
              <button className="row" aria-label={`${person.id === user.id ? 'Your memories' : `${person.name}’s memories`}, ${count}${unseen ? ', new' : ''}`} onClick={() => watch((unseen ?? theirs[0]).id)}>
                <Portrait person={person} />
                <span className="row-name">{person.id === user.id ? 'You' : person.name}</span>
                <time>{when(theirs.at(-1).sentAt)}</time>
                <span className="row-last">{count}{unseen && ', new'}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {adding && <NewMemory onClose={() => setAdding(false)} />}
      {memory && <Viewer memory={memory} siblings={of(memory.person)} mine={memory.person.id === user.id} when={when} onStep={step} onClose={() => setWatching(null)} onRemove={remove} error={error} />}
    </>
  )
}
