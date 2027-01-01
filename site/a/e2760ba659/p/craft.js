// The rocket, the pad, the steel letters and the spacecraft. Each project's craft is built from its own numbers.
import { M, V } from './gl.js'
import { Kit } from './kit.js'
import { GLYPHS, WORDS } from './letters.js'

const TAU = Math.PI * 2, PI = Math.PI, { sin, cos, sqrt } = Math
// Materials: [base grey, roughness, metal, detail layer], [bump, uv scale, glow, clear coat]. The order is the material number.
export const STEEL = 0, BRUSH = 1, DARK = 2, BLACK = 3, TILE = 4, WHITE = 5, GREY = 6, FOIL = 7, KAPTON = 8, SOLAR = 9, GLASS = 10, GLOW = 11, HOT = 12, RUBBER = 13, MIRROR = 14, SKIN = 15, RIB = 16, LETTER = 17, PANEL = 18, WINDOW = 19, LAMP = 20, FILM = 21
export const PALETTE = [
  [.74, .17, 1, 1], [.30, .46, 0, 0], [.62, .34, 1, 1], [.30, .8, 0, 0], [.20, .38, 1, 6], [.5, 1.2, 0, 0], [.018, .30, 0, 0], [.2, .5, 0, 1], [.030, .46, 0, 3], [1, 1.35, 0, 0],
  [.74, .42, 0, 6], [.6, .8, 0, 0], [.30, .5, 0, 6], [.6, .8, 0, 0], [.86, .16, 1, 2], [1, .8, 0, 0], [.11, .24, 1, 2], [1, .9, 0, 0], [.62, .16, .15, 4], [.35, 1, 0, 1],
  [.008, .05, 0, 0], [0, 1, 0, 1], [.9, .5, 0, 0], [0, 1, 7, 0], [.16, .5, 1, 0], [.3, 1, 1, 0], [.022, .62, 0, 0], [.4, 1, 0, 0], [.93, .025, 1, 0], [.04, .3, 0, 0],
  [.80, .22, 1, 7], [.7, 2.6, 0, 0], [.34, .42, 1, 5], [1, 1.6, 0, 0], [.60, .33, 1, 1], [.18, .22, 0, 0], [.46, .40, .6, 6], [.6, .9, 0, 0], [.02, .06, 0, 0], [0, 1, .55, 1], [.9, .5, 0, 0], [0, 1, 26, 0], [.82, .36, .62, 2], [.55, .45, 0, 0],
]

const arc = (k, mat, r, y0, y1, a0, a1, rows, seg) => k.as(mat).cyl(r, y0, y1, { a0, a1, rows, seg })
const ogive = (R, L, y, n = 26, blunt = .04) => { const rho = (R * R + L * L) / (2 * R), p = []; for (let i = 0; i <= n; i++) { const h = L * (1 - Math.pow(1 - i / n, 1.25)); p.push([Math.max(0, sqrt(Math.max(0, rho * rho - h * h)) + R - rho), y + h]) } const q = p.filter(a => a[0] > blunt); const t = q[q.length - 1]; for (let i = 1; i <= 5; i++) { const u = i / 5 * PI / 2; q.push([t[0] * cos(u), t[1] + t[0] * .8 * sin(u)]) } return q }
const cut = (prof, y0, y1) => { const o = [], at = y => { for (let i = 1; i < prof.length; i++) if (prof[i][1] >= y) { const a = prof[i - 1], b = prof[i], f = (y - a[1]) / (b[1] - a[1] || 1); return [a[0] + (b[0] - a[0]) * f, y] } return prof[prof.length - 1] }; o.push(at(y0)); for (const p of prof) if (p[1] > y0 + 1e-3 && p[1] < y1 - 1e-3) o.push(p); o.push(at(y1)); return o }

