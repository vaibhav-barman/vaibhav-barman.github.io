// The flight plan: turns a scroll position into a camera, a moment in the story, and the numbers in the instrument line.
import { V, M } from './gl.js'
import { geo } from './scene.js'
import { FLEET } from './fleet.js'
import { STACK } from './craft.js'
import { onPath } from './bend.js'
import { mix, smooth, clamp } from '../shared/stage.js'

const PI = Math.PI, D = PI / 180, N = V.norm, { sin, cos, exp, max, min, sqrt, pow } = Math
const ease = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10) }, tween = (a, b, k) => { const o = {}; for (const i in a) o[i] = Array.isArray(a[i]) ? a[i].map((v, j) => mix(v, b[i][j], k)) : mix(a[i], b[i], k); return o }
const turn = (x, y, z) => M.chain(M.rot([1, 0, 0], x), M.rot([0, 1, 0], y), M.rot([0, 0, 1], z))
export const S = { pad: 0, poll: 1, lift: 2, ascent: 3, projects: 4, work: 9, toolkit: 10, fall: 11, contact: 12 }
export const BADGE = 1.35 + STACK.ship + STACK.badge, INTRO_FOV = 28

// The intro looks straight at the badge on the hull. The pencil sketch uses these same numbers, so the two line up.
export function introView(w, h) { const need = 2.55, vh = max(1.95, need / (w / h)), d = 1 + vh / 2 / Math.tan(INTRO_FOV * D / 2); return { d, F: h / 2 / Math.tan(INTRO_FOV * D / 2) } }

const PAD = {
  wide: [{ eye: [0, 3.4, 84], at: [0, 3.4, 0], fov: 26, sx: 0, sy: -.44 }, { eye: [7.6, 1.7, 14.5], at: [0, 12.4, 0], fov: 46, sx: -.46, sy: -.02 }, { eye: [0, 2.8, 70], at: [0, 2.8, 0], fov: 29, sx: 0, sy: -.64 }],
  tall: [{ eye: [0, 22, 88], at: [0, 22, 0], fov: 39, sx: 0, sy: .70 }, { eye: [-7.6, 1.8, 17], at: [0, 12.6, 0], fov: 60, sx: 0, sy: .40 }, { eye: [0, 19, 92], at: [0, 19, 0], fov: 38, sx: 0, sy: .16 }],
}
// Chapters in orbit. rot: how the craft sits. planet: limb tilt, degrees of sky below centre, altitude / radius, then heading, latitude and longitude on the map.
const ORB = [
  { id: 'triagent', rot: [.30, .42, -.28], y: -.2, d: 13.6, side: 1, p: [-30, 6, .10, .6, -8, -3], sun: [-.70, .42, .58], kick: .34, reach: 7 },
  { id: 'twelfthman', rot: [.40, .3, .24], y: 0, d: 8.4, side: -1, p: [24, 3, .16, 2.6, 4, 2], sun: [.62, .56, .55], kick: 0, reach: 4 },
  { id: 'blog', rot: [.10, -.50, 0], y: -.4, d: 12.2, side: 1, p: [-24, 7, .22, 1.2, 8, -8], sun: [.50, .52, .69], kick: 1.3, reach: 5 },
  { id: 'selfrag', rot: [.80, 0, .26], y: 0, d: 11.8, side: -1, p: [32, 3, .14, 3.2, -8, 6], sun: [-.80, .30, .52], kick: .30, reach: 5 },
  { id: 'crag', rot: [.16, -.38, .02], y: 0, d: 15.5, side: 1, p: [-20, 8, .12, 4.2, 2, -6], sun: [-.55, .50, .67], kick: .40, reach: 8 },
  { id: 'work', rot: [0, 0, 0], y: 0, d: 17.5, side: -1, p: [10, -3, .30, 0, 6, -2], sun: [-.42, .10, -.90], kick: 1.0, reach: 8, city: 1.7 },
]
const DISC = (() => { const m = M.rot([0, 0, 1], .13); return [M.dir(m, [1, 0, 0]), M.dir(m, [0, 0, -1]), M.dir(m, [0, 1, 0])] })()
const PATH = { R0: 14.5, f: .12, w: .87, A0: -1.72, tilt: .15, run: 20.6 }, SLIM = { R0: 14.5, f: .17, w: .72, A0: -1.80, tilt: .12, run: 14.6 } // the second one keeps the ship on a narrow screen
// Where the star chart hangs: the hole sits in the gap between its second and third rows.
const sky = tall => { const f = N([tall ? -.004 : -.012, -.143 + .34 * .25, -1]), r = N(V.cross(f, [0, 1, 0])); return { f, r, u: V.cross(r, f), s: tall ? [.186, .25] : [.302, .25] } }
const line = (arr, s) => { const i = max(0, min(arr.length - 2, Math.floor(s))); return mix(arr[i], arr[i + 1], clamp(s - i)) }

