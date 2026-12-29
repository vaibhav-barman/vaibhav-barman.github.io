// The launch vehicle, its tower and the satellite, all built in code.
import * as T from '../shared/three.module.min.js'
import { makePlume } from './world.js'

const TAU = Math.PI * 2
const std = (color, rough = .5, metal = 0, extra = {}) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra })
const lathe = (pts, m, seg = 72) => new T.Mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg), m)
const cyl = (r, h, m, y = 0, r2 = r, seg = 72, open = true) => { const c = new T.Mesh(new T.CylinderGeometry(r2, r, h, seg, 1, open), m); c.position.y = y + h / 2; return c }
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(77)

function canvas(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping
  return t
}

// Painted skin: panel seams, rivets, streaks, a roll pattern and lettering.
function skin({ w = 1024, h = 2048, len, bands = [], text, flag, base = '#eceef0', seams = 1 }) {
  const paint = canvas(w, h, (c, W, H) => {
    c.fillStyle = base; c.fillRect(0, 0, W, H)
    const Y = y => H - y / len * H
    for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(${rnd() < .5 ? '60,62,70' : '255,255,255'},${.012 + rnd() * .03})`; const x = rnd() * W, y = rnd() * H; c.fillRect(x, y, 1 + rnd() * 5, 40 + rnd() * 380) }
    for (const b of bands) { c.fillStyle = b.c; if (b.q) for (let i = 0; i < b.q; i++) { if (i % 2 === (b.o || 0)) c.fillRect(i * W / b.q, Y(b.y1), W / b.q + 1, Y(b.y0) - Y(b.y1)) } else c.fillRect(0, Y(b.y1), W, Y(b.y0) - Y(b.y1)) }
    c.strokeStyle = 'rgba(30,34,44,.30)'; c.lineWidth = 2
    for (let y = seams; y < len; y += seams) { c.beginPath(); c.moveTo(0, Y(y)); c.lineTo(W, Y(y)); c.stroke() }
    c.strokeStyle = 'rgba(30,34,44,.16)'
    for (let x = 0; x < 12; x++) for (let y = 0; y < len; y += seams) { const o = (Math.round(y / seams) % 2) * W / 24; c.beginPath(); c.moveTo(x * W / 12 + o, Y(y)); c.lineTo(x * W / 12 + o, Y(y + seams)); c.stroke() }
    if (text) { c.save(); c.translate(W * text.u, Y(text.y)); c.rotate(-Math.PI / 2); c.fillStyle = text.c || '#14161c'; c.font = `800 ${text.size / len * H}px Saira`; c.fontStretch = 'condensed'; c.textBaseline = 'middle'; c.letterSpacing = (text.ls || 0) + 'px'; const k = text.fit ? text.fit / len * H / c.measureText(text.s).width : 1; c.scale(k, (W / (TAU * text.r)) / (H / len)); c.fillText(text.s, 0, 0); c.restore() }
    if (flag) {
      const px = W / (TAU * flag.r), py = H / len, fw = flag.w * px, fh = flag.w / 1.5 * py, x = W * flag.u - fw / 2, y = Y(flag.y)
      ;['#FF671F', '#FFFFFF', '#046A38'].forEach((k, i) => { c.fillStyle = k; c.fillRect(x, y + i * fh / 3, fw, fh / 3 + .5) })
      c.save(); c.translate(x + fw / 2, y + fh / 2); c.scale(px / py, 1); c.strokeStyle = '#06038D'; c.lineWidth = fh * .018; c.beginPath(); c.arc(0, 0, fh * .135, 0, TAU); c.stroke()
      for (let i = 0; i < 24; i++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(i * TAU / 24) * fh * .135, Math.sin(i * TAU / 24) * fh * .135); c.lineWidth = fh * .006; c.stroke() } c.restore()
    }
    const g = c.createLinearGradient(0, Y(0), 0, Y(Math.min(2.4, len * .3))); g.addColorStop(0, 'rgba(34,26,22,.55)'); g.addColorStop(1, 'rgba(34,26,22,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H)
  })
  const bump = canvas(w / 2, h / 2, (c, W, H) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, W, H); const Y = y => H - y / len * H
    c.strokeStyle = '#3a3a3a'; c.lineWidth = 2
    for (let y = seams; y < len; y += seams) { c.beginPath(); c.moveTo(0, Y(y)); c.lineTo(W, Y(y)); c.stroke(); c.fillStyle = '#c4c4c4'; for (let x = 0; x < W; x += 9) c.fillRect(x, Y(y) - 6, 2, 2) }
  }, false)
  return { map: paint, bumpMap: bump, bumpScale: 1.4 }
}

function nozzle(r, h, hot = '#ff7a30') {
  const g = new T.Group(), pts = []
  for (let i = 0; i <= 14; i++) { const k = i / 14; pts.push([r * (.34 + .66 * Math.pow(k, .62)), -k * h]) }
  g.add(lathe(pts, new T.MeshStandardMaterial({ color: '#4b4744', roughness: .38, metalness: .95, side: T.DoubleSide }), 48))
  const inner = lathe(pts.map(p => [p[0] * .96, p[1]]), new T.MeshBasicMaterial({ color: hot, side: T.BackSide, transparent: true, opacity: 0 }), 48)
  inner.name = 'hot'; g.add(inner)
  const rim = new T.Mesh(new T.TorusGeometry(r, .025, 8, 60), std('#6b625c', .3, 1)); rim.rotation.x = Math.PI / 2; rim.position.y = -h; g.add(rim)
  return g
}
function boxes(list, m) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), m, list.length), o = new T.Object3D()
  list.forEach(([a, b, w], i) => { const A = new T.Vector3(...a), B = new T.Vector3(...b); o.position.copy(A).add(B).multiplyScalar(.5); o.scale.set(w, w, A.distanceTo(B)); o.lookAt(B); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) })
  return mesh
}

export function buildRocket() {
  const g = new T.Group(), parts = {}, dark = std('#22252c', .6, .3), steel = std('#8d929b', .34, .9), white = std('#eceef0', .42, .05)

  // Core stage
  const core = parts.core = new T.Group(), CL = 11.4
  const cs = cyl(1, CL, std('#ffffff', .40, .06, skin({ len: CL, seams: .95, bands: [{ c: '#1a1d25', y0: 10.5, y1: 11.4 }, { c: '#1a1d25', y0: 0, y1: .7 }, { c: '#ff6a2b', y0: 10.36, y1: 10.5 }], text: { s: 'VAIBHAV BARMAN', u: .5, y: .95, size: .98, fit: 9.0, r: 1 } })))
  cs.rotation.y = Math.PI; core.add(cs)
  core.add(lathe([[1, 0], [.96, -.18], [.5, -.5]], dark))
  for (const x of [-.45, .45]) { const n = nozzle(.38, .95); n.position.set(x, -.42, 0); core.add(n) }
  const rail = new T.Mesh(new T.BoxGeometry(.16, CL * .94, .1), white); rail.position.set(.72, CL * .5, .72); rail.rotation.y = Math.PI / 4; core.add(rail)
  const rail2 = rail.clone(); rail2.position.set(-.72, CL * .5, .72); rail2.rotation.y = -Math.PI / 4; core.add(rail2)
  for (let i = 0; i < 9; i++) { const b = new T.Mesh(new T.BoxGeometry(.22 + rnd() * .2, .24 + rnd() * .3, .08), white); const a = rnd() * TAU; b.position.set(Math.sin(a) * 1.02, .8 + rnd() * 10, Math.cos(a) * 1.02); b.rotation.y = a; core.add(b) }
  // Interstage with stringers
  core.add(cyl(1, 1.3, std('#c9ccd2', .5, .4), CL))
  const ribs = []; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; ribs.push([[Math.sin(a) * 1.02, CL + .05, Math.cos(a) * 1.02], [Math.sin(a) * 1.02, CL + 1.25, Math.cos(a) * 1.02], .045]) } core.add(boxes(ribs, std('#aeb3bb', .45, .5)))
  g.add(core)

  // Boosters
  parts.boosters = [-1, 1].map(sd => {
    const b = new T.Group(), L = 11.2, r = .82
    const s = cyl(r, L, std('#ffffff', .44, .04, skin({ w: 1024, len: L, seams: 1.5, bands: [{ c: '#1a1d25', y0: 9.9, y1: 10.9, q: 4, o: sd > 0 ? 0 : 1 }, { c: '#ff6a2b', y0: 5.0, y1: 5.16 }, { c: '#1a1d25', y0: 0, y1: .45 }] })))
    b.add(s)
    b.add(lathe([[r, L], [r * .97, L + .5], [r * .82, L + 1.15], [r * .56, L + 1.75], [r * .28, L + 2.15], [.001, L + 2.32]], white))
    b.add(lathe([[r, 0], [r * 1.12, -.55], [r * 1.12, -.62], [r * .5, -.62]], std('#d9dbdf', .5, .1)))
    const n = nozzle(.52, 1.0); n.position.y = -.5; b.add(n)
    for (const y of [1.4, 9.4]) b.add(boxes([[[-sd * r * .9, y, -.35], [-sd * (r + .3), y + .35, 0], .07], [[-sd * r * .9, y, .35], [-sd * (r + .3), y + .35, 0], .07]], steel))
    const p1 = makePlume({ r0: .42, r1: 1.75, len: 24, gain: 1.75, power: 1.5, flow: 11 }), p2 = makePlume({ r0: .34, r1: .8, len: 13, a: '#fff0c8', b: '#ffb14a', gain: 2.3, power: 2.2, flow: 14, diamonds: .5 })
    p1.mesh.position.y = p2.mesh.position.y = -1.45; b.add(p1.mesh, p2.mesh); b.plumes = [p1, p2]; b.hot = n
    b.position.x = sd * 1.98; b.sd = sd; g.add(b); return b
  })
  const cp = [-.45, .45].map(x => { const p = makePlume({ r0: .3, r1: .62, len: 8, a: '#cfe0ff', b: '#7d8dff', core: '#ffffff', gain: 2.1, power: 2, diamonds: .9, flow: 13 }); p.mesh.position.set(x, -1.35, 0); core.add(p.mesh); return p })
  parts.corePlumes = cp

  // Upper stage
  const up = parts.upper = new T.Group(); up.position.y = CL + 1.3
  up.add(cyl(1, 2.5, std('#ffffff', .4, .06, skin({ w: 1024, h: 512, len: 2.5, seams: .62, bands: [{ c: '#1a1d25', y0: 0, y1: .25 }] }))))
  up.add(lathe([[1, 0], [.86, -.2], [.4, -.42]], std('#c8a24c', .35, .9)))
  const un = nozzle(.5, 1.0); un.position.y = -.35; up.add(un); parts.upperHot = un
  const vac = makePlume({ r0: .46, r1: 5.2, len: 20, a: '#9db8ff', b: '#5a6cff', core: '#ffe9d0', gain: .62, power: 1.2, flow: 7, spread: .55 }); vac.mesh.position.y = -1.35; up.add(vac.mesh); parts.vac = vac
  const vac2 = makePlume({ r0: .42, r1: .9, len: 5, a: '#ffe2b8', b: '#ffab5a', gain: 1.6, power: 2.2, flow: 12 }); vac2.mesh.position.y = -1.35; up.add(vac2.mesh); parts.vac2 = vac2
  up.add(lathe([[1, 2.5], [.62, 2.95], [.6, 3.1], [.001, 3.1]], std('#2a2d35', .5, .6)))
  g.add(up)

  // Fairing, two halves
  const R = 1.28, prof = [[1.0, 0], [R, .75], [R, 3.6]]
  for (let i = 1; i <= 16; i++) { const k = i / 16; prof.push([R * Math.pow(Math.max(0, 1 - k * k), .62), 3.6 + k * 3.0]) }
  prof[prof.length - 1][0] = .0001
  const fs = skin({ w: 1024, h: 1024, len: 6.6, seams: 1.32, flag: { u: .25, y: 3.5, w: 1.05, r: R } })
  // Lathe v runs by point index, so remap to true height.
  parts.fairing = [0, 1].map(i => {
    const geo = new T.LatheGeometry(prof.map(p => new T.Vector2(...p)), 48, i * Math.PI, Math.PI), p = geo.attributes.position, uv = geo.attributes.uv
    for (let j = 0; j < p.count; j++) uv.setXY(j, uv.getX(j) * .5 + i * .5, p.getY(j) / 6.6)
    const h = new T.Group(), m = new T.Mesh(geo, std('#ffffff', .38, .05, fs)); h.add(m)
    h.add(new T.Mesh(geo, std('#7c8089', .7, .2, { side: T.BackSide })))
    h.position.y = CL + 1.3 + 2.5; h.i = i; g.add(h); return h
  })
  parts.satY = CL + 1.3 + 2.5 + .7
  return { group: g, parts, CL }
}

export function buildTower() {
  const g = new T.Group(), m = std('#6d3d35', .7, .35), pale = std('#8a8f9a', .6, .4), W = 1.55, H = 25, X = -6.2, L = []
  for (const x of [-W, W]) for (const z of [-W, W]) L.push([[X + x, -2, z], [X + x, H, z], .17])
  for (let y = -1; y < H; y += 1.7) {
    const c = [[-W, -W], [W, -W], [W, W], [-W, W]]
    c.forEach((a, i) => { const b = c[(i + 1) % 4], f = (Math.round(y / 1.7) + i) % 2; L.push([[X + a[0], y, a[1]], [X + b[0], y, b[1]], .09]); L.push(f ? [[X + a[0], y, a[1]], [X + b[0], y + 1.7, b[1]], .06] : [[X + b[0], y, b[1]], [X + a[0], y + 1.7, a[1]], .06]) })
  }
  g.add(boxes(L, m))
  const arms = []
  for (const [y, to] of [[8.2, -2.95], [13.2, -1.2], [16.9, -1.15]]) for (const z of [-.45, .45]) { arms.push([[X + W, y, z], [to, y, z * .5], .08], [[X + W, y + .75, z], [to, y + .1, z * .5], .07]); for (let i = 0; i < 6; i++) { const k = i / 6, x = X + W + (to - X - W) * k; arms.push([[x, y, z * (1 - k * .5)], [x + .3, y + .75 * (1 - k), z * (1 - k * .5)], .045]) } }
  g.add(boxes(arms, pale))
  // Masts
  const mast = []; for (const [x, z] of [[-34, -34], [30, -42], [4, -60]]) mast.push([[x, -3, z], [x, 34, z], .16], [[x, 34, z], [x, 38, z], .06]); g.add(boxes(mast, m))
  // Deck
  const deck = new T.Mesh(new T.BoxGeometry(17, 1.4, 11), std('#3b3a44', .85, .1)); deck.position.set(-1.5, -2.35, 0); const base = new T.Mesh(new T.BoxGeometry(26, .5, 18), std('#2a2833', .9, .05)); base.position.set(-1.5, -3.2, 0); g.add(base)
  const apron = new T.Mesh(new T.CircleGeometry(70, 48), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;void main(){float d=length(q*vec2(.8,1.));gl_FragColor=vec4(.012,.010,.022,.94*smoothstep(62.,9.,d));}' })); apron.rotation.x = -Math.PI / 2; apron.position.y = -3.44; apron.renderOrder = -20; g.add(apron); g.add(deck)
  const hole = new T.Mesh(new T.BoxGeometry(5.6, .06, 2.4), new T.MeshBasicMaterial({ color: '#07070b' })); hole.position.set(0, -1.63, 0); g.add(hole)
  const rails = []; for (let x = -10; x <= 7; x += 1) for (const z of [-5.4, 5.4]) rails.push([[x, -1.65, z], [x, -.9, z], .04]); for (const z of [-5.4, 5.4]) rails.push([[-10, -.9, z], [7, -.9, z], .04]); g.add(boxes(rails, pale))
  // Lamps
  const pts = [], cols = [], add = (x, y, z, c, s = 1) => { pts.push(x, y, z); const k = new T.Color(c); cols.push(k.r * s, k.g * s, k.b * s) }
  for (let y = 1.6; y < H; y += 3.4) { add(X + W, y, W, '#ffd9a0', 1.6); add(X - W, y, W, '#ffd9a0', 1); add(X + W, y, -W, '#ffd9a0', .8) }
  add(X, H + .4, 0, '#ff3b28', 3); add(-34, 38, -34, '#ff3b28', 3); add(30, 38, -42, '#ff3b28', 3); add(4, 38, -60, '#ff3b28', 3)
  for (let i = 0; i < 150; i++) { const a = -2.9 + rnd() * 2.6, r = 120 + rnd() * 420; add(Math.cos(a) * r, -1.2 + rnd() * 2, Math.sin(a) * r, rnd() < .8 ? '#ffc27a' : '#dfe8ff', .5 + rnd()) }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
  const lm = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { px: { value: 900 }, k: { value: 1 } }, vertexShader: 'attribute vec3 color;uniform float px;varying vec3 c;void main(){c=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(px*.55/-m.z,2.5,60.);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec3 c;uniform float k;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*k*(exp(-d*d*22.)*3.+exp(-d*4.5)*.22)*smoothstep(1.,.8,d),1.);}' })
  const lamps = new T.Points(geo, lm); lamps.frustumCulled = false; g.add(lamps)
  // Floodlight beams
  const beamM = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 q;varying vec3 n,w;void main(){q=uv;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;w=-m.xyz;gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec2 q;varying vec3 n,w;uniform float k;void main(){float e=pow(abs(dot(normalize(n),normalize(w))),2.6);gl_FragColor=vec4(vec3(.62,.72,1.)*e*pow(clamp(1.-q.y,0.,1.),1.6)*.15*k,1.);}' })
  for (const [x, z, tx] of [[-13, 9, .4], [12, 10, 0], [13, -8, 0], [-12, -9, 0]]) { const L2 = 30, b = new T.Mesh(new T.CylinderGeometry(3.4, .25, L2, 40, 1, true), beamM); b.geometry.translate(0, L2 / 2, 0); b.position.set(x, -2, z); b.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(tx - x, 15, -z).normalize()); g.add(b) }
  return { group: g, lamps: lm.uniforms, beams: beamM.uniforms }
}

export const CELLS = ['LangGraph', 'LangChain', 'MCP', 'FastMCP', 'Ollama', 'Claude Code', 'Python', 'FastAPI', 'Pydantic', 'PostgreSQL', 'Redis', 'SQLAlchemy', 'Qdrant', 'Pinecone', 'ChromaDB', 'FAISS', 'Hybrid search', 'Reranking', 'Gemini', 'OpenAI', 'Anthropic', 'Groq', 'NVIDIA NIM', 'Sarvam', 'LiveKit', 'DeepEval', 'LangSmith', 'Golden sets', 'AWS', 'Docker', 'Nginx', 'GitHub Actions', 'Alembic', 'SSE', 'pytest', 'uv']

export function buildSatellite() {
  const g = new T.Group()
  const foilN = canvas(512, 512, (c, W, H) => { c.fillStyle = '#808080'; c.fillRect(0, 0, W, H); for (let i = 0; i < 900; i++) { const x = rnd() * W, y = rnd() * H, r = 8 + rnd() * 42, a = rnd() * TAU; const q = c.createLinearGradient(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r); const v = rnd() < .5 ? 255 : 0; q.addColorStop(0, `rgba(${v},${v},${v},${.10 + rnd() * .22})`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = q; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 4; j++) c.lineTo(x + Math.cos(a + j * 1.3) * r, y + Math.sin(a + j * 1.7) * r); c.fill() } }, false)
  foilN.wrapT = T.RepeatWrapping
  const foil = std('#d99a34', .26, 1, { bumpMap: foilN, bumpScale: 5 }), silver = std('#c9ced6', .3, .95, { bumpMap: foilN, bumpScale: 1.5 }), dark = std('#1c1f27', .55, .4), white = std('#f0f1f3', .45, .05)
  const body = new T.Mesh(new T.BoxGeometry(1.15, 1.5, 1.15, 1, 1, 1), foil); g.add(body)
  for (const y of [-.77, .77]) { const p = new T.Mesh(new T.BoxGeometry(1.22, .07, 1.22), silver); p.position.y = y; g.add(p) }
  g.add(boxes([-1, 1].flatMap(x => [-1, 1].map(z => [[x * .59, -.75, z * .59], [x * .59, .75, z * .59], .05])), silver))
  // Dish
  const dish = new T.Group(), dp = []; for (let i = 0; i <= 20; i++) { const r = i / 20 * .86; dp.push([Math.max(r, .0001), r * r * .42]) }
  dish.add(lathe(dp, std('#f4f5f7', .5, .05, { side: T.DoubleSide }), 64)); const horn = cyl(.07, .16, dark, .46, .04, 20, false); dish.add(horn)
  dish.add(boxes([0, 1, 2].map(i => { const a = i / 3 * TAU; return [[Math.cos(a) * .72, .22, Math.sin(a) * .72], [0, .56, 0], .018] }), silver)); dish.position.y = 1.05
  const neck = cyl(.09, .3, silver, .78); g.add(neck); g.add(dish)
  // Instruments
  const lens = cyl(.21, .42, dark, 0, .24, 32, false); lens.position.set(.2, -.98, .15); g.add(lens)
  const glass = new T.Mesh(new T.CircleGeometry(.18, 32), std('#0a1736', .05, 1)); glass.rotation.x = Math.PI / 2; glass.position.set(.2, -1.2, .15); g.add(glass)
  const st = cyl(.09, .26, white, 0, .13, 24, true); st.position.set(-.35, .82, .4); st.rotation.z = .5; g.add(st)
  for (const [x, z] of [[-.4, -.4], [.42, -.42]]) { const t = cyl(.05, .13, dark, -.93, .025, 16, true); t.position.x = x; t.position.z = z; g.add(t) }
  const plate = new T.Mesh(new T.PlaneGeometry(.92, .34), std('#ffffff', .6, 0, { map: canvas(512, 190, (c, W, H) => { c.fillStyle = '#f3f3f1'; c.fillRect(0, 0, W, H); c.fillStyle = '#15171d'; c.font = '700 92px Saira'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('VAIBHAV', W / 2, H * .54) }) })); plate.position.set(0, .34, .586); g.add(plate)
  // Solar wings: 3 folding panels each side; cells carry the toolkit
  const wings = [-1, 1].map(sd => {
    const root = new T.Group(); root.position.x = sd * .6; g.add(root); const yoke = boxes([[[0, 0, 0], [sd * .55, .32, 0], .05], [[0, 0, 0], [sd * .55, -.32, 0], .05]], silver); root.add(yoke)
    let parent = root, x = sd * .55; const hinges = []
    for (let i = 0; i < 3; i++) {
      const hinge = new T.Group(); hinge.position.x = x; parent.add(hinge)
      const words = CELLS.slice((sd < 0 ? 0 : 18) + i * 6, (sd < 0 ? 0 : 18) + i * 6 + 6)
      const tex = canvas(768, 1024, (c, W, H) => {
        c.fillStyle = '#b9bec8'; c.fillRect(0, 0, W, H)
        for (let r = 0; r < 6; r++) for (let q = 0; q < 2; q++) { const X = 16 + q * 372, Y = 14 + r * 167, w = 364, h = 158; const k = c.createLinearGradient(X, Y, X + w, Y + h); k.addColorStop(0, '#0d1a4d'); k.addColorStop(.5, '#142768'); k.addColorStop(1, '#0a1338'); c.fillStyle = k; c.beginPath(); c.roundRect(X, Y, w, h, 14); c.fill(); c.strokeStyle = 'rgba(190,205,255,.34)'; c.lineWidth = 1.5; for (let j = 1; j < 12; j++) { c.beginPath(); c.moveTo(X + j * w / 12, Y); c.lineTo(X + j * w / 12, Y + h); c.stroke() } c.lineWidth = 3; c.strokeStyle = 'rgba(210,220,255,.5)'; for (const j of [.33, .67]) { c.beginPath(); c.moveTo(X, Y + h * j); c.lineTo(X + w, Y + h * j); c.stroke() } }
        c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'
        words.forEach((s, r) => { c.font = '600 82px Saira'; c.fontStretch = 'semi-condensed'; const y = 14 + r * 167 + 82; const w = c.measureText(s).width; c.fillStyle = 'rgba(10,18,56,.92)'; c.beginPath(); c.roundRect(W / 2 - w / 2 - 24, y - 50, w + 48, 100, 12); c.fill(); c.fillStyle = '#fff'; c.fillText(s, W / 2, y + 4) })
      })
      const mat = std('#ffffff', .28, .55, { map: tex, emissive: new T.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: .16 })
      const p = new T.Mesh(new T.BoxGeometry(1.42, 1.9, .035), [dark, dark, dark, dark, mat, std('#d6cdbb', .6, .1)]); p.position.x = sd * .71; hinge.add(p)
      hinges.push(hinge); parent = hinge; x = sd * 1.46
    }
    return { sd, hinges, root }
  })
  return { group: g, dish, wings, open(k) { for (const { sd, hinges } of wings) hinges.forEach((h, i) => { const e = Math.min(1, Math.max(0, k * 1.5 - i * .25)), c = e * e * (3 - 2 * e); h.rotation.y = (1 - c) * sd * (i === 0 ? 1.52 : i % 2 ? -3.05 : 3.05) }) } }
}