// ---- the vehicle. Core and boosters start at their nozzle exits (y = 0); the ship starts at its own base.
export const STACK = { core: 0, ship: 14, booster: 1.86, badge: 3 }
export function rocket(k) {
  k.node('core', () => {
    for (let i = 0; i < 5; i++) { const a = i * TAU / 4 + PI / 4, r = i < 4 ? .59 : 0; k.move(r * sin(a), .98, r * cos(a), () => { k.bell(.11, .27, .92, { seg: 32, rings: 3 }); k.as(DARK).rod(.13, -.04, .2, { seg: 16 }) }) }
    k.as(BLACK).cap(.95, 1.12, false, { seg: 64 }); k.as(DARK).lathe([[.95, 1.12], [1.03, 1.12], [1.03, 1.42], [1, 1.46]], { seg: 96 })
    k.as(STEEL).cyl(1, 1.46, 11.1, { seg: 96, rows: 18 })
    k.as(BLACK).cyl(1, 11.1, 12.5, { seg: 96, rows: 3 })
    for (const y of [2.3, 6.6, 11.1]) k.as(BRUSH).lathe([[1, y - .05], [1.022, y - .035], [1.022, y + .035], [1, y + .05]], { seg: 96 })
    k.as(DARK).lathe([[1, 12.5], [1.03, 12.52], [1.03, 12.64], [1, 12.66]], { seg: 96 }); k.as(RIB).cyl(1, 12.66, 13.7, { seg: 96, rows: 2 }); k.as(DARK).lathe([[1, 13.7], [1.03, 13.72], [1.03, 13.9], [1, 13.94], [.8, 13.94]], { seg: 96 })
    for (let i = 0; i < 18; i++) k.onCyl(i / 18 * TAU, 13.18, 1.0, () => { k.as(BLACK).box(.2, .42, .05, .015) })
    for (const s of [-1, 1]) { // cable runs with brackets
      k.onCyl(s * .62, 6.55, 1.045, () => { k.as(WHITE).box(.15, 10, .10, .02); for (let i = -4; i <= 4; i++) k.move(0, i * 1.08, .0, () => k.as(BRUSH).box(.22, .055, .13, .01)) })
      k.as(BRUSH).tube([[s * .92, 1.5, -.46], [s * .96, 2.2, -.48], [s * .96, 6, -.48], [s * .96, 10.6, -.48], [s * .9, 11.0, -.45]], .055, 10)
    }
    for (let i = 0; i < 12; i++) { const a = k.rnd() * TAU, y = 2.6 + k.rnd() * 8; k.onCyl(a, y, 1.012, () => { k.as(k.rnd() < .5 ? BRUSH : WHITE).box(.12 + k.rnd() * .2, .1 + k.rnd() * .22, .05, .012) }) }
    k.onCyl(PI, 9.6, 1.0, () => { k.as(BRUSH).torus(.2, .015, { seg: 28, sr: 6 }) })
  })
  k.node('booster', () => {
    const r = .72
    k.move(0, 1.06, 0, () => { k.bell(.2, .5, 1.04, { seg: 48, rings: 4 }); k.as(DARK).rod(.24, -.03, .3, { seg: 24 }) })
    k.as(BLACK).cap(.8, 1.1, false, { seg: 72 }); k.as(BRUSH).lathe([[.8, 1.1], [.86, 1.1], [.86, 1.2], [.74, 2.0], [r, 2.06]], { seg: 72 })
    k.as(STEEL).cyl(r, 2.06, 10.1, { seg: 72, rows: 14 })
    for (let i = 0; i < 4; i++) arc(k, i % 2 ? BLACK : WHITE, r, 10.1, 11.5, i * PI / 2, (i + 1) * PI / 2, 2, 18)
    k.as(STEEL).cyl(r, 11.5, 12.3, { seg: 72, rows: 2 }); k.as(STEEL).lathe(ogive(r, 2.5, 12.3, 18), { seg: 72 })
    for (const y of [4.1, 6.2, 8.3, 10.1, 11.5, 12.3]) k.as(BRUSH).lathe([[r, y - .04], [r + .02, y - .028], [r + .02, y + .028], [r, y + .04]], { seg: 72 })
    k.onCyl(.5, 6.2, r + .03, () => k.as(WHITE).box(.12, 7.6, .08, .015))
    for (const y of [2.35, 11.8]) for (const z of [-.3, .3]) k.as(BRUSH).strut([r * .9, y, z], [1.1, y + .22, z * .4], .05, 8)
    for (const a of [2.2, 4.1]) k.onCyl(a, 11.15, r + .07, () => { // folded grid fin
      k.as(DARK); for (const s of [-1, 1]) { k.move(s * .3, 0, 0, () => k.box(.04, .8, .1, .01)); k.move(0, s * .4, 0, () => k.box(.62, .04, .1, .01)) }
      for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) k.at(M.mul(M.move(i * .085, 0, 0), M.rot([0, 0, 1], s * .66)), () => k.box(.012, .62, .08, .003))
    })
    for (let i = 0; i < 4; i++) k.onCyl(.8 + i * .22, 12.6, r * .99, () => k.turn([1, 0, 0], .9, () => k.as(DARK).lathe([[.05, 0], [.075, .14]], { seg: 14 })))
  })
  const nose = ogive(1, 5, 5.4, 30), skin = [[STEEL, 0, 1.55], [TILE, 1.55, 4.45], [STEEL, 4.45, 5.4]], DOOR = [1.2, 5.2, .92]
  const wall = (y0, y1, a0, a1, seg) => { for (const [m, p, q] of skin) { const a = Math.max(p, y0), b = Math.min(q, y1); if (b - a > .01) arc(k, m, 1, a, b, a0, a1, Math.ceil((b - a) / .5), seg) } }
  k.node('ship', () => {
    const [d0, d1, w] = DOOR
    k.move(0, .12, 0, () => { k.bell(.16, .62, 1.12, { seg: 56, rings: 4 }); k.as(DARK).rod(.2, 0, .3, { seg: 24 }) })
    k.as(BLACK).cap(.96, .12, false, { seg: 72 }); k.as(BRUSH).lathe([[.96, .12], [.96, 0], [1, 0], [1.0, .1]], { seg: 96 })
    wall(0, d0, 0, TAU, 96); wall(d1, 5.4, 0, TAU, 96); wall(d0, d1, -PI + w, PI - w, 68)
    k.as(STEEL).lathe(nose, { seg: 96 })
    for (const y of [1.55, 4.45]) k.as(BRUSH).lathe([[1, y - .03], [1.014, y - .02], [1.014, y + .02], [1, y + .03]], { seg: 68, a0: -PI + w, a1: PI - w })
    // the bay behind the doors
    k.as(DARK).cyl(.93, d0, d1, { a0: -PI + w, a1: PI - w, rows: 8, seg: 48, flip: true }); k.as(DARK).cap(.96, d0 + .02, true, { seg: 48 }); k.as(DARK).cap(.96, d1 - .02, false, { seg: 48 })
    for (const s of [-1, 1]) { k.onCyl(PI + s * (w + .03), (d0 + d1) / 2, .965, () => { k.as(BRUSH).box(.05, d1 - d0, .08, .01) }); k.onCyl(PI + s * (w + .10), (d0 + d1) / 2, .9, () => { k.as(GLOW).box(.03, d1 - d0 - .5, .02, .004) }) }
    for (let i = 0; i < 6; i++) k.as(BRUSH).move(0, d0 + .5 + i * .62, 0, () => k.torus(.91, .018, { seg: 40, sr: 6, a0: -PI + w, a1: PI - w }))
    // tail fins and canards
    for (const s of [-1, 1]) {
      const fin = (y, pts, th) => k.move(0, y, 0, () => { k.turn([0, 1, 0], s > 0 ? 0 : PI, () => { k.as(BLACK).poly(pts, th, .025); k.as(BRUSH).move(pts[0][0] + .02, 0, 0, () => k.rod(.075, pts[0][1] - .05, pts[pts.length - 1][1] + .05, { seg: 14 })) }) })
      fin(.05, [[.98, 0], [2.15, .1], [2.2, .75], [1.75, 1.5], [.98, 2.55]], .1); fin(6.0, [[.96, 0], [1.72, .22], [1.74, .62], [.9, 1.28]], .075)
    }
    for (const a of [.6, -.6, 2.4, -2.4]) k.onCyl(a, 5.0, 1.0, () => { k.as(BRUSH).box(.3, .34, .09, .02); for (const [x, y] of [[-.07, .08], [.07, .08], [0, -.08]]) k.move(x, y, .04, () => k.turn([1, 0, 0], PI / 2, () => k.as(DARK).lathe([[.025, 0], [.042, .06]], { seg: 12 }))) })
    k.onCyl(1.15, 4.9, 1.0, () => k.as(WHITE).lathe([[.12, 0], [.1, .04], [0, .06]].map(p => p), { seg: 20 }))
  })
  for (const s of [-1, 1]) k.node(s < 0 ? 'doorL' : 'doorR', () => { // hinged on its outer edge, which sits at the origin
    const [d0, d1, w] = DOOR, h = PI + s * w; k.move(-sin(h), 0, -cos(h), () => {
      const a0 = s < 0 ? PI - w : PI, a1 = s < 0 ? PI : PI + w; wall(d0, d1, a0, a1, 26); k.as(DARK).cyl(.95, d0, d1, { a0, a1, seg: 26, rows: 6, flip: true })
      k.as(BRUSH).cap(1, d1, true, { r0: .95, a0, a1, seg: 26 }).cap(1, d0, false, { r0: .95, a0, a1, seg: 26 }); for (const a of [a0, a1]) k.onCyl(a, (d0 + d1) / 2, .975, () => k.box(.02, d1 - d0, .05, .004))
      for (let i = 0; i < 6; i++) k.as(BRUSH).move(0, d0 + .4 + i * .64, 0, () => k.torus(.935, .014, { seg: 16, sr: 6, a0, a1 }))
    })
  })
}
export const HINGE = [1.2, 5.2, .92]

