// Each tune is a list of [frequency in Hz, start, length], in seconds, repeated every `every` seconds.
const TUNES = {
  bells: { label: 'Tower bells', wave: 'sine', every: 3, notes: [[523, 0, 1.4], [659, 0.35, 1.4], [784, 0.7, 1.4], [523, 1.05, 1.8]] },
  music: { label: 'Music box', wave: 'triangle', every: 2.4, notes: [[1047, 0, 0.5], [1319, 0.2, 0.5], [1175, 0.4, 0.5], [1568, 0.6, 0.7], [1319, 1, 0.5], [1047, 1.2, 0.8]] },
  owl: { label: 'Owl', wave: 'sine', every: 2.8, notes: [[392, 0, 0.35], [370, 0.5, 0.2], [392, 0.75, 0.9]] },
}
const WAITING = { wave: 'sine', every: 4, notes: [[330, 0, 1.2], [392, 0, 1.2]] }

export const RINGTONES = { ...Object.fromEntries(Object.entries(TUNES).map(([id, tune]) => [id, tune.label])), silent: 'Silent' }
export const chosenRingtone = () => (localStorage.ringtone in RINGTONES ? localStorage.ringtone : 'bells')

// Plays a ringtone, or the sound of waiting for an answer, and returns what stops it.
// Every note is planned ahead, because browsers slow down timers in tabs that are not on screen.
export function play(id, seconds = 45) {
  const tune = id === 'waiting' ? WAITING : TUNES[id]
  if (!tune) return () => {}
  const audio = new AudioContext()
  for (let round = 0; round < seconds; round += tune.every) {
    for (const [frequency, at, length] of tune.notes) {
      const start = audio.currentTime + round + at
      const volume = new GainNode(audio, { gain: 0 })
      volume.gain.setValueAtTime(0, start)
      volume.gain.linearRampToValueAtTime(id === 'waiting' ? 0.05 : 0.2, start + 0.02)
      volume.gain.exponentialRampToValueAtTime(0.0001, start + length)
      const note = new OscillatorNode(audio, { type: tune.wave, frequency })
      note.connect(volume).connect(audio.destination)
      note.start(start)
      note.stop(start + length)
    }
  }
  return () => audio.close()
}