export class Flight {
  constructor(world) { this.w = world; this.intro = 0; this.lamps = 1; this.row = 1; this.chartHi = -1; this.dim = 0; this.yaw = this.yawV = 0; this.held = false; this.last = {} }

  // Limb of the planet as composed for a chapter's own camera; kept fixed while that camera drifts.
  limb(c, tall) { const [tau, alpha, alt] = c.p, d = Math.acos(1 / (1 + alt)), e = (alpha + (tall ? 4 : 0)) * D - d, k = tau * (tall ? .5 : 1) * D; return N([sin(k) * cos(e), cos(k) * cos(e), -sin(e)]) }

  render(st) {
    const s = st.s, t = st.t, tall = st.portrait, w = this.w, px = st.still ? 0 : st.pointer.x, py = st.still ? 0 : st.pointer.y, f = this.frame = (this.frame || 0) + 1
    if (this.tall !== tall) { this.tall = tall; w.layout(tall) }
    if (!this.held) { const dt = min(st.dt || 0, .05), near = Math.abs(s - Math.round(s)); this.yaw += this.yawV * dt; this.yawV *= exp(-dt * 1.7); if (near > .22) this.yaw *= exp(-dt * 7) } // a craft keeps turning after you let go
    const v = { t, frame: f % 64, post: {} }
    if (s < 2.42) this.pad(v, st, s, tall, px, py)
    else if (s < 3.5) this.air(v, st, s, tall, px, py)
    else if (s < 9.56) this.orbit(v, st, s, tall, px, py)
    else this.hole(v, st, s, tall, px, py)
  }

  pad(v, st, s, tall, px, py) {
    const K = PAD[tall ? 'tall' : 'wide'], q = s < 2 ? 0 : s > 2 ? 1 : st.hold('lift'), u = clamp(s - 2), t = v.t, live = st.still ? 0 : 1
    const fire = s < 1.9 ? 0 : smooth(.07, .13, q) * (.93 + .07 * sin(t * 37) * sin(t * 23)), rel = max(0, q - .24) / .76, climb = 118 * pow(rel, 2.05) + u * 300 * (1 + u), age = max(0, q - .085) * 13.5 + u * 6
    let c = s < 1 ? tween(K[0], K[1], ease(s)) : tween(K[1], K[2], ease(s - 1))
    if (!tall) c.eye[2] *= mix(max(1, 1.52 / st.aspect), 1, ease(clamp(s)))
    // the camera stays with the pad, then climbs past the rocket and looks back down the column of smoke
    const fly = smooth(.34, .80, q); c.eye = [c.eye[0] + fly * (tall ? 10 : 24), c.eye[1] + (climb + (tall ? 17 : 26)) * fly, c.eye[2] + fly * (climb * (tall ? .46 : .45) - (tall ? 12 : 14))]; c.at = [0, mix(c.at[1] + climb * smooth(.24, .5, q) * .62, climb * .80 + 8, fly), 0]; c.sy = mix(c.sy, tall ? .10 : -.05, fly); c.fov = mix(c.fov, tall ? 56 : 42, fly)
    const sh = fire * live * (1 - smooth(8, 70, climb)) * .05; c.eye[0] += (sin(t * 47) + sin(t * 29)) * sh; c.eye[1] += (sin(t * 53) + sin(t * 37)) * sh
    const near = s < 1 ? 1 - s : 0; c.eye[0] += px * mix(1.2, 5, near) + sin(t * .11) * mix(.25, 1.2, near) * live; c.eye[1] += py * mix(.4, 1.1, near)
    if (this.intro > 0) { // pulling back from the badge
      const iv = introView(st.w, st.h), k = this.intro, a = { eye: [0, BADGE, iv.d], at: [0, BADGE, 0], fov: INTRO_FOV, sx: 0, sy: 0 }, r = iv.d * pow(c.eye[2] / iv.d, 1 - k)
      const g = (r - iv.d) / (c.eye[2] - iv.d); c = { eye: [c.eye[0] * g, mix(a.eye[1], c.eye[1], ease(g * .5 + (1 - k) * .5)), r], at: V.mix(a.at, c.at, ease(g * .5 + (1 - k) * .5)), fov: mix(a.fov, c.fov, 1 - k), sx: c.sx * (1 - k), sy: c.sy * ease(1 - k) }
      c.at[1] = mix(c.eye[1], c.at[1], 1 - k)
    }
    const top = max(13, climb * .5 + 1.5), W = tall ? [['VAIBHAV', M.move(0, 0, 8)], ['BARMAN', M.chain(M.move(0, 0, 25.5), M.scale(.80))]] : [['VAIBHAV', M.move(-15.1, 0, 1.5)], ['BARMAN', M.move(15.1, 0, 1.5)]]
    const lamps = this.lamps, y = 1.35 + climb + (fire && !rel ? sin(t * 61) * .012 : 0)
    const flare = [-1, 1].map(i => ({ o: [i * STACK.booster, y, 0], d: [0, -1, 0], len: 22, gain: 8 * fire, r0: .42, r1: 1.7, core: 3 })); flare.push({ o: [0, y, 0], d: [0, -1, 0], len: 15, gain: 6 * fire, r0: .55, r1: 1.15, core: 4, dia: 1.5 })
    Object.assign(v, {
      site: true, base: M.move(0, y, 0), boost: [null, null], fire, open: smooth(.21, .40, q), lamps, row: this.row, words: W, rowZ: tall ? 10.2 : 3.7, rowX: tall ? 0 : 15.1, warm: smooth(.03, .08, q) * 2, cam: { ...c, near: this.intro > .02 ? .2 : 1, far: 4600 },
      plumes: fire > .01 ? flare : null, smoke: { c: [0, top, 0], h: [46, top + .2, tall ? 30 : 26], age, rise: climb, vent: (1 - smooth(.06, .16, q)) * (this.intro > .5 ? 0 : 1) },
      ink: [.8, this.ink ?? .05, 1], post: { exposure: mix(1, .56, fire), veil: smooth(.14, .36, u), scrim: this.scrim(s, tall), words: this.shade(st, tall) },
    })
    this.w.pad(v)
  }