// ---- the pad
export function pad(k) {
  k.node('table', () => {
    k.as(DARK).move(0, .95, 0, () => k.box(9.2, .34, 5.6, .05)); k.as(BLACK).move(0, 1.13, 0, () => k.box(7.2, .02, 2.7, .005))
    for (const z of [-2.7, 2.7]) for (let i = -2; i <= 2; i++) { k.as(PANEL).move(i * 2.1, .4, z * .92, () => k.box(.42, .82, .42, .03)); if (i < 2) k.as(DARK).strut([i * 2.1, .1, z * .92], [(i + 1) * 2.1, .8, z * .92], .05, 6).strut([i * 2.1, .8, z * .92], [(i + 1) * 2.1, .1, z * .92], .05, 6) }
    for (const s of [-1, 1]) for (const z of [-1, 1]) { k.at(M.mul(M.move(s * 1.95, 1.4, z * 1.0), M.rot([1, 0, 0], z * .35)), () => { k.as(BRUSH).box(.34, .9, .3, .03); k.move(0, .42, -z * .16, () => k.as(DARK).box(.24, .2, .5, .03)) }) }
    const R = []; for (const z of [-2.75, 2.75]) { for (let x = -4.5; x <= 4.51; x += .9) R.push([[x, 1.1, z], [x, 1.62, z]]); for (const y of [1.36, 1.62]) R.push([[-4.5, y, z], [4.5, y, z]]) } k.as(GREY).struts(R, .018, 5)
    for (const s of [-1, 1]) { k.as(GREY).tube([[s * 14, .1, -3.6], [s * 9, .1, -3.4], [s * 6, .12, -3], [s * 4.9, .3, -2.2], [s * 4.3, .95, -1.8]], .1, 8).tube([[s * 14, .08, -4.1], [s * 9, .08, -3.8], [s * 6.2, .1, -3.3], [s * 5.2, .3, -2.5], [s * 4.4, .9, -2.1]], .065, 8); k.as(DARK).move(s * 5.6, .34, 0, () => k.at(M.rot([0, 0, 1], -s * .5), () => k.box(2.4, .12, 3, .03))) }
  })
  k.node('arm', () => { // four of these hold the rocket and fall away at release
    k.as(DARK).lattice(10.6, 11, 1.0, .5, .062, .036); k.as(BRUSH).move(0, 10.7, 0, () => k.box(.7, .26, .7, .03)); k.as(BRUSH).move(0, 10.7, -.62, () => k.box(.9, .22, .5, .04)); k.as(RUBBER).move(0, 10.7, -.92, () => k.box(.8, .3, .12, .03))
    k.as(PANEL).move(0, -.1, .1, () => k.box(1.5, .55, 1.3, .05)); k.as(DARK).turn([0, 0, 1], PI / 2, () => k.rod(.2, -.95, .95, { seg: 18 }))
    k.as(GREY).tube([[.32, .2, .4], [.4, 3, .42], [.32, 6, .36], [.2, 10.4, .2]], .05, 7)
  })
  k.node('mast', () => {
    k.as(DARK).lattice(19, 15, 1.5, .9, .075, .04); k.move(0, 20.2, 0, () => { k.as(DARK).box(3.7, 2.7, .16, .03); for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) k.move(-1.32 + x * .88, -.86 + y * .86, .1, () => k.turn([1, 0, 0], PI / 2, () => { k.as(DARK).lathe([[.2, 0], [.36, .26]], { seg: 20 }); k.as(BRUSH).lathe([[.19, .01], [.34, .26]], { seg: 20, flip: true }); k.as(LAMP).cap(.3, .17, true, { seg: 20 }) })) })
    k.as(DARK).lattice(1.2, 1, .9, .6, .05); k.as(DARK).strut([0, 21.4, 0], [0, 25.5, 0], .035, 6)
  })
  k.node('row', () => { for (let i = 0; i < 9; i++) k.move((i - 4) * 2.55, 0, 0, () => { k.as(DARK).move(0, .12, 0, () => k.box(.9, .2, .34, .03)); k.as(LAMP).at(M.mul(M.move(0, .235, -.02), M.rot([1, 0, 0], -.5)), () => k.box(.78, .05, .20, .006)) }) }) // uplights at the feet of a word
}
export const CAP = 3.6 // height of the standing letters
export function letters(k) {
  for (const w of ['VAIBHAV', 'BARMAN']) k.node(w, () => {
    const s = CAP / 1000, x0 = WORDS[w], last = GLYPHS[w[w.length - 1]].c[0].filter((_, i) => i % 2 === 0), W = x0[x0.length - 1] + Math.max(...last)
    ;[...w].forEach((ch, i) => { const g = GLYPHS[ch], C = g.c.map(c => { const o = []; for (let j = 0; j < c.length; j += 2) o.push([(c[j] + x0[i] - W / 2) * s, c[j + 1] * s]); return o }); k.move(0, .42, 0, () => k.as(LETTER).extrude(C, g.t, 1.05, .055)) })
    k.as(DARK).move(0, .2, 0, () => k.box(W * s + .5, .3, .7, .04)); for (let i = 0; i < 8; i++) k.as(PANEL).move((i - 3.5) * W * s / 7.6, .05, 0, () => k.box(.5, .14, 1.3, .03))
  })
}

