import { Stage, keys, mix, smooth, clamp, isSmall } from '../shared/stage.js'
import { createGL, program, use, target, into, tri, canvasTexture, Bloom } from '../shared/gl.js'
import { projects } from '../shared/content.js'
import { TRACE, FINAL } from './shader.js'

const $ = (s, r = document) => r.querySelector(s)

// Project sections sit between "about" and the crossing.
const slot = [...document.body.querySelector('main').childNodes].find(n => n.nodeType === 8 && n.data === 'projects')
if (slot) projects.forEach((p, i) => {
  const s = document.createElement('section')
  s.id = p.id; s.dataset.scene = p.id; s.className = 'gutter' + (i % 2 ? ' r' : '')
  s.innerHTML = `<div><h2>${p.name}</h2>
    <dl class="io"><dt>in</dt><dd>${p.in}</dd><dt>out</dt><dd>${p.out}</dd></dl>
    <p>${p.text}</p>
    <ul class="nums">${p.nums.map(([b, t]) => `<li><b>${b}</b>${t}</li>`).join('')}</ul>
    <div class="links"><a href="${p.url}">Code on GitHub</a>${p.live ? `<a href="${p.live}">Live demo</a>` : ''}</div></div>`
  slot.before(s)
})
slot?.remove()

// The bridge as a map: rings of Flamm's paraboloid, one per section, black hole on top.
const NAMES = ['Top', 'The idea', 'Triagent', 'TwelfthMan', 'Blog Writing Agent', 'Self-RAG', 'Corrective RAG', 'The crossing', 'Experience', 'Toolkit', 'Contact']
const els = [...document.querySelectorAll('[data-scene]')]
const Z = [-150, -116, -88, -65, -46, -30, -15, 0, 34, 84, 150]
const R = z => 5 + 30 * Math.pow(Math.abs(z) / 150, 1.75) + Math.abs(z) * 0.012
{
  const side = sg => 'M' + Array.from({ length: 61 }, (_, i) => { const z = -150 + i * 5; return `${(37 + sg * R(z)).toFixed(1)} ${(165 + z).toFixed(1)}` }).join('L')
  $('.map').innerHTML = `<svg viewBox="0 0 74 330"><path class="ln" d="${side(-1)}"/><path class="ln" d="${side(1)}"/>` +
    els.map((e, i) => { const r = R(Z[i]), y = 165 + Z[i]; return `<a href="#${e.id}" aria-label="${NAMES[i]}"><rect class="hit" x="-6" y="${y - 9}" width="86" height="18"/><ellipse class="ln" cx="37" cy="${y}" rx="${r}" ry="${r * 0.22}"/><text x="-8" y="${y + 5}">${NAMES[i]}</text></a>` }).join('') +
    `<circle class="dot" r="4" cx="37" cy="15"/></svg>`
}
const links = [...document.querySelectorAll('.map a')], dot = $('.map .dot'), says = [...document.querySelectorAll('.say')]

const canvas = $('#sky'), gl = createGL(canvas)
if (gl) await start()

