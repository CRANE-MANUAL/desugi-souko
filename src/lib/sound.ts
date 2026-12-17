// Tiny WebAudio synth for coin / slot sounds. No audio files needed.
let ctx: AudioContext | null = null
let muted = false
export function setMuted(m: boolean) { muted = m }
export function isMuted() { return muted }

function ac(): AudioContext | null {
  if (muted) return null
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.08, when = 0) {
  const c = ac(); if (!c) return
  const t = c.currentTime + when
  const o = c.createOscillator(); const g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, t)
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur)
}

export const sfx = {
  drop() { tone(1200 + Math.random() * 600, 0.07, 'triangle', 0.05) },
  clink() { tone(2400 + Math.random() * 1200, 0.05, 'square', 0.02) },
  payout() { tone(1568, 0.09, 'triangle', 0.06); tone(2093, 0.12, 'triangle', 0.06, 0.06) },
  checker() { tone(880, 0.1, 'sine', 0.08); tone(1318, 0.14, 'sine', 0.08, 0.08) },
  spin() { for (let i = 0; i < 6; i++) tone(600 + i * 120, 0.06, 'square', 0.03, i * 0.09) },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.09, i * 0.09)) },
  jackpot() { [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, i * 0.11)) },
  click() { tone(700, 0.05, 'sine', 0.05) },
}