// ---- shared parts for spacecraft
function thruster(k, r = .06) { k.as(DARK).lathe([[r * .5, 0], [r, r * 1.9]], { seg: 14 }).lathe([[r * .46, .001], [r * .95, r * 1.9]], { seg: 14, flip: true }) }
function dish(k, R, depth, back = WHITE) {
  const p = []; for (let i = 0; i <= 18; i++) { const r = R * i / 18; p.push([r, depth * (r / R) ** 2]) }
  k.as(back).lathe(p, { seg: 72, crease: 1 }); k.as(WHITE).lathe(p.map(a => [a[0], a[1] + .015]), { seg: 72, crease: 1, flip: true }); k.as(BRUSH).move(0, depth, 0, () => k.torus(R, .016, { seg: 72, sr: 6 }))
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .3; k.as(BRUSH).strut([R * .8 * sin(a), depth * .64, R * .8 * cos(a)], [0, R * .95, 0], .015, 6) }
  k.move(0, R * .95, 0, () => { k.as(BRUSH).lathe([[.02, -.14], [.09, -.05], [.09, .07], [0, .09]], { seg: 20 }) })
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, q = []; for (let j = 0; j <= 4; j++) { const r = R * j / 4; q.push([r * sin(a), depth * (r / R) ** 2 - .02, r * cos(a)]) } k.as(GREY).tube(q, .014, 5) }
}
function foilBox(k, w, h, d, m = FOIL) { // wrapped in crinkled film, held by a frame
  k.as(m).box(w, h, d, .05); k.as(BRUSH); const x = w / 2, y = h / 2, z = d / 2, L = []; for (const a of [-1, 1]) for (const b of [-1, 1]) L.push([[a * x, -y, b * z], [a * x, y, b * z]], [[-x, a * y, b * z], [x, a * y, b * z]], [[a * x, b * y, -z], [a * x, b * y, z]]); k.struts(L, .022, 6)
}

export function parts(k) {
  // One hinged solar panel, 1.6 x 1.2, hinge at x = 0
  k.node('panel', () => { k.as(SOLAR).move(.83, 0, .021, () => k.box(1.54, 1.14, .012, .002)); k.as(PANEL).move(.83, 0, 0, () => k.box(1.6, 1.2, .03, .006)); for (const y of [-.42, .42]) k.as(BRUSH).move(.02, y, 0, () => k.rod(.03, -.08, .08, { seg: 10 })); for (const x of [.3, .83, 1.36]) k.as(GREY).move(x, 0, -.03, () => k.box(.03, 1.18, .03, .005)) })
  k.node('yoke', () => { k.as(BRUSH).strut([0, 0, 0], [.7, .42, 0], .028).strut([0, 0, 0], [.7, -.42, 0], .028).strut([.7, -.46, 0], [.7, .46, 0], .028); k.as(DARK).rod(.09, -.12, .12, { seg: 16 }) })
}

