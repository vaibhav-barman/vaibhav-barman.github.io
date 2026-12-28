import * as T from '../shared/three.module.min.js'
import { Stage, keys, mix, smooth, clamp, isSmall } from '../shared/stage.js'
import { Post, makeRenderer } from '../shared/post.js'
import { projects } from '../shared/content.js'
import { buildYard, buildSky, buildKites, sunDir } from './yard.js'

const $ = s => document.querySelector(s)
const YANTRA = {
  triagent: ['Unnatamsa Yantra', 'A brass circle that hangs free, so it finds its own level before anyone takes a reading.'],
  twelfthman: ['Ram Yantra', 'A ring of twelve pillars around one pole. The sun’s height and bearing are read from where the shadow lands.'],
  blog: ['Rashivalaya Yantra', 'Twelve small dials, one for each sign of the zodiac, all working side by side.'],
  selfrag: ['Jai Prakash Yantra', 'Two bowls that map the sky. Each is solid where the other is open, so together nothing is missed.'],
  crag: ['Nadi Valaya Yantra', 'A dial with two faces, one for each half of the year. When one goes dark, you read the other.'],
}
const WALLS = ['#b34a38', '#ad4535', '#a74133', '#a03c35', '#973638']
const slot = [...$('main').childNodes].find(n => n.nodeType === 8 && n.data === 'projects')
if (slot) projects.forEach((p, i) => {
  const s = document.createElement('section'), y = YANTRA[p.id]
  s.id = p.id; s.dataset.scene = p.id; s.dataset.wall = WALLS[i]; s.className = 'wall gutter' + (i % 2 ? '' : ' r')
  s.innerHTML = `<div class="txt"><h2>${p.name}</h2><dl class="io"><dt>In</dt><dd>${p.in}</dd><dt>Out</dt><dd>${p.out}</dd></dl><p>${p.text}</p>
    <ul class="nums">${p.nums.map(([b, t]) => `<li><b>${b}</b>${t}</li>`).join('')}</ul>
    <div class="links"><a href="${p.url}">Code on GitHub</a>${p.live ? `<a href="${p.live}">Live demo</a>` : ''}</div>
    <p class="yantra"><b>${y[0]}</b><br>${y[1]}</p></div><div class="win"></div>`
  slot.before(s)
})
slot?.remove()