  air(v, st, s, tall, px, py) {
    const u = s - 3, q = s < 3 ? 0 : s > 3 ? 1 : st.hold('ascent'), t = v.t, rise = s < 3 ? (s - 2.42) / .58 * .12 : .12 + q * .88, e = clamp((s - 3) / .5), live = st.still ? 0 : 1
    const top = mix(18, -640, pow(rise, 1.15)) - e * 400, hi = smooth(.45, 1, rise), tilt = mix(.10, .62, smooth(.1, 1, rise)), bs = smooth(.30, .60, q), cs = smooth(.70, .98, q) + e * .6
    const B = M.chain(M.move(0, mix(-6, -12.5, 0), 0), M.move(0, 12, 0), M.rot([0, 0, 1], -tilt), M.move(0, -12 - cs * 6.2, 0)), drift = bs * bs
    const boost = [-1, 1].map(i => bs > 0 ? M.chain(M.move(i * (bs * 5 + drift * 3), -drift * 17, i * drift * 2.5), M.move(i * STACK.booster, 6, 0), M.rot([.15 * i, .2, -i], drift * .75), M.move(-i * STACK.booster, -6, 0)) : null)
    const core = cs > 0 ? M.chain(M.move(cs * 1.2, -cs * cs * 15 - cs * 2, 0), M.move(0, 7, 0), M.rot([.2, 0, 1], cs * cs * .28), M.move(0, -7, 0)) : undefined
    const az = mix(26, -34, smooth(0, 1, rise)) * D + px * .10 + sin(t * .1) * .02 * live, el = (mix(6, 12.5, smooth(.08, .45, rise)) - mix(0, 6, smooth(.55, 1, rise)) - py * 4) * D, d = (tall ? 96 : 66) * mix(1.05, mix(1, .74, cs), smooth(.1, .5, rise))
    const sunD = N([-.88, mix(.10, .16, hi), -.36]), band = mix(.11, .030, hi), burn = 1 - smooth(.20, .31, q), coreOn = 1 - smooth(.60, .68, q), shipOn = smooth(.86, .97, q) * (1 - smooth(.25, .45, e)), dn = [-B[4], -B[5], -B[6]], P = [], fl = (.95 + .05 * sin(t * 41))
    if (burn > .01) for (const i of [-1, 1]) P.push({ o: M.pt(B, [i * STACK.booster, 0, 0]), d: dn, len: 30, gain: 4.4 * burn * fl, r0: .42, r1: 2.4, core: 3 })
    if (coreOn > .01) P.push({ o: M.pt(B, [0, 0, 0]), d: dn, len: 24, gain: 4 * coreOn * fl, r0: .55, r1: 2.2, core: 4, dia: 1.7 })
    if (shipOn > .01) P.push({ o: M.pt(B, [0, STACK.ship - 1, 0]), d: dn, len: 26, gain: 2.4 * shipOn * fl, r0: .5, r1: 4.6, core: 7 })
    const fire = max(burn, coreOn * .5) * .8, glow = mix(.34, .22, hi)
    this.cube('cubeAir', 'airenv', { uSunD: sunD, uBand: band, uGlowS: glow, uSunOn: 1, uDip: 0, uFill: 0 }, s + q)
    Object.assign(v, {
      base: B, boost: bs < 1 || q < .72 ? boost : null, core: cs > 1.5 ? null : core, fire, sunD, sunOn: 1, band, glow, deck: [top - 185, top], off: [t * .0006, rise * .10], stars: smooth(.4, .9, rise), plumes: P,
      cyl: bs > .02 ? null : new Float32Array([0, 0, 1, 24, -STACK.booster, 0, .72, 14.4, STACK.booster, 0, .72, 14.4]), cam: { eye: [sin(az) * cos(el) * d, sin(el) * d + 3, cos(az) * cos(el) * d], at: [0, 3, 0], fov: tall ? 38 : 34, sx: 0, sy: (tall ? .06 : 0) - .12 * smooth(.5, 1, rise), near: 1, far: 9000 },
      ink: [.8, .02, 1], post: { exposure: mix(.92, 1.05, hi), veil: 1 - smooth(2.44, 2.62, s), fade: 1 - smooth(.36, .49, e) },
    })
    this.w.air(v)
  }