// Triagent: a crew capsule, because a person has to sign. Three wings for three MCP servers, eleven lamps for eleven paused changes.
export function triagent(k) {
  const cone = y => 1.44 - (y - .16) * (1.44 - .6) / 1.3
  k.node('tri', () => {
    k.as(RUBBER).lathe([[0, -.40], [.5, -.375], [.95, -.30], [1.28, -.17], [1.47, .0], [1.5, .06]], { seg: 96, crease: 1 }); k.as(BRUSH).lathe([[1.5, .06], [1.52, .08], [1.5, .13], [1.44, .16]], { seg: 96 })
    k.as(SKIN).lathe([0, 1, 2, 3, 4, 5, 6].map(i => { const y = .16 + i * 1.3 / 6; return [cone(y), y] }), { seg: 96, ref: 1.44 })
    k.as(BRUSH).lathe([[.6, 1.46], [.64, 1.47], [.64, 1.53], [.58, 1.55]], { seg: 72 }); k.as(FOIL).lathe([[.58, 1.55], [.57, 1.84], [.47, 1.94]], { seg: 72 }); k.as(DARK).lathe([[.47, 1.94], [.47, 2.08], [.36, 2.08], [.36, 1.96]], { seg: 64 }); k.as(BLACK).cap(.36, 1.965, true, { seg: 48 })
    k.as(BRUSH).move(0, 2.09, 0, () => k.torus(.42, .03, { seg: 64, sr: 8 })); for (let i = 0; i < 3; i++) k.onCyl(i / 3 * TAU + .5, 2.15, .40, () => k.turn([1, 0, 0], .35, () => k.as(BRUSH).box(.2, .16, .03, .01)))
    for (let i = 0; i < 11; i++) k.onCyl(i / 11 * TAU, 1.70, .575, () => { k.as(DARK).box(.075, .075, .03, .012); k.move(0, 0, .02, () => k.as(GLOW).box(.042, .042, .012, .006)) })
    const tilt = Math.atan2(1.44 - .6, 1.3), on = (a, y, f, o = .0) => k.onCyl(a, y, cone(y) + o, () => k.turn([1, 0, 0], -tilt, f))
    for (const a of [-.42, .42]) on(a, .92, () => { k.as(DARK).box(.36, .3, .07, .06); k.move(0, 0, .034, () => k.as(WINDOW).box(.25, .19, .012, .004)) })
    for (const a of [-1.25, 1.25]) on(a, .86, () => { k.turn([1, 0, 0], PI / 2, () => { k.as(DARK).lathe([[.17, -.02], [.17, .04], [.12, .05]], { seg: 28 }); k.as(WINDOW).cap(.125, .035, true, { seg: 28 }) }) })
    on(0, .62, () => { k.as(BRUSH); const w = .34, h = .36, t = .02; for (const s of [-1, 1]) { k.move(s * w, 0, .012, () => k.box(t, h * 2, .03, .008)); k.move(0, s * h, .012, () => k.box(w * 2, t, .03, .008)) } k.move(.2, 0, .03, () => k.box(.05, .22, .04, .01)); k.move(-.05, .12, .012, () => k.turn([1, 0, 0], PI / 2, () => { k.as(DARK).lathe([[.105, 0], [.105, .025], [.075, .03]], { seg: 24 }); k.as(WINDOW).cap(.078, .02, true, { seg: 24 }) })) })
    for (let q = 0; q < 4; q++) on(q * PI / 2 + PI / 4, .34, () => { k.as(DARK).box(.3, .16, .05, .03); for (const x of [-.07, .07]) k.move(x, 0, .025, () => k.turn([1, 0, 0], PI / 2, () => thruster(k, .045))) })
    k.as(BRUSH); for (const a of [PI * .62, PI, PI * 1.38]) { const q = []; for (let i = 0; i <= 3; i++) { const y = .35 + i * .3, r = cone(y) + (i % 3 ? .07 : .0); q.push([r * sin(a), y, r * cos(a)]) } k.tube(q, .014, 6) }
    // service module
    k.as(RIB).lathe([[1.36, -.86], [1.44, -.42], [1.40, -.32]], { seg: 96 }); k.as(BRUSH).lathe([[1.36, -.92], [1.42, -.9], [1.42, -.84], [1.36, -.82]], { seg: 96 })
    k.as(PANEL).cyl(1.34, -2.35, -.92, { seg: 96, rows: 4 }); for (let i = 0; i < 12; i++) k.onCyl(i / 12 * TAU + .13, -1.62, 1.345, () => { k.as(i % 3 ? WHITE : FOIL).box(.56, 1.2, .025, .01) })
    k.as(BRUSH).lathe([[1.34, -2.35], [1.39, -2.34], [1.39, -2.46], [1.3, -2.5]], { seg: 96 }); k.as(KAPTON).lathe([[.5, -2.72], [1.3, -2.5]], { seg: 72 }).cap(.5, -2.72, false, { seg: 48 }); k.move(0, -2.7, 0, () => k.bell(.14, .5, .86, { seg: 48 }))
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2; k.move(.95 * sin(a), -2.62, .95 * cos(a), () => k.at(M.scale(1, -1, -1), () => thruster(k, .085))) }
    for (let i = 0; i < 3; i++) k.onCyl(i / 3 * TAU + PI / 3, -1.65, 1.36, () => { k.as(DARK).box(.34, .4, .16, .03) })
    k.onCyl(PI * .82, -2.0, 1.36, () => k.turn([1, 0, 0], 1.2, () => { k.as(BRUSH).rod(.03, 0, .5, { seg: 10 }); k.move(0, .5, 0, () => k.at(M.scale(.32), () => dish(k, 1, .3))) }))
  })
}

// TwelfthMan: a polished ball with a seam. Sixty-five stitches, one for each case in the eval set.
export function twelfthman(k) {
  const R = 1.3, half = up => k.at(up ? M.id() : M.rot([1, 0, 0], PI), () => {
    k.as(MIRROR).ball(R, { seg: 128, rows: 40, t0: PI / 2 + .045 }); const y = R * sin(.045), r = R * cos(.045)
    k.as(BRUSH).cap(r, y, false, { r0: r - .16, seg: 128 }); k.as(DARK).cyl(r - .16, y, y + .5, { seg: 96, flip: true, rows: 2 }); k.as(BRUSH).move(0, y + .015, 0, () => k.torus(r + .004, .018, { seg: 128, sr: 6 })); k.as(BRUSH).move(0, y + .13, 0, () => k.torus(sqrt(R * R - (y + .13) ** 2) + .002, .010, { seg: 128, sr: 6 }))
  })
  k.node('ballA', () => { half(true); for (const a of [2.5, 3.8]) whip(a); k.onCyl(.9, .72, sqrt(R * R - .72 * .72) - .012, () => k.turn([1, 0, 0], -Math.asin(.72 / R), () => port(k))) })
  k.node('ballB', () => half(false))
  function whip(a) { const d = V.norm([sin(a) * .62, .52, cos(a) * .95]), q = V.mul(d, R * .985), e = V.norm([sin(a) * .5, .12, cos(a)]); k.at(M.basis(...frame(d), q), () => { k.as(BRUSH).lathe([[.12, -.02], [.11, .03], [.05, .06], [.04, .2]], { seg: 24 }) }); k.as(BRUSH).strut(V.mad(q, d, .16), V.add(V.mad(q, d, .16), V.mul(e, 4.4)), .017, 8) }
  k.node('seam', () => {
    k.as(DARK).cyl(R - .19, -.5, .5, { seg: 96, rows: 6 }); for (let i = 0; i < 32; i++) k.onCyl(i / 32 * TAU, 0, R - .185, () => { k.as(i % 4 ? BRUSH : GLOW).box(.05, .34, .03, .008) })
  })
  k.node('stitch', () => { for (let i = 0; i < 65; i++) k.onCyl(i / 65 * TAU, 0, R + .006, () => k.turn([0, 0, 1], .32, () => { k.as(WHITE); const q = [[0, -.125, -.03], [0, -.09, .012], [0, 0, .028], [0, .09, .012], [0, .125, -.03]]; k.tube(q, .0135, 6) })) })
}
function frame(y) { const x = V.norm(V.cross(Math.abs(y[1]) < .95 ? [0, 1, 0] : [1, 0, 0], y)); return [x, y, V.cross(x, y)] }
function port(k) { k.turn([1, 0, 0], PI / 2, () => { k.as(BRUSH).lathe([[.24, -.02], [.24, .02], [.17, .03]], { seg: 40 }); k.as(GLASS).cap(.175, .02, true, { seg: 40 }); for (let i = 0; i < 12; i++) k.onCyl(i / 12 * TAU, .024, .205, () => k.as(DARK).box(.022, .014, .022, .004)) }) }

