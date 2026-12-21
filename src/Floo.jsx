import { Flame, Mic, MicOff, PhoneOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import Portrait from './Portrait.jsx'

// shortcut: no relay server, so calls fail between some strict networks, add a TURN server here when that matters
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
const RING_MS = 45_000

// One call at a time. `session` holds the live connection, `call` is what the screen shows.
export function useFloo() {
  const session = useRef(null)
  const [call, setCall] = useState(null) // { person, video, phase, local, remote }
  const [note, setNote] = useState()

  const signal = (s, type, extra) => api(`/calls/${s.person.id}`, { id: s.id, type, ...extra })

  function finish(s, text) {
    if (session.current !== s) return
    session.current = null
    clearTimeout(s.timer)
    s.pc?.close()
    s.local?.getTracks().forEach((track) => track.stop())
    setCall(null)
    setNote(text)
  }

  function hangUp() {
    const s = session.current
    if (!s) return
    // A beacon still gets out while the page is closing.
    const body = JSON.stringify({ id: s.id, type: s.incoming && !s.answered ? 'decline' : 'end' })
    navigator.sendBeacon(`/api/calls/${s.person.id}`, new Blob([body], { type: 'application/json' }))
    finish(s)
  }

  async function openMicrophone(s) {
    try {
      const get = (video) => navigator.mediaDevices.getUserMedia({ audio: true, video })
      // No camera still leaves a voice.
      s.local = s.video ? await get(true).catch(() => get(false)) : await get(false)
    } catch {
      if (session.current === s) signal(s, s.incoming ? 'decline' : 'end')
      finish(s, 'The Floo needs your microphone. Allow it in the browser, then call again.')
      return false
    }
    if (session.current !== s) {
      s.local.getTracks().forEach((track) => track.stop())
      return false
    }
    setCall((shown) => ({ ...shown, local: s.local }))
    return true
  }

  function connect(s) {
    s.pc = new RTCPeerConnection(ICE)
    s.local.getTracks().forEach((track) => s.pc.addTrack(track, s.local))
    s.pc.onicecandidate = ({ candidate }) => candidate && signal(s, 'candidate', { candidate })
    s.pc.ontrack = ({ streams: [remote] }) => setCall((shown) => shown && { ...shown, remote })
    s.pc.onconnectionstatechange = () => {
      if (s.pc.connectionState === 'connected') setCall((shown) => shown && { ...shown, phase: 'connected' })
      if (s.pc.connectionState === 'failed') {
        signal(s, 'end')
        finish(s, 'The fire went out. The connection was lost.')
      }
    }
  }

  async function describe(s, description) {
    await s.pc.setRemoteDescription(description)
    while (s.waiting.length) await s.pc.addIceCandidate(s.waiting.shift())
  }

  async function start(person, video) {
    if (session.current) return
    const s = { id: crypto.randomUUID(), person, video, waiting: [] }
    session.current = s
    setNote()
    setCall({ person, video, phase: 'calling' })
    if (!(await openMicrophone(s))) return
    const { ok, data } = await signal(s, 'ring', { video })
    if (!ok) return finish(s, data.error)
    if (session.current !== s) return signal(s, 'end') // hung up while the ring was on its way
    s.timer = setTimeout(() => {
      signal(s, 'end')
      finish(s, `${person.name} didn’t answer.`)
    }, RING_MS)
  }

  async function answer() {
    const s = session.current
    if (!s || s.answered) return
    s.answered = true
    clearTimeout(s.timer)
    setCall((shown) => ({ ...shown, phase: 'connecting' }))
    if (!(await openMicrophone(s))) return
    const { ok, data } = await signal(s, 'accept')
    if (!ok) finish(s, data.error)
  }

  async function onSignal(person, { id, type, video, description, candidate, mine }) {
    let s = session.current
    if (type === 'ring') {
      if (s) return signal({ id, person }, 'busy')
      s = { id, person, video, waiting: [], incoming: true }
      session.current = s
      s.timer = setTimeout(() => finish(s, `You missed a call from ${person.name}.`), RING_MS + 5000)
      setNote()
      return setCall({ person, video, phase: 'ringing' })
    }
    if (s?.id !== id) return
    if (mine) return s.answered || finish(s) // answered or refused in another tab
    try {
      if (type === 'accept') {
        clearTimeout(s.timer)
        setCall((shown) => ({ ...shown, phase: 'connecting' }))
        connect(s)
        await s.pc.setLocalDescription()
        signal(s, 'offer', { description: s.pc.localDescription })
      } else if (type === 'offer') {
        connect(s)
        await describe(s, description)
        await s.pc.setLocalDescription()
        signal(s, 'answer', { description: s.pc.localDescription })
      } else if (type === 'answer') await describe(s, description)
      else if (type === 'candidate') {
        if (s.pc?.remoteDescription) await s.pc.addIceCandidate(candidate)
        else s.waiting.push(candidate)
      } else if (type === 'decline') finish(s, `${person.name} can’t talk right now.`)
      else if (type === 'busy') finish(s, `${person.name} is already in another call.`)
      else if (type === 'end') finish(s, s.answered || s.pc ? 'The call has ended.' : `You missed a call from ${person.name}.`)
    } catch (err) {
      if (session.current !== s) return // hung up halfway
      console.error(err)
      signal(s, 'end')
      finish(s, 'The Floo sputtered. Try the call again.')
    }
  }

  useEffect(() => {
    window.addEventListener('pagehide', hangUp)
    return () => {
      window.removeEventListener('pagehide', hangUp)
      hangUp()
    }
  }, [])

  return { call, note, start, answer, hangUp, onSignal, clearNote: () => setNote() }
}

function Stream({ stream, ...props }) {
  const video = useRef(null)
  useEffect(() => {
    video.current.srcObject = stream
  }, [stream])
  return <video ref={video} autoPlay playsInline {...props} />
}

const PHASES = { calling: 'Calling through the Floo', connecting: 'Stepping into the fire', connected: 'Connected' }

export function FlooCall({ floo }) {
  const { call, note, answer, hangUp, clearNote } = floo
  const [muted, setMuted] = useState(false)
  useEffect(() => setMuted(false), [call?.local])
  useEffect(() => {
    const timer = note && setTimeout(clearNote, 8000)
    return () => clearTimeout(timer)
  }, [note])

  if (!call) {
    return note ? (
      <div className="floo-note" role="status">
        <p>{note}</p>
        <button className="text-button" onClick={clearNote}>Dismiss</button>
      </div>
    ) : null
  }

  function toggleMute() {
    call.local.getAudioTracks().forEach((track) => { track.enabled = muted })
    setMuted(!muted)
  }
  const ringing = call.phase === 'ringing'
  return (
    <section className={call.video ? 'floo with-video' : 'floo'} aria-label={`Floo call with ${call.person.name}`}>
      {call.remote && <Stream stream={call.remote} className={call.video ? 'theirs' : 'hidden'} />}
      {call.video && call.local && <Stream stream={call.local} className="ours" muted />}
      <div className="floo-who">
        <Portrait person={call.person} />
        <div role="status">
          <strong>{call.person.name}</strong>
          <span>{ringing ? `is calling you${call.video ? ' with video' : ''}` : PHASES[call.phase]}</span>
        </div>
      </div>
      <div className="floo-actions">
        {ringing && <button className="floo-answer" onClick={answer}><Flame size={20} strokeWidth={1.5} aria-hidden="true" /> Answer</button>}
        {!ringing && call.local && (
          <button className="icon-button" aria-pressed={muted} aria-label="Mute microphone" title="Mute microphone" onClick={toggleMute}>
            {muted ? <MicOff size={22} strokeWidth={1.5} /> : <Mic size={22} strokeWidth={1.5} />}
          </button>
        )}
        <button className="wax-button" onClick={hangUp}><PhoneOff size={20} strokeWidth={1.5} aria-hidden="true" /> {ringing ? 'Decline' : 'Hang up'}</button>
      </div>
    </section>
  )
}