// Painted walls: each has a cusped window cut out of it, framed in white line work.
const walls = [...document.querySelectorAll('.wall')], NS = 'http://www.w3.org/2000/svg'
walls.forEach((w, i) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<defs><linearGradient id="g${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${w.dataset.wall}"/><stop offset="1" stop-color="${walls[i + 1]?.dataset.wall || '#3b1c4d'}"/></linearGradient></defs><path class="f" fill="url(#g${i})" fill-rule="evenodd"/><g fill="none" stroke="#fff0da" class="l"></g>`; w.prepend(s) })
function arch(x, y, w, h, o = 0) {
  x -= o; y -= o * 1.15; w += o * 2; h += o * 2.15
  const rise = Math.min(w * .62, h * .5), n = 4, cx = x + w / 2, pt = k => { const a = k * Math.PI / 2; return [cx - w / 2 * Math.cos(a) * (1 - .10 * Math.sin(a * 2)), y + rise * (1 - Math.pow(Math.sin(a), .92))] }
  let d = `M${x} ${y + h}V${y + rise}`; const pts = Array.from({ length: n + 1 }, (_, i) => pt(i / n)), L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  for (let i = 1; i <= n; i++) { const r = L(pts[i], pts[i - 1]) * (i === n ? 1.1 : .56); d += `A${r} ${r} 0 0 1 ${pts[i][0]} ${pts[i][1]}` }
  for (let i = n - 1; i >= 0; i--) { const q = [2 * cx - pts[i][0], pts[i][1]], r = L(pts[i], pts[i + 1]) * (i === n - 1 ? 1.1 : .56); d += `A${r} ${r} 0 0 1 ${q[0]} ${q[1]}` }
  return d + `V${y + h}Z`
}
const flower = (x, y, r) => { let d = ''; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), q = r * .34; d += `M${x + c * r * .22} ${y + s * r * .22}Q${x + c * r * .7 - s * q} ${y + s * r * .7 + c * q} ${x + c * r} ${y + s * r}Q${x + c * r * .7 + s * q} ${y + s * r * .7 - c * q} ${x + c * r * .22} ${y + s * r * .22}` } return d + `M${x + r * .15} ${y}A${r * .15} ${r * .15} 0 1 0 ${x - r * .15} ${y}A${r * .15} ${r * .15} 0 1 0 ${x + r * .15} ${y}` }
function paint() {
  walls.forEach((w, i) => {
    const b = w.getBoundingClientRect(), r = w.querySelector('.win').getBoundingClientRect(), W = b.width, H = b.height, s = w.querySelector('svg'), x = r.left - b.left, y = r.top - b.top, small = W < 860, e = small ? 10 : 26, bleed = small ? 14 : W - x - r.width - 2
    s.setAttribute('viewBox', `0 0 ${W} ${H}`)
    let top = 'M0 -1H' + W
    if (!i) { const m = small ? 34 : 54, n = Math.ceil(W / m), q = W / n, h = q * .95; top = `M0 -1`; for (let k = 0; k < n; k++) { const a = k * q; top += `V${-h * .30}C${a + q * .02} ${-h * .75} ${a + q * .34} ${-h * .78} ${a + q * .5} ${-h}C${a + q * .66} ${-h * .78} ${a + q * .98} ${-h * .75} ${a + q} ${-h * .30}` } top += 'V-1' }
    s.querySelector('.f').setAttribute('d', `${top}V${H + 1}H0Z${arch(x, y, r.width, r.height)}`)
    const f = small ? 15 : 24, sp = small ? 30 : 52
    s.querySelector('.l').innerHTML = `<path stroke-width="${small ? 3 : 5}" d="${arch(x, y, r.width, r.height, e * .42)}"/><path stroke-width="1.5" d="${arch(x, y, r.width, r.height, e * .95)}"/><path stroke-width="1.5" d="${flower(x + sp * .9, y + sp * .6, f)}${flower(x + r.width - sp * .9, y + sp * .6, f)}"/>` + (i ? '' : `<path stroke-width="1.5" d="M0 14H${W}M0 20H${W}"/>`) + `<path stroke-width="1.5" opacity=".55" d="M0 ${H - 8}H${W}"/>`
  })
}
window.__arch = arch; window.__flower = flower
paint(); addEventListener('resize', paint); document.fonts.ready.then(paint); addEventListener('load', paint)

const canvas = $('#sky'), renderer = makeRenderer(canvas), D = Math.PI / 180
if (renderer) await start()

async function start() {
  const small = isSmall()
  await Promise.race([Promise.all([document.fonts.load('60px Rozha', '१२'), document.fonts.load('60px Rozha', 'Va'), document.fonts.load('600 60px Anek')]), new Promise(r => setTimeout(r, 2500))])
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap
  const post = new Post(renderer, { samples: small ? 2 : 4, levels: 5 }), scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1, .5, 1400)
  const sky = buildSky(); scene.add(sky.mesh); scene.fog = new T.FogExp2('#d9c4b0', .0015); scene.background = new T.Color('#9cc4e0')
  const yard = buildYard([['LangGraph', 'LangChain', 'MCP', 'FastMCP', 'Ollama', 'Claude Code', 'Python', 'FastAPI', 'Pydantic'], ['Qdrant', 'Pinecone', 'ChromaDB', 'FAISS', 'Redis', 'PostgreSQL', 'DeepEval'], ['Gemini', 'OpenAI', 'Anthropic', 'Groq', 'LangSmith'], ['AWS', 'Docker', 'Nginx', 'LiveKit']]); scene.add(yard.group)
  const kites = buildKites(small ? 16 : 28); scene.add(kites.mesh)
  // Hills and rooftops beyond the walls
  { const c = document.createElement('canvas'); c.width = 4096; c.height = 256; const x = c.getContext('2d'); const R = i => (Math.sin(i * 77.7) * 9999) % 1 * .5 + .5
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, 256); for (let i = 0; i <= 4096; i += 8) { const a = i / 4096 * Math.PI * 2; x.lineTo(i, 150 - 44 * Math.sin(a * 2 + 1) - 26 * Math.sin(a * 5 + 2) - 9 * Math.sin(a * 13)) } x.lineTo(4096, 256); x.fill()
    const hills = new T.CanvasTexture(c), c2 = document.createElement('canvas'); c2.width = 4096; c2.height = 256; const y = c2.getContext('2d'); y.fillStyle = '#fff'
    for (let i = 0, px = 0; px < 4096; i++) { const w = 26 + R(i) * 74, h = 44 + R(i + 50) * 66; y.fillRect(px, 256 - h, w + 1, h); if (R(i + 9) > .58) { const q = w * .24; y.beginPath(); y.ellipse(px + w / 2, 256 - h, q, q * 1.15, 0, Math.PI, 0); y.fill(); y.fillRect(px + w / 2 - 1.5, 256 - h - q * 1.7, 3, q) } px += w } const town = new T.CanvasTexture(c2)
    for (const [t, r, h, y0, n] of [[hills, 860, 190, 44, 'h'], [town, 760, 66, 24, 't']]) { t.wrapS = T.RepeatWrapping; const m = new T.MeshBasicMaterial({ alphaMap: t, transparent: true, side: T.BackSide, depthWrite: false, fog: false }), q = new T.Mesh(new T.CylinderGeometry(r, r, h, 90, 1, true), m); q.position.y = y0; q.renderOrder = -5; q.name = n; scene.add(q) } }
  const hill = scene.getObjectByName('h').material, town = scene.getObjectByName('t').material

  const sun = new T.DirectionalLight('#fff', 3), hemi = new T.HemisphereLight('#9cc4f0', '#e0a27c', 1), fill = new T.DirectionalLight('#8fb4ea', .3)
  sun.castShadow = true; sun.shadow.mapSize.set(small ? 2048 : 4096, small ? 2048 : 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; sun.shadow.radius = 2.2; scene.add(sun, sun.target, hemi, fill)
  { const pm = new T.PMREMGenerator(renderer), s = new T.Scene(), g = new T.SphereGeometry(10, 32, 24), p = g.attributes.position, k = []; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10, c = y < 0 ? new T.Color('#b06a48').lerp(new T.Color('#e7b48e'), 1 + y) : new T.Color('#f4e3c4').lerp(new T.Color('#4f8ad6'), Math.min(1, y * 2.2)); k.push(c.r, c.g, c.b) } g.setAttribute('color', new T.Float32BufferAttribute(k, 3)); s.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }))); const h = new T.Mesh(new T.SphereGeometry(1.6, 16, 12), new T.MeshBasicMaterial({ color: new T.Color(30, 26, 18) })); h.position.set(-5, 6, 5); s.add(h); scene.environment = pm.fromScene(s, .02).texture }

  // at: what the window frames; hr: solar time.
  const wide = [
    { x: 0, y: 13.5, z: 0, az: 38, el: 8, d: 84, hr: 9.3, half: 66, trail: 0 },
    { x: -10.2, y: 5.4, z: -3.6, az: 37, el: 25, d: 27, hr: 9.05, half: 40, trail: 0 },
    { x: 62, y: 6.6, z: 26, az: 24, el: 5, d: 34, hr: 9.9, half: 30, trail: 0 },
    { x: -66, y: 3.4, z: 22, az: 28, el: 27, d: 40, hr: 10.9, half: 30, trail: 0 },
    { x: -58, y: 3, z: -40, az: 38, el: 25, d: 62, hr: 13.4, half: 40, trail: 0 },
    { x: 56, y: -1.4, z: -34, az: 74, el: 45, d: 47, hr: 13.4, half: 32, trail: 0 },
    { x: 14, y: 6.4, z: 62, az: 28, el: 8, d: 33, hr: 14.6, half: 30, trail: 0 },
    { x: 0, y: 15, z: 0, az: -40, el: 12, d: 128, hr: 16.75, half: 96, trail: 0 },
    { x: -24, y: 7, z: 58, az: -16, el: 3, d: 27, hr: 16.6, half: 34, trail: .0 },
    { x: 0, y: 17.2, z: 0, az: 4, el: -14, d: 52, hr: 20.5, half: 60, trail: 1 },
  ]
  window.__k = wide
  const track = keys(wide), wins = [...document.querySelectorAll('.win')]
  const st0 = { hr: null, dec: -10 * D, drag: 0, live: false, intro: 0 }, elT = $('#time'), note = $('#note')
  const solar = () => { const d = new Date(), utc = d.getTime() + d.getTimezoneOffset() * 6e4, ist = new Date(utc + 19800000), n = Math.floor((Date.UTC(ist.getFullYear(), ist.getMonth(), ist.getDate()) - Date.UTC(ist.getFullYear(), 0, 0)) / 864e5), B = 2 * Math.PI * (n - 81) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), c = ist.getHours() + ist.getMinutes() / 60 + ist.getSeconds() / 3600; return { clock: c, hr: c + ((75.82 - 82.5) * 4 + eot) / 60, dec: 23.44 * D * Math.sin(2 * Math.PI * (n - 81) / 365) } }
  const fmt = (h, c24) => { h = ((h % 24) + 24) % 24; const m = Math.floor(h * 60 + .5); return `${c24 ? String(Math.floor(m / 60) % 24).padStart(2, '0') : (Math.floor(m / 60) % 12 || 12)}:${String(m % 60).padStart(2, '0')}` }

  const stage = window.__stage = new Stage({
    canvas, stack: 860, maxDpr: 1.5, startScale: .95,
    resize(w, h) { renderer.setSize(w, h, false); post.resize(w, h); cam.aspect = w / h },
    render(st) {
      const s = st.s, t = st.t, k = track(s), P = st.portrait
      // Centre the subject in its window; the hero and the night use the open sky.
      const f = i => { if (i <= 0) return [P ? .1 : .30, P ? -.02 : -.12, 1]; if (i >= wide.length - 1) return [0, P ? .10 : -.02, 1]; const r = wins[i - 1].getBoundingClientRect(); return [(r.left + r.width / 2) / innerWidth * 2 - 1, P ? (1 - (.09 + .28) * 2) : 0, Math.min(1.9, Math.max(1, (innerHeight * .82) / Math.min(r.height, r.width * 1.25)))] }
      const i = Math.floor(s), a = f(i), b = f(Math.min(wide.length - 1, i + 1)), e = smooth(0, 1, s - i), [sx, sy, zoom] = [0, 1, 2].map(j => mix(a[j], b[j], e))
      const heroK = 1 - smooth(0, .8, s)
      let hr = k.hr + .07 * Math.sin(t * .1), dec = st0.dec
      if (!st.still && !st.filming) st0.intro = Math.min(1, st0.intro + st.dt / 5.5); else st0.intro = 1
      const it = 1 - Math.pow(1 - st0.intro, 3)
      if (st0.live) { const q = solar(); st0.nowHr = q.hr; hr = mix(hr, q.hr, heroK * st0.liveK); dec = mix(dec, q.dec, heroK * st0.liveK); st0.liveK = Math.min(1, st0.liveK + st.dt * .8) }
      else hr = mix(hr, mix(6.6, hr, it), heroK)
      hr += st0.drag * heroK
      if (!st0.on && !st0.live) st0.drag *= Math.pow(.55, st.dt)

      const S = sunDir(hr, dec), alt = Math.asin(S.y) / D, day = smooth(-1, 13, alt), dusk = smooth(-15, -2.5, alt), low = 1 - smooth(4, 30, alt)
      sky.u.t.value = t; sky.u.sun.value.copy(S); sky.u.day.value = day; sky.u.dusk.value = dusk; sky.u.trail.value = Math.max(k.trail * smooth(8.2, 9, s), 1 - smooth(-14, -5, alt))
      const warm = new T.Color('#fff0d6').lerp(new T.Color('#ff9a52'), Math.pow(low, 1.4))
      sun.color.copy(warm); sun.intensity = 4.0 * smooth(-1.5, 9, alt) * mix(1, .85, low); sun.target.position.set(k.x, 0, k.z); sun.position.copy(S).multiplyScalar(190).add(sun.target.position); renderer.shadowMap.autoUpdate = alt > -1.5 /* below the horizon the light is simply at zero: hiding it would rebuild every material */
      const c = sun.shadow.camera, h = k.half * (P ? .9 : 1); c.left = c.bottom = -h; c.right = c.top = h; c.near = 40; c.far = 380; c.updateProjectionMatrix()
      hemi.color.set('#8db9f2').lerp(new T.Color('#3a3a86'), 1 - day); hemi.groundColor.set('#e39a70').lerp(new T.Color('#3a2050'), 1 - day); hemi.intensity = mix(mix(.55, .95, dusk), 1.12, day)
      fill.position.copy(S).multiplyScalar(-1); fill.position.y = Math.abs(fill.position.y) + .5; fill.intensity = .34 * day + .25 * (1 - day)
      if (sky.u.trail.value > .5) { fill.color.set('#8fa6ff'); fill.intensity = .55; fill.position.set(.6, .7, 1) } else fill.color.set('#8fb4ea')
      scene.environmentIntensity = mix(.12, .5, day)
      const haze = new T.Color('#d3dbe0').lerp(new T.Color('#c4668a'), (1 - day) * dusk).lerp(new T.Color('#141540'), 1 - Math.max(day, dusk)); scene.fog.color.copy(haze); scene.background.copy(haze)
      hill.color.set('#9db4cf').lerp(new T.Color('#5c4486'), 1 - day).lerp(new T.Color('#0c0d2c'), 1 - Math.max(day, dusk)); town.color.set('#d79a80').lerp(new T.Color('#4a2d62'), 1 - day).lerp(new T.Color('#0a0a22'), 1 - Math.max(day, dusk))
      kites.u.t.value = t; kites.u.lit.value = Math.max(day * 1.0, dusk * .6 * smooth(-8, 0, alt)); kites.mesh.visible = kites.u.lit.value > .02; kites.u.cen.value.set(-40, 0, -70)
      yard.at.ring.ring.rotation.y = .5 + Math.sin(t * .22) * .5; yard.at.raj.disc.rotation.y = Math.sin(t * .3) * .10

      const px = st.still ? 0 : st.pointer.x, py = st.still ? 0 : st.pointer.y, az = (k.az + px * 4 + Math.sin(t * .07) * 1.5) * D, el = (k.el + py * 1.6) * D, d = k.d * zoom * (P ? (s > 8.5 ? 1.05 : s < .5 ? 1.5 : 1.02) : 1)
      cam.position.set(k.x + Math.sin(az) * Math.cos(el) * d, Math.max(1.4, k.y + Math.sin(el) * d), k.z + Math.cos(az) * Math.cos(el) * d); cam.lookAt(k.x, k.y, k.z)
      cam.fov = 34; cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] = -sx; cam.projectionMatrix.elements[9] = -sy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      post.render(scene, cam, { bloom: mix(.42, .16, day), knee: 1.5, exposure: mix(mix(1.25, .92, dusk), .74, day), t, sat: 1.0, scrim: s > 6 ? [.5, P ? .34 : .28, P ? .6 : .5, .62 * smooth(8.4, 9, s)] : [P ? .5 : .16, .2, P ? .6 : .46, .42 * heroK * day], scrimK: P ? [.4, 1.3] : s > 6 ? [1, 1.1] : [1, 1], scrimC: s > 6 ? [.035, .03, .15] : [.30, .11, .07] })

      if (s < .9) { const v = st0.live ? solar().clock : hr; elT.textContent = fmt(v, st0.live); if (st0.live) { const q = solar(); note.textContent = Math.asin(sunDir(q.hr, q.dec).y) / D > -.8 ? 'in Jaipur right now. The shadow agrees.' : 'in Jaipur right now. The sun is down.' } }
      document.body.classList.toggle('away', s > .5)
    },
  })
  const top = $('#top')
  top.addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; st0.on = true; st0.px = e.clientX; if (st0.live) { st0.live = false; st0.drag = 0 } note.textContent = 'by the dial. Drag to move the sun.'; if (e.pointerType === 'mouse') { e.preventDefault(); top.setPointerCapture(e.pointerId) } })
  top.addEventListener('pointermove', e => { if (!st0.on) return; st0.drag = clamp(st0.drag + (e.clientX - st0.px) / innerWidth * 9, -8.4, 7); st0.px = e.clientX; if (stage.still) stage.once() })
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) top.addEventListener(n, () => { st0.on = false })
  $('#now').addEventListener('click', () => { st0.live = true; st0.liveK = 0; st0.drag = 0; if (stage.still) { st0.liveK = 1; stage.once() } })
  window.__set = st0
  stage.start(); window.__ready = true
}