// Blog Writing Agent: a telescope. The middle mirror is the plan, the six around it are sections written at once.
export function blog(k) {
  const F = 3.4, hex = (R, f) => { const p = []; for (let i = 0; i < 6; i++) p.push(f(R * sin(i / 6 * TAU), R * cos(i / 6 * TAU))); return p }
  const mirror = (cx, cy, hole) => { // a hexagon with the curvature of its place in the dish
    const R = .60, n = 7, idx = {}; k.k++; k.as(MIRROR)
    const put = (x, y) => { const key = `${x.toFixed(4)},${y.toFixed(4)}`; if (key in idx) return idx[key]; const X = cx + x, Y = cy + y, N = V.norm([-X / F, -Y / F, 1]); return idx[key] = k.v([x, y, (X * X + Y * Y) / (2 * F)], N, X, Y) }
    for (let s = 0; s < 6; s++) { const a = [R * sin(s / 6 * TAU), R * cos(s / 6 * TAU)], b = [R * sin((s + 1) / 6 * TAU), R * cos((s + 1) / 6 * TAU)], P = (i, j) => put(a[0] * i / n + (b[0] - a[0]) * j / n, a[1] * i / n + (b[1] - a[1]) * j / n); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { if (hole && i < 2) continue; k.tri(P(i, j), P(i + 1, j), P(i + 1, j + 1)); if (j < i) k.tri(P(i, j), P(i + 1, j + 1), P(i, j + 1)) } }
    k.move(0, 0, (cx * cx + cy * cy) / (2 * F) - .05, () => { k.as(DARK).poly(hex(R + .012, (x, y) => [-x, y]), .07, .012); k.move(0, 0, -.1, () => { k.as(BRUSH).turn([1, 0, 0], PI / 2, () => k.rod(.16, -.08, .08, { seg: 20 })); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; k.as(DARK).strut([.4 * sin(a), .4 * cos(a), .05], [.14 * sin(a + .6), .14 * cos(a + .6), -.12], .02, 6) } }) })
  }
  k.node('seg0', () => mirror(0, 0, true))
  for (let i = 0; i < 6; i++) k.node('seg' + (i + 1), () => { const a = i / 6 * TAU + PI / 6; mirror(1.07 * sin(a), 1.07 * cos(a)) })
  k.node('scope', () => {
    k.as(DARK).turn([1, 0, 0], PI / 2, () => { k.lathe([[.1, .06], [.12, .5], [.16, .5], [.16, .04]], { seg: 32 }); k.move(0, -.34, 0, () => { k.torus(1.05, .045, { seg: 60, sr: 8 }); k.torus(.42, .04, { seg: 40, sr: 8 }) }) })
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + PI / 6, b = a + PI / 6; k.as(DARK).strut([.42 * sin(a), .42 * cos(a), -.34], [1.05 * sin(a), 1.05 * cos(a), -.34], .035).strut([1.05 * sin(a), 1.05 * cos(a), -.34], [.42 * sin(b), .42 * cos(b), -.34], .025) }
    for (const [x, y] of [[0, 1.55], [-1.34, -.86], [1.34, -.86]]) k.as(DARK).strut([x, y, .16], [x * .1, y * .1, 3.0], .032, 8)
    k.at(M.mul(M.move(0, 0, 3.0), M.rot([1, 0, 0], PI / 2)), () => { k.as(DARK).rod(.2, .0, .16, { seg: 30 }); k.as(MIRROR).cap(.17, -.002, false, { seg: 30 }) })
    k.move(0, 0, -.72, () => foilBox(k, 1.1, 1.0, .62)); k.as(DARK).strut([0, -.5, -.7], [0, -1.62, -.5], .11, 12)
    // sunshield: five kites of film
    for (let i = 0; i < 5; i++) { const y = -1.75 - i * .15, s = 1 - i * .035, pts = [[-2.9, 0], [-1.5, -1.75], [1.5, -1.75], [2.9, 0], [1.5, 1.75], [-1.5, 1.75]], n = 10; k.k++; k.as(FILM)
      const P = (e, t) => { const a = pts[e], b = pts[(e + 1) % 6]; return [(a[0] + (b[0] - a[0]) * t) * s, (a[1] + (b[1] - a[1]) * t) * s] }
      for (const up of [1, -1]) for (let e = 0; e < 6; e++) { const row = []; for (let q = 0; q <= n; q++) { const [x, z] = P(e, q / n), l = []; for (let r = 0; r <= 6; r++) { const f = r / 6, sag = .16 * (1 - f * f) * (i - 2) * .5 - .07 * sin(q / n * PI) * f; l.push(k.v([x * f, y + sag + up * .003, z * f], V.norm([x * .05 * (i - 2), up, z * .05 * (i - 2)]), x * f, z * f)) } row.push(l) } for (let q = 0; q < n; q++) for (let r = 0; r < 6; r++) { k.tri(row[q][r], row[q + 1][r], row[q + 1][r + 1]); k.tri(row[q][r], row[q + 1][r + 1], row[q][r + 1]) } } }
    for (const [x, z] of [[-1.45, -1.7], [1.45, -1.7], [1.45, 1.7], [-1.45, 1.7], [-2.8, 0], [2.8, 0]]) k.as(BRUSH).strut([x, -1.7, z], [x * .97, -2.42, z * .97], .02, 6)
    k.move(0, -2.75, 0, () => { foilBox(k, 1.3, .5, 1.3, KAPTON); k.move(.2, -.32, .2, () => k.turn([1, 0, 0], PI * .9, () => k.at(M.scale(.42), () => dish(k, 1, .3)))) })
  })
}

