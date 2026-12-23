type Cue = 'tap' | 'deal' | 'reveal' | 'vote' | 'guess' | 'victory' | 'turn' | 'tick' | 'clue'

let context: AudioContext | undefined
let output: GainNode | undefined
let paper: AudioBuffer | undefined
let muted = false
try {
  muted = localStorage.getItem('mute') === 'yes'
} catch {
  // Le son reste réglable si le navigateur bloque le stockage.
}

export function setMuted(value: boolean) {
  muted = value
  if (muted && output) {
    // Couper aussi les notes programmées, même en cas de réactivation immédiate.
    const previous = output
    output = undefined
    previous.gain.setTargetAtTime(0, previous.context.currentTime, 0.003)
    window.setTimeout(() => previous.disconnect(), 25)
  }
  try {
    localStorage.setItem('mute', muted ? 'yes' : 'no')
  } catch {
    // La préférence ne sera conservée que pour cet onglet.
  }
}

export async function sound(cue: Cue) {
  if (muted || typeof window === 'undefined' || !window.AudioContext || document.hidden) return
  try {
    const ctx = (context ??= new AudioContext())
    if (!output) {
      output = ctx.createGain()
      output.connect(ctx.destination)
    }
    const bus = output
    if (ctx.state !== 'running') {
      const request = performance.now()
      await ctx.resume()
      // Sur mobile, une autorisation tardive ne doit pas rejouer les anciens effets.
      if (output !== bus || document.hidden || performance.now() - request > 300) return
    }
    play(ctx, bus, cue)
  } catch {
    // Une interruption audio ne doit pas empêcher la partie de continuer.
  }
}

function play(ctx: AudioContext, bus: GainNode, cue: Cue) {
  const now = ctx.currentTime + 0.005
  function envelope(at: number, duration: number, volume: number, attack = 0.005) {
    const amp = ctx.createGain()
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(volume, at + attack)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    amp.connect(bus)
    return amp
  }
  function note(delay: number, hz: number, length: number, volume: number, endHz = hz) {
    const at = now + delay
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(hz, at)
    osc.frequency.exponentialRampToValueAtTime(endHz, at + length * 0.45)
    osc.connect(envelope(at, length, volume))
    osc.start(at)
    osc.stop(at + length)
  }
  // Résonance de bois avec une harmonique courte, comme une lame de marimba.
  function pluck(delay: number, hz: number, length: number) {
    note(delay, hz, length, 0.064)
    note(delay, hz * 3.99, length * 0.24, 0.009)
  }
  function slide(delay: number) {
    if (!paper) {
      paper = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.115), ctx.sampleRate)
      const samples = paper.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    const at = now + delay
    const source = ctx.createBufferSource()
    source.buffer = paper
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(2100, at)
    filter.frequency.exponentialRampToValueAtTime(570, at + 0.09)
    source.connect(filter).connect(envelope(at, paper.duration, 0.08, 0.026))
    source.start(at)
  }

  switch (cue) {
    case 'tap':
      note(0, 620, 0.09, 0.044, 340)
      break
    case 'deal':
      for (const delay of [0, 0.095, 0.19]) {
        slide(delay)
        note(delay + 0.045, 235, 0.1, 0.048, 172)
      }
      break
    case 'reveal':
      slide(0)
      pluck(0.05, 392, 0.35)
      pluck(0.14, 622, 0.53)
      break
    case 'vote':
      pluck(0, 294, 0.25)
      pluck(0.13, 220, 0.42)
      break
    case 'guess':
      pluck(0, 392, 0.32)
      pluck(0.14, 370, 0.32)
      pluck(0.28, 294, 0.56)
      break
    case 'victory':
      ;[392, 494, 587, 784].forEach((hz, i) => pluck(i * 0.105, hz, 0.55))
      note(0.315, 196, 0.62, 0.068)
      break
    case 'turn':
      pluck(0, 440, 0.21)
      pluck(0.08, 587, 0.32)
      break
    case 'tick':
      note(0, 990, 0.055, 0.027, 840)
      break
    case 'clue':
      note(0, 355, 0.14, 0.046, 620)
      break
  }
}