  orbit(v, st, s, tall, px, py) {
    const x = clamp(s - 4, -.5, 5.6), i = clamp(Math.floor(x), 0, 4), k = ease(clamp(x - i)), a = ORB[i], b = ORB[i + 1], t = v.t, live = st.still ? 0 : 1, m = f => mix(f(a), f(b), k)
    const away = smooth(9.08, 9.56, s), side = tall ? 0 : m(c => c.side) * .43, wide = clamp((1.75 - st.aspect) / .5) * (tall ? 0 : 1)
    const d = m(c => c.d) * (tall ? 1.62 : 1 + wide * .16) * (1 + sin(PI * k) * .16), az = px * .16 + sin(t * .09) * .05 * live, el = -py * .08 + .06
    const U = N(V.mix(this.limb(a, tall), this.limb(b, tall), k)), alt = m(c => c.p[2]) * (1 + away * away * 260), g = [3, 4, 5].map(j => m(c => c.p[j])), R = 900, focus = [0, 0, 0], sunD = N(V.mix(N(a.sun), N(b.sun), k)), list = [], decals = []
    const eye = [sin(az) * cos(el) * d, sin(el) * d, cos(az) * cos(el) * d]
    // Each craft leaves past the camera while the next comes up from the distance.
    for (let j = 0; j < 6; j++) {
      const c = ORB[j], o = x - j; if (o < -.98 || o > .86) continue
      const name = c.id === 'work' ? null : c.id, r = o < 0 ? st.through(name || 'work') : 1, prog = clamp((st.through(name || 'work') - .16) / .56), out = o > 0 ? ease(o * 1.12) : 0, inn = o < 0 ? 1 - ease(1 + o) : 0
      const pos = [c.side * (out * 9 - inn * 15), c.y + out * 2.6 + inn * 5.5 + sin(t * .23 + j) * .05 * live, out * d * .92 - inn * 46], sway = [sin(t * .17 + j) * .03 * live - inn * .7, t * .012 * live + inn * 1.5 - out * .7, inn * .5]
      let B = M.chain(M.move(...pos), M.rot([0, 1, 0], name ? this.yaw * (1 - smooth(.10, .45, Math.abs(o))) : 0), turn(c.rot[0] + sway[0], c.rot[1] + sway[1], c.rot[2] + sway[2]))
      if (j === 0 && o < 0) { const e = ease((s - 3.56) / .42), h = this.host(s, d); B = M.chain(M.move(...V.mix(h.bay, [0, c.y, 0], e)), turn(c.rot[0] * e, c.rot[1] - (1 - e) * 1.2, c.rot[2]), M.scale(mix(.36, 1, e))) }
      if (name) { list.push(...FLEET[c.id](name === 'triagent' ? clamp((s - 3.86) / .5) * .5 + prog * .7 : prog * 1.05, t, B)); if (name === 'triagent') decals.push({ list: [['decals', 'triagent', B]], ink: [.02, 0, 1] }) }
      else { const h = M.chain(B, M.move(tall ? -1.6 : -2.7, tall ? 2.0 : 1.9, -1), turn(.22, .55 + t * .01, .1)), e = M.chain(B, M.move(tall ? 1.3 : 2.5, tall ? -2.2 : -1.7, 1.4), turn(.28, -.5 + t * .008, -.08)); list.push(...FLEET.hinvox(1, t, h), ...FLEET.exportreach(1, t, e)); decals.push({ list: [['decals', 'hinvox', h], ['decals', 'exportreach', e]], ink: [.02, 0, 1] }) }
    }
    if (s < 4.55) { const h = this.host(s, d); list.push(...this.w.ship(h.m, h.open)); decals.push({ list: [['decals', 'vb', h.m]], ink: [.8, .01, 1] }) }
    const E = { center: V.mul(U, -R * (1 + alt)), radius: R, geo: geo(U, g[0], g[1] + sin(t * .01) * 1.5, g[2] + t * .02 % 8), sunD, city: m(c => c.city || 1) }
    E.center = V.add(E.center, [0, 0, d]); const kick = m(c => c.kick)
    this.cube('cubeOrb', 'orbenv', { ...this.w.planet(E), uPl: V.mul(U, -R * (1 + alt)), uKick: kick }, s)
    Object.assign(v, E, { list, decals, reach: m(c => c.reach) + (s < 4.5 ? 4 : 0), stars: .8, sunI: 4.6, hemi: [.004, .035], cam: { eye, at: [0, 0, 0], fov: 32, sx: side, sy: tall ? .40 : 0, near: .2, far: 4000 }, post: { exposure: m(c => c.city ? 1.35 : 1), fade: smooth(3.5, 3.62, s) * (1 - smooth(9.5, 9.555, s)), scrim: this.scrim(s, tall), words: this.shade(st, tall), bloom: .08 } })
    this.w.orbit(v)
  }
  host(s, d) { // the ship with its bay open, letting the first craft go
    const e = ease((s - 3.70) / .62), m = M.chain(M.move(mix(1.2, -13, e), mix(-1.2, 9, e), mix(-7, -30, e)), turn(.10, PI + .42 + (s - 3.5) * .25, .46), M.scale(1.15), M.move(0, -4, 0)); return { m, open: smooth(3.55, 3.78, s) * (1 - smooth(4.2, 4.4, s)), bay: M.pt(m, [0, 3.2, -.2]) }
  }