// Self-RAG: a ring that turns back on itself. Eleven modules for eleven graph nodes, four spokes for four checks.
export function selfrag(k) {
  const R = 2.35, N = 11
  k.node('ring', () => {
    for (let i = 0; i < N; i++) {
      const a0 = i / N * TAU + .035, a1 = (i + 1) / N * TAU - .035, mid = (a0 + a1) / 2
      k.as(i % 4 === 1 ? FOIL : i % 4 === 3 ? PANEL : WHITE).torus(R, .31, { seg: 14, sr: 24, a0, a1 }); k.as(BRUSH).torus(R, .335, { seg: 2, sr: 24, a0: a0 - .012, a1: a0 + .022 }).torus(R, .335, { seg: 2, sr: 24, a0: a1 - .022, a1: a1 + .012 })
      k.as(DARK).torus(R, .25, { seg: 3, sr: 18, a0: a1, a1: a1 + .07 })
      for (const d of [-.17, -.057, .057, .17]) for (const up of [-1, 1]) k.at(M.basis([cos(mid + d), 0, -sin(mid + d)], [0, 1, 0], [sin(mid + d), 0, cos(mid + d)], [R * sin(mid + d), 0, R * cos(mid + d)]), () => k.turn([1, 0, 0], up * 1.02, () => k.move(0, 0, .312, () => { k.as(DARK).box(.115, .085, .014, .006); k.move(0, 0, .009, () => k.as(WINDOW).box(.085, .055, .006, .002)) })))
      k.onCyl(mid, 0, R + .31, () => { k.as(BRUSH).box(.34, .2, .05, .015); k.move(.1, .0, .03, () => k.as(DARK).box(.08, .1, .05, .01)) })
      k.onCyl(mid + .1, .3, R, () => { k.as(GREY).box(.2, .05, .16, .01) })
    }
    for (let i = 0; i < 4; i++) k.turn([0, 1, 0], i * PI / 2 + .3, () => { k.at(M.rot([0, 0, 1], -PI / 2), () => { k.as(WHITE).cyl(.13, .5, R - .28, { seg: 20, rows: 4 }); for (let j = 0; j < 7; j++) k.as(BRUSH).move(0, .62 + j * .22, 0, () => k.torus(.134, .012, { seg: 20, sr: 6 })) }); for (const s of [-1, 1]) k.as(DARK).strut([.5, .3 * s, 0], [R - .3, .1 * s, 0], .02, 6) })
    k.as(PANEL).cyl(.52, -.34, .34, { seg: 48, rows: 2 }); k.as(BRUSH).lathe([[.52, .34], [.56, .35], [.56, .42], [.4, .44]], { seg: 48 }).lathe([[.4, -.44], [.56, -.42], [.56, -.35], [.52, -.34]], { seg: 48 })
  })
  k.node('hub', () => {
    for (const s of [1, -1]) k.at(s > 0 ? M.id() : M.rot([1, 0, 0], PI), () => { k.as(FOIL).cyl(.4, .44, 1.15, { seg: 48, rows: 2 }); k.as(BRUSH).lathe([[.4, 1.15], [.44, 1.16], [.44, 1.24], [.3, 1.3], [.3, 1.5], [.24, 1.5], [.24, 1.4]], { seg: 48 }); k.as(BLACK).cap(.24, 1.41, true, { seg: 32 }); for (let i = 0; i < 6; i++) k.onCyl(i / 6 * TAU, .8, .4, () => k.as(i % 2 ? DARK : WHITE).box(.2, .4, .05, .012)) })
    k.as(BRUSH).strut([0, 1.0, 0], [0, 1.0, .9], .05); k.move(0, 1.0, .95, () => k.turn([1, 0, 0], PI / 2, () => k.at(M.scale(.45), () => dish(k, 1, .3)))); k.as(BRUSH).strut([.1, 1.5, .1], [.35, 2.6, .3], .012)
  })
}

// Corrective RAG: a rack of four canisters. The dark one is let go, and a fresh one docks in its place.
export function crag(k) {
  k.node('rack', () => {
    k.at(M.rot([1, 0, 0], PI / 2), () => { k.as(PANEL).lathe([[0, -.62], [.62, -.62], [.7, -.55], [.7, .55], [.62, .62], [0, .62]], { seg: 8, crease: .3 }); k.as(BRUSH).move(0, .62, 0, () => k.lathe([[.4, 0], [.4, .16], [.3, .16], [.3, .02]], { seg: 40 })); k.as(DARK).cap(.3, .64, true, { seg: 32 }); k.as(DARK).move(0, -.62, 0, () => k.at(M.scale(1, -1, -1), () => { k.rod(.34, 0, .12, { seg: 30 }); k.move(0, .1, 0, () => k.at(M.scale(1, 1, 1), () => thruster(k, .22))) })) })
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; k.at(M.rot([0, 0, 1], -a), () => { k.as(BRUSH).move(0, .78, 0, () => k.rod(.2, -.12, .1, { seg: 24 })); for (const [x, z] of [[-.2, -.2], [.2, -.2], [.2, .2], [-.2, .2]]) k.as(DARK).strut([x * .8, .6, z], [x * 1.5, .98, z * 1.5], .024); k.as(BRUSH).move(0, .99, 0, () => k.lathe([[.34, 0], [.38, .01], [.38, .06], [.26, .06]], { seg: 32 })) }) }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.at(M.mul(M.rot([0, 0, 1], a), M.move(0, .665, 0)), () => { k.as(i % 2 ? FOIL : WHITE).box(.4, .03, .9, .01) }) }
    for (const s of [-1, 1]) { k.as(BRUSH).strut([s * .6, 0, 0], [s * 1.0, 0, 0], .05) }
    k.as(BRUSH).tube([[-.3, .35, .5], [-.5, .6, .95], [-.35, 1.0, 1.15], [.05, 1.15, 1.05]], .035, 8); k.move(.05, 1.15, 1.05, () => { k.as(DARK).ball(.07, { seg: 16, rows: 10 }) })
    k.move(.32, -.3, .66, () => k.turn([1, 0, 0], PI / 2 - .3, () => k.at(M.scale(.4), () => dish(k, 1, .32))))
  })
  k.node('can', () => { // docking face at y = 0, body above
    k.as(BRUSH).lathe([[.26, 0], [.36, 0], [.36, .07], [.3, .09]], { seg: 32 }); k.move(0, .56, 0, () => { foilBox(k, .92, .84, .92); for (let i = 0; i < 4; i++) k.turn([0, 1, 0], i * PI / 2, () => k.move(0, 0, .47, () => { k.as(PANEL).box(.6, .5, .03, .012); k.move(0, -.14, .02, () => k.as(DARK).box(.44, .1, .02, .008)) })) })
    k.as(BRUSH).move(0, 1.0, 0, () => k.lathe([[.3, 0], [.3, .08], [.2, .12], [0, .12]], { seg: 28 })); for (const s of [-1, 1]) k.move(s * .4, 1.0, s * .4, () => thruster(k, .06))
  })
  k.node('lampbar', () => { for (let i = 0; i < 4; i++) k.turn([0, 1, 0], i * PI / 2, () => k.move(0, .42, .488, () => k.as(GLOW).box(.38, .055, .012, .004))) })
}