async function start() {
  await Promise.race([document.fonts.load('200px "CM Serif"'), new Promise(r => setTimeout(r, 2500))])
  const small = isSmall()
  const trace = program(gl, TRACE, null, `#define STEPS ${small ? 74 : 92}\n`)
  const final = program(gl, FINAL)
  const bloom = new Bloom(gl, 6)
  const name = canvasTexture(gl, 2048, 1024, (c, w, h) => {
    c.fillStyle = '#fff'; c.textBaseline = 'alphabetic'; c.font = '470px "CM Serif", Georgia, serif'
    c.letterSpacing = '-14px'
    const a = c.measureText('Vaibhav').width, b = c.measureText('Barman').width, k = Math.min(1, (w - 60) / Math.max(a, b))
    c.scale(k, 1); c.fillText('Vaibhav', 20, 430); c.fillText('Barman', 20, 880)
  })
  let scene

  // l: distance (negative is the far side). hx, hy: where the mouth sits on screen.
  // sc: the calm area behind the words (x, y, width, strength).
  const wide = [
    { l: 6.6, hx: .64, hy: .05, inc: 80, roll: -16, yaw: 0, name: 1, veil: .05, gain: 1.5, r1: 5.2, grid: 0, sc: [.14, -.06, .3, .55] },
    { l: 5.4, hx: -.58, hy: .04, inc: 83, roll: 14, yaw: 1.25, name: 0, veil: .08, gain: 1.3, r1: 5.0, grid: 0, sc: [.78, .46, .52, .7] },
    { l: 5.0, hx: .60, hy: .02, inc: 74, roll: 24, yaw: 1.7, name: 0, veil: .1, gain: 1.15, r1: 4.6, grid: 0, sc: [.2, .5, .56, .86] },
    { l: 4.1, hx: -.68, hy: .08, inc: 85, roll: -10, yaw: 2.2, name: 0, veil: .13, gain: 1.15, r1: 4.5, grid: 0, sc: [.78, .5, .56, .86] },
    { l: 4.8, hx: .58, hy: -.26, inc: 42, roll: 8, yaw: 2.7, name: 0, veil: .16, gain: 1.0, r1: 4.5, grid: 0, sc: [.2, .5, .54, .84] },
    { l: 3.7, hx: -.72, hy: -.05, inc: 76, roll: -34, yaw: 3.2, name: 0, veil: .2, gain: 1.0, r1: 4.2, grid: 0, sc: [.78, .5, .56, .86] },
    { l: 3.3, hx: .72, hy: .04, inc: 82, roll: 58, yaw: 3.7, name: 0, veil: .3, gain: .95, r1: 3.9, grid: 0, sc: [.2, .5, .58, .9] },
    { l: 2.4, hx: 0, hy: 0, inc: 78, roll: 90, yaw: 4.2, name: 0, veil: .5, gain: .9, r1: 3.8, grid: 0, sc: [.5, .5, .5, 0] },
    { l: -6.4, hx: .62, hy: .03, inc: 82, roll: 16, yaw: 0, name: 0, veil: 1, gain: 1, r1: 5.0, grid: 0, sc: [.22, .5, .56, .86] },
    { l: -5.8, hx: -.66, hy: .02, inc: 72, roll: -24, yaw: 0, name: 0, veil: 1, gain: 1, r1: 4.8, grid: 0, sc: [.76, .5, .58, .9] },
    { l: -8.4, hx: 0, hy: .30, inc: 86, roll: -5, yaw: 0, name: 0, veil: 1, gain: 1, r1: 6.4, grid: 0, sc: [.5, .17, .56, .82] },
  ]
  const tall = wide.map((k, i) => ({ ...k, l: k.l * (i > 7 ? 1.5 : 1.45), hx: i === 7 ? 0 : k.hx * .12, hy: i === 7 ? 0 : i ? .3 : .34, roll: k.roll * .8, sc: [.5, i === 0 ? .0 : .16, i === 0 ? .3 : .52, i === 7 ? 0 : i ? .88 : .6] }))
  const track = { wide: keys(wide), tall: keys(tall) }
  const norm = v => { const n = Math.hypot(...v); return v.map(x => x / n) }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const rad = Math.PI / 180, X = 7
  let current = -1

  // The hole can be dragged across the name; it drifts back when released.
  const drag = { x: 0, y: 0, vx: 0, vy: 0, on: false }, top = $('#top')
  const hold = dt => { if (drag.on) return; for (const a of ['x', 'y']) { drag['v' + a] += (-drag[a] * 5 - drag['v' + a] * 2.6) * dt; drag[a] += drag['v' + a] * dt } }
  top.addEventListener('pointerdown', e => {
    if (e.target.closest('a') || (e.pointerType !== 'mouse' && e.clientY > innerHeight * .8)) return
    drag.on = true; drag.px = e.clientX; drag.py = e.clientY; top.classList.add('dragging')
    if (e.pointerType === 'mouse') { e.preventDefault(); top.setPointerCapture(e.pointerId) }
  })
  top.addEventListener('pointermove', e => {
    if (!drag.on) return
    const f = 2 * (stage.portrait ? .72 : .6) / innerHeight
    drag.x += (e.clientX - drag.px) * f; drag.y += (drag.py - e.clientY) * f; drag.px = e.clientX; drag.py = e.clientY
    if (stage.still) stage.once()
  })
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) top.addEventListener(n, () => { drag.on = false; drag.vx = drag.vy = 0; top.classList.remove('dragging') })
  window.__drag = drag

  const stage = window.__stage = new Stage({
    canvas, maxDpr: 1.25, startScale: 0.9,
    resize(w, h) { scene?.free(); scene = target(gl, w, h); bloom.resize(w, h) },
    render(st) {
      const k = track[st.portrait ? 'tall' : 'wide'](st.s), fov = st.portrait ? .72 : .6
      let { l, hx, hy } = k
      let past = st.s > X ? 1 : 0
      const q = st.hold('crossing')
      const near = 2.4 * (st.portrait ? 1.45 : 1), run = q < .5 ? mix(near, 0, 1 - Math.pow(1 - q * 2, 1.5)) : mix(0, -2.6, Math.pow(q * 2 - 1, 1.5))
      if (st.s > X - 1e-3 && st.s < X + 1e-3) { l = run; past = 0; k.veil = mix(.5, 1.6, smooth(0, .45, q)); k.gain *= 1 - .4 * smooth(.2, .5, q); k.grid = .5 * smooth(0, .1, q) * (1 - smooth(.55, .7, q)) }
      // After the crossing the camera turns around to face the white hole.
      let yaw, pitch = Math.atan(hy * fov / .6)
      const u = st.s - X
      if (u > 0) {
        const f = clamp(u), e = f * f * (3 - 2 * f), to = track[st.portrait ? 'tall' : 'wide'](Math.max(X + 1, st.s))
        l = u < 1 ? mix(-2.6, to.l, e) : to.l
        yaw = u < 1 ? mix(0, Math.PI - Math.atan(to.hx), Math.min(1, e * 1.0)) : Math.PI - Math.atan(to.hx)
        pitch = u < 1 ? mix(0, Math.atan(to.hy), e) : Math.atan(to.hy)
      } else { yaw = -Math.atan(hx); pitch = -pitch }
      hold(st.dt || .016)
      if (u <= 0) { yaw -= drag.x * (1 - st.s); pitch -= drag.y * (1 - st.s) }
      const par = st.still ? 0 : (st.s < .5 ? .09 : .05) * (1 - smooth(.6, .0, Math.abs(l)))
      yaw += st.pointer.x * par * (u > 0 ? -1 : 1); pitch += st.pointer.y * par * (u > 0 ? -1 : 1)
      yaw += Math.sin(st.t * .13) * .012; pitch += Math.cos(st.t * .17) * .010
      const E = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]
      const up = norm([-E[1] * E[0], 1 - E[1] * E[1], -E[1] * E[2]]), rt = cross(up, E)
      const inc = (k.inc + Math.sin(st.t * .11) * 1.2) * rad, ro = k.roll * rad
      const N = norm([0, 1, 2].map(i => Math.cos(inc) * E[i] + Math.sin(inc) * (Math.cos(ro) * up[i] + Math.sin(ro) * rt[i])))
      const cy = Math.cos(k.yaw), sy = Math.sin(k.yaw)
      const asp = st.aspect, bw = st.portrait ? Math.min(.34, asp * fov * .68) : Math.min(.53, asp * fov * .6), box = st.portrait ? [asp * fov * .15, .03, bw, bw / 2] : [-asp * fov * .885 + bw + .15, .07, bw, bw / 2]
      gl.disable(gl.BLEND)
      into(gl, scene)
      use(gl, trace, { uRes: [scene.w, scene.h], uT: st.t, uL: l, uFov: fov, uE: E, uN: N, uSky: [cy, 0, -sy, 0, 1, 0, sy, 0, cy], uVeil: k.veil, uGain: k.gain, uR1: k.r1, uInk: 1, uNameOn: clamp(1 - st.s * 1.15), uBox: box, uGrid: u > 0 ? 0 : k.grid, uName: name })
      tri(gl)
      const white = l < 0 ? 1 : smooth(1.2, 0, l)
      const b = bloom.run(scene, mix(.75, 1.4, white), .8)
      into(gl, null, st.w, st.h)
      use(gl, final, { a: scene, b, uRes: [st.w, st.h], uBloom: mix(.34, .05, white), uT: st.t, uWhite: 1, uPaper: l < 0 ? 1 : 0, uBar: 58 / innerHeight, uBarK: smooth(.1, .6, Math.abs(st.s - X)), uScrim: st.s === X ? [.5, .5, .5, 0] : k.sc, uScrimK: st.portrait ? [.3, 1] : [1, .62] })
      tri(gl)

      // Page chrome that follows the flight.
      const i = Math.round(st.s)
      if (i !== current) { current = i; links.forEach((a, j) => j === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); document.body.classList.toggle('away', i > 0) }
      const a = Math.floor(st.s), z = st.s === X ? mix(-15, 34, q) * .9 : mix(Z[a], Z[Math.min(Z.length - 1, a + 1)], st.s - a)
      dot.setAttribute('cy', 165 + z)
      if (Math.abs(st.s - X) < 1) says.forEach(e => { const A = +e.dataset.a, B = +e.dataset.b; e.style.opacity = smooth(A - .05, A + .02, q) * (1 - smooth(B, B + .06, q)) })
    },
  })
  stage.start()
}
