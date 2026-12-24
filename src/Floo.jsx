import { Flame, Mic, MicOff, PhoneOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import Portrait from './Portrait.jsx'
import { chosenRingtone, play } from './ringtones.js'

// shortcut: no relay server, so calls fail between some strict networks, add a TURN server here when that matters
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
const RING_MS = 45_000

// Names this tab to the server, so a call reaches the tab it was answered in.
export const TAB = Math.random().toString(36).slice(2)

// One call at a time, with one person or a whole room. Everyone in it is connected to everyone else.
// `session` holds the live connections, `call` is what the screen shows.
export function useFloo() {
  const session = useRef(null)
  const [call, setCall] = useState(null) // { chat, from, video, phase, local, others }
  const [note, setNote] = useState()

  const send = (s, type, extra) => api(`/calls/${s.id}`, { type, tab: TAB, ...extra })

  function paint(s) {
    if (session.current !== s) return
    const others = [...s.peers].map(([tab, { person, remote, connected, lost }]) => ({ tab, person, remote, connected, lost }))
    const phase =
      s.ringing ? 'ringing'
      : others.some((other) => other.connected) ? 'connected'
      : others.length || (s.incoming && !s.met) ? 'connecting'
      : s.met ? 'alone'
      : 'calling'
    setCall({ chat: s.chat, from: s.from, video: s.video, phase, local: s.local, others })
  }

  function finish(s, text) {
    if (session.current !== s) return
    session.current = null
    clearTimeout(s.timer)
    for (const { pc } of s.peers.values()) pc.close()
    s.local?.getTracks().forEach((track) => track.stop())
    setCall(null)
    setNote(text)
  }

  function hangUp() {
    const s = session.current
    if (!s) return
    // A beacon still gets out while the page is closing.
    const body = JSON.stringify({ type: s.ringing ? 'decline' : 'leave', tab: TAB })
    if (s.id) navigator.sendBeacon(`/api/v1/calls/${s.id}`, new Blob([body], { type: 'application/json' }))
    finish(s)
  }

  async function openMicrophone(s) {
    try {
      const get = (video) => navigator.mediaDevices.getUserMedia({ audio: true, video })
      // No camera still leaves a voice.
      s.local = s.video ? await get(true).catch(() => get(false)) : await get(false)
    } catch {
      if (session.current === s && s.incoming) send(s, 'decline')
      finish(s, 'The Floo needs your microphone. Allow it in the browser, then call again.')
      return false
    }
    if (session.current !== s) {
      s.local.getTracks().forEach((track) => track.stop())
      return false
    }
    paint(s)
    return true
  }

  function connect(s, tab, person) {
    const pc = new RTCPeerConnection(ICE)
    const peer = { pc, person, waiting: [] }
    s.peers.set(tab, peer)
    s.met = true
    clearTimeout(s.timer)
    s.local.getTracks().forEach((track) => pc.addTrack(track, s.local))
    pc.onicecandidate = ({ candidate }) => candidate && send(s, 'signal', { to: tab, candidate })
    pc.ontrack = ({ streams: [remote] }) => {
      peer.remote = remote
      paint(s)
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') peer.connected = true
      if (pc.connectionState === 'failed') {
        if (s.chat.kind !== 'room') {
          send(s, 'leave')
          return finish(s, 'The fire went out. The connection was lost.')
        }
        peer.connected = false
        peer.lost = true
      }
      paint(s)
    }
    paint(s)
    return pc
  }

  // The newcomer reaches out to everyone who is already in the call.
  async function enter(s, people) {
    for (const { tab, person } of people) {
      const pc = connect(s, tab, person)
      if (s.video && !s.local.getVideoTracks().length) pc.addTransceiver('video', { direction: 'recvonly' })
      await pc.setLocalDescription()
      send(s, 'signal', { to: tab, description: pc.localDescription })
    }
  }

  function sputter(s, err) {
    if (session.current !== s) return // hung up halfway
    console.error(err)
    send(s, 'leave')
    finish(s, 'The Floo sputtered. Try the call again.')
  }

  async function start(chat, video) {
    if (session.current) return
    const s = { chat, video, peers: new Map() }
    session.current = s
    setNote()
    paint(s)
    if (!(await openMicrophone(s))) return
    const { ok, data } = await api('/calls', { [chat.kind === 'room' ? 'room' : 'person']: chat.id, video, tab: TAB })
    if (!ok) return finish(s, data.error)
    s.id = data.id
    if (session.current !== s) return send(s, 'leave') // hung up while the ring was on its way
    if (video && !data.video) {
      // Someone had already started this one without cameras.
      s.video = false
      s.local.getVideoTracks().forEach((track) => { track.stop(); s.local.removeTrack(track) })
    }
    if (chat.kind !== 'room') {
      s.timer = setTimeout(() => {
        send(s, 'leave')
        finish(s, `${chat.name} didn’t answer.`)
      }, RING_MS)
    }
    await enter(s, data.people).catch((err) => sputter(s, err))
  }

  async function answer() {
    const s = session.current
    if (!s?.ringing) return
    s.ringing = false
    clearTimeout(s.timer)
    paint(s)
    if (!(await openMicrophone(s))) return
    const { ok, data } = await send(s, 'join')
    if (!ok) return finish(s, data.error)
    if (session.current !== s) return send(s, 'leave')
    await enter(s, data.people).catch((err) => sputter(s, err))
  }

  async function onSignal(from, room, { id, type, tab, person, video, reason, description, candidate }) {
    let s = session.current
    if (type === 'ring') {
      if (s) return room || send({ id }, 'busy')
      s = { id, chat: room ?? from, from, video, peers: new Map(), incoming: true, ringing: true }
      session.current = s
      s.timer = setTimeout(() => finish(s, `You missed a call from ${from.name}.`), RING_MS + 5000)
      setNote()
      return paint(s)
    }
    if (!s || s.id !== id) return
    if (type === 'handled') return s.ringing && tab !== TAB && finish(s) // answered or refused in another tab
    if (type === 'end') {
      return finish(s,
        s.ringing ? `You missed a call from ${s.from.name}.`
        : reason === 'decline' ? `${s.chat.name} can’t talk right now.`
        : reason === 'busy' ? `${s.chat.name} is already in another call.`
        : 'The call has ended.')
    }
    if (type === 'left') {
      if (tab === TAB) return finish(s, 'You are no longer in this call.')
      s.peers.get(tab)?.pc.close()
      s.peers.delete(tab)
      return paint(s)
    }
    try {
      if (type === 'joined') return void connect(s, tab, person)
      const peer = s.peers.get(tab)
      if (!peer) return
      const { pc, waiting } = peer
      if (description) {
        await pc.setRemoteDescription(description)
        while (waiting.length) await pc.addIceCandidate(waiting.shift())
        if (description.type === 'offer') {
          await pc.setLocalDescription()
          send(s, 'signal', { to: tab, description: pc.localDescription })
        }
      } else if (pc.remoteDescription) await pc.addIceCandidate(candidate)
      else waiting.push(candidate)
    } catch (err) {
      if (s.peers.has(tab)) sputter(s, err) // otherwise they left halfway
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

const PHASES = { calling: 'Calling through the Floo', connecting: 'Stepping into the fire', connected: 'Connected', alone: 'Everyone else has left' }

export function FlooCall({ floo }) {
  const { call, note, answer, hangUp, clearNote } = floo
  const [muted, setMuted] = useState(false)
  useEffect(() => setMuted(false), [call?.local])
  useEffect(() => {
    const timer = note && setTimeout(clearNote, 8000)
    return () => clearTimeout(timer)
  }, [note])

  useEffect(() => {
    if (call?.phase === 'ringing') return play(chosenRingtone())
    if (call?.phase === 'calling') return play('waiting')
  }, [call?.phase])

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
  const inRoom = call.chat.kind === 'room'
  const status =
    ringing ? `${inRoom ? `${call.from.name} is calling the room` : 'is calling you'}${call.video ? ' with video' : ''}`
    : inRoom && call.phase === 'connected' ? `${call.others.length + 1} people in the call`
    : PHASES[call.phase]
  return (
    <section className={`floo${call.video ? ' with-video' : ''}${inRoom ? ' in-room' : ''}`} aria-label={`Floo call with ${call.chat.name}`}>
      <div className="hearths">
        {call.others.map(({ tab, person, remote, connected, lost }) => {
          const seen = remote?.getVideoTracks().length > 0
          return (
            <figure key={tab}>
              {remote && <Stream stream={remote} className={seen ? 'theirs' : 'hidden'} />}
              {inRoom && !seen && <Portrait person={person} />}
              {inRoom && <figcaption>{person.name}{lost ? ', connection lost' : connected ? '' : ', connecting'}</figcaption>}
            </figure>
          )
        })}
        {!ringing && call.local?.getVideoTracks().length > 0 && <Stream stream={call.local} className="ours" muted />}
      </div>
      <div className="floo-who">
        <Portrait person={call.chat} />
        <div role="status">
          <strong>{call.chat.name}</strong>
          <span>{status}</span>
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
