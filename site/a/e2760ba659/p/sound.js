// Optional sound, made in the browser: engine rumble, thin air, and a low chord that sinks as the hole gets close.
export function makeSound() {
  const A = new (window.AudioContext || window.webkitAudioContext)(), out = A.createGain(); out.gain.value = 0; out.connect(A.destination)
  const len = A.sampleRate * 4, buf = A.createBuffer(1, len, A.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { b = (b + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5 }
  const noise = (type, f, q) => { const s = A.createBufferSource(), k = A.createBiquadFilter(), g = A.createGain(); s.buffer = buf; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(out); s.start(0, Math.random() * 3); return { k, g } }
  const rumble = noise('lowpass', 130, .4), roar = noise('bandpass', 420, .5), air = noise('highpass', 900, .3), hum = noise('lowpass', 60, .8)
  const tones = [55, 82.4, 110.2, 164.6].map((f, i) => { const o = A.createOscillator(), g = A.createGain(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f; g.gain.value = 0; o.connect(g).connect(out); o.start(); return { o, g, f, i } })
  const to = (p, v, s = .15) => p.setTargetAtTime(v, A.currentTime, s)
  return {
    on(v) { if (v) A.resume(); to(out.gain, v ? .8 : 0, .3) },
    set({ fire, night, space, near, gone }) { to(rumble.g.gain, fire * 1.1); to(roar.g.gain, fire * .35); to(air.g.gain, night * .02 + fire * .04); to(hum.g.gain, space * .15 + near * .7); const drop = Math.pow(.42, near) * (gone ? .7 : 1); for (const { o, g, f, i } of tones) { to(o.frequency, f * drop * (1 + i * near * .004), .4); to(g.gain, (space * .035 + near * .07) / (1 + i * .5), .6) } },
  }
}