// At work: a phone line in the sky for HinVox, a shipping container for ExportReach.
export function work(k) {
  k.node('comsat', () => {
    foilBox(k, 1.1, 1.5, 1.1); k.move(0, .82, 0, () => { k.as(BRUSH).rod(.12, -.06, .12, { seg: 20 }); k.turn([1, 0, 0], .5, () => k.move(0, .12, 0, () => dish(k, 1.25, .42))) })
    for (const s of [-1, 1]) { k.as(BRUSH).strut([s * .55, 0, 0], [s * .8, 0, 0], .05); k.move(s * .35, -.4, .57, () => k.turn([1, 0, 0], PI / 2, () => k.at(M.scale(.34), () => dish(k, 1, .3)))) }
    k.as(PANEL).move(0, .1, .565, () => k.box(.8, .7, .03, .01)); k.move(0, -.78, 0, () => k.at(M.scale(1, -1, -1), () => thruster(k, .16))); for (const x of [-.4, .4]) k.as(WHITE).move(x, .5, .57, () => k.box(.14, .2, .05, .01))
  })
  k.node('box', () => {
    k.as(RIB).turn([0, 0, 1], PI / 2, () => 0); const W = 2.6, H = 1.1, Dp = 1.05; k.as(WHITE).box(W, H, Dp, .015); k.as(PANEL)
    for (let i = 0; i < 22; i++) for (const s of [-1, 1]) k.move(-W / 2 + .12 + i * (W - .24) / 21, 0, s * Dp / 2, () => k.box(.06, H - .16, .035, .012))
    for (let i = 0; i < 22; i++) for (const s of [-1, 1]) k.move(-W / 2 + .12 + i * (W - .24) / 21, s * H / 2, 0, () => k.box(.06, .035, Dp - .16, .012))
    k.as(BRUSH); for (const y of [-1, 1]) for (const z of [-1, 1]) { k.move(0, y * H / 2, z * Dp / 2, () => k.box(W + .03, .09, .09, .012)); for (const x of [-1, 1]) k.as(DARK).move(x * W / 2, y * H / 2, z * Dp / 2, () => k.box(.14, .13, .13, .015)); k.as(BRUSH) }
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.move(x * W / 2, 0, z * Dp / 2, () => k.box(.09, H, .09, .012)); for (const y of [-1, 1]) for (const x of [-1, 1]) k.move(x * W / 2, y * H / 2, 0, () => k.box(.09, .09, Dp, .012))
    for (const z of [-.25, -.1, .1, .25]) k.as(GREY).strut([W / 2 + .05, -.46, z], [W / 2 + .05, .46, z], .018); k.move(-W / 2 - .06, 0, 0, () => { k.as(DARK).box(.14, .8, .8, .02); for (const [y, z] of [[-.24, -.24], [.24, -.24], [.24, .24], [-.24, .24]]) k.move(-.06, y, z, () => k.turn([0, 0, 1], PI / 2, () => thruster(k, .11))) })
    k.move(.2, H / 2 + .02, 0, () => { k.as(BRUSH).rod(.1, 0, .1, { seg: 18 }); k.move(0, .1, 0, () => k.at(M.scale(.42), () => dish(k, 1, .3))) }); for (const s of [-1, 1]) k.as(BRUSH).strut([-.5, 0, s * .5], [-.5, 0, s * .8], .045)
  })
}

// Lettering: thin patches just above the skin, mapped to the drawn atlas (left half: the sketch, right half: names).
export function decals(k) {
  const patch = (name, f, nu, nv, [u0, v0, u1, v1]) => k.node(name, () => { k.k++; const id = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, n] = f(i / nu, j / nv); id.push(k.v(p, n, u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv)) } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; k.quad(id[a], id[a + 1], id[a + nu + 2], id[a + nu + 1]) } })
  const tube = (r, a0, a1, y0, y1) => (u, v) => { const a = a0 + (a1 - a0) * u; return [[r * sin(a), y0 + (y1 - y0) * v, r * cos(a)], [sin(a), 0, cos(a)]] }, flat = (w, h, z, x = 0, y = 0) => (u, v) => [[x + (u - .5) * w, y + (v - .5) * h, z], [0, 0, 1]]
  k.as(WHITE); patch('vb', tube(1.004, -1.3, 1.3, STACK.badge - 1.3, STACK.badge + 1.3), 40, 1, [0, 0, .5, 1])
  const row = i => [.5, 1 - (i + 1) * .125, 1, 1 - i * .125]
  patch('triagent', tube(1.375, .02, 1.30, -1.46, -1.30), 12, 1, row(0)); patch('exportreach', flat(2.2, .275, .546), 1, 1, row(1)); patch('hinvox', flat(.72, .09, .582, 0, .2), 1, 1, row(2))
}

export const MODELS = { decals,  rocket, pad, letters, parts, triagent, twelfthman, blog, selfrag, crag, work }
export function build(name) { const k = new Kit(); MODELS[name](k); return k.pack() }