  hole(v, st, s, tall, px, py) {
    const q = s < 11 ? 0 : s > 11 ? 1 : st.hold('fall'), t = v.t, near = ease((s - 10.12) / .88), end = ease(s - 11), live = st.still ? 0 : 1
    // Fall in from far away: distance shrinks by the same share for every bit of scroll.
    const far = 420, base = far * pow(21 / far, near), push = ease((q - .16) / .62), r = mix(base * mix(1, .64, push), 25.6, end), inc = mix(3.0, 2.75, q) / 21, fov = tall ? 56 : 40, az = px * .05 + sin(t * .07) * .015 * live + q * .10 - this.yaw * .4 * end, eye = [sin(az) * r, r * (inc + py * .012), cos(az) * r]
    const chart = (1 - smooth(10.45, 10.95, s)) * smooth(9.6, 9.8, s), sy = tall ? mix(.40, .34, near) : mix(0, mix(.06, .40, end), near), sx = tall ? 0 : .40 * (1 - near)
    // The ship rides ahead of the camera until the hole takes it.
    const S0 = mix(-1.6, 0, near), run = pow(clamp((q - .02) / .82), 1.12), P = tall ? SLIM : PATH, path = S0 + run * P.run, stretch = 1 + pow(run, 2.8) * 7, thin = 1 - .5 * pow(run, 2), [rad, ang] = onPath(max(path, -3), P.A0, P)
    let at = V.add(V.add(V.mul(DISC[0], cos(ang) * rad), V.mul(DISC[1], sin(ang) * rad)), V.mul(DISC[2], P.tilt * rad)); const back = V.mul(N(eye), base - 21); at = V.add(at, back)
    const gone = smooth(.90, .99, run), scale = tall ? .27 : .36
    Object.assign(v, {
      cam: { eye, at: V.mul(N([eye[0], 0, eye[2]]), .01), fov, sx, sy, near: .05, far: 3000 }, disc: DISC, glow: 1, flare: smooth(.80, .93, q) * (1 - smooth(.93, 1, q)) * .9 + smooth(.6, .8, q) * .1, stars: 1, milky: 1, chart: chart > 0 && { on: chart, ...sky(tall), hi: this.chartHi, dim: this.glow = mix(this.glow || 0, this.dim, st.still || st.filming ? 1 : .16) },
      ship: gone < 1 && s < 11.6 ? { at, back, list: this.w.ship(M.move(0, -5, 0), 0), bend: [[path, stretch, thin, scale], [P.R0, P.A0, P.f, P.w]], tilt: P.tilt, hot: 9 * (1 - smooth(.5, .8, run)), fade: (1 - gone) * smooth(10.18, 10.55, s), env: 1.5, key: 2.4 } : null,
      post: { exposure: 1.05, fade: smooth(9.565, 9.68, s), bloom: .12, scrim: this.scrim(s, tall), words: this.shade(st, tall) },
    })
    this.w.hole(v)
  }

  cube(name, prog, vals, key) { const L = this.last; if (L[name] === undefined || Math.abs(L[name] - key) > 2e-4 || this.frame % 24 === 0) { L[name] = key; this.w.cube(this.w[name], this.w.pr[prog], vals) } }

  // The words scroll over the scene, so a soft shade travels behind each block. main.js says where the blocks are.
  shade(st, tall) { const K = { pad: tall ? .86 : 0, toolkit: tall ? .88 : .94, contact: tall ? .7 : .5 }; return (this.words?.(st) || []).map(w => ({ box: w.box, soft: tall ? [.4, .14] : [.17, .24], k: (K[w.name] ?? (tall ? .91 : .85)) })) }
  // A little shade under the words, only where the picture is bright.
  scrim(s, tall) {
    return tall || s > .7 ? [.5, .5, 1, 1, 0] : [.5, -.02, .9, .24, .5 * (1 - s / .7)]
  }

  // ---- numbers for the instrument line
  readout(st) {
    const s = st.s, q2 = s < 2 ? 0 : s > 2 ? 1 : st.hold('lift'), q3 = s < 3 ? 0 : s > 3 ? 1 : st.hold('ascent'), q = s < 11 ? 0 : s > 11 ? 1 : st.hold('fall')
    const km = s < 3 ? pow(max(0, q2 - .24) / .76, 2) * 1.2 + clamp(s - 2) * 14 : s < 4 ? 14 + q3 * 180 + clamp(s - 3) * 214 : s < 9 ? 408 : 408 * pow(900, clamp((s - 9) / 1.1))
    let esc = 11.186 * sqrt(6371 / (6371 + km)); const near = ease((s - 10.12) / .88), r = 420 * pow(21 / 420, near), c = 299792.458
    if (s > 10.1) { const run = pow(clamp((q - .02) / .82), 1.12), rad = q > 0 ? max(1, onPath(run * PATH.run, 0, PATH)[0] * 21 / PATH.R0) : r, k = smooth(10.1, 10.7, s); esc = exp(mix(Math.log(esc), Math.log(c * sqrt(1 / rad)), k)); if (run >= .86) esc = c }
    const clock = line([-120, -40, 0, 64, 700, 1900, 3300, 4700, 6200, 9400, 21000, 31000, 40000], s) + (s === 2 ? q2 * 60 : 0) + (s === 3 ? q3 * 560 : 0) + (s === 11 ? q * 9000 : 0)
    const run = pow(clamp((q - .02) / .82), 1.12), lag = s < 10.4 ? 0 : (exp(smooth(10.4, 11, s) * 3 + run * 17) - 1) * 9
    return { esc, ship: clock, earth: clock + lag, gone: q > .72 || s > 11 }
  }
}
