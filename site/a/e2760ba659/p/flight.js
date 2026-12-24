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
// Turning one direction into another the short way, and the parts of a rotation.
const slerp = (a, b, k) => { const w = Math.acos(clamp(V.dot(a, b), -1, 1)); if (w < 1e-4) return N(V.mix(a, b, k)); const q = sin(w); return N(V.add(V.mul(a, sin((1 - k) * w) / q), V.mul(b, sin(k * w) / q))) }
const between = (a, b) => { const c = V.cross(a, b), l = V.len(c); return l < 1e-7 ? M.id() : M.rot(c, Math.atan2(l, V.dot(a, b))) }
const flip = m => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1], spin = m => [m[0], m[1], m[2], 0, m[4], m[5], m[6], 0, m[8], m[9], m[10], 0, 0, 0, 0, 1], m3 = m => [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]
const less = (m, k) => { const a = [m[6] - m[9], m[8] - m[2], m[1] - m[4]], l = V.len(a); return l < 1e-7 ? M.id() : M.rot(a, Math.atan2(l, m[0] + m[5] + m[10] - 1) * k) } // a share of a rotation
const MID = [0, 4, 0], axis = (m, i) => N([m[i * 4], m[i * 4 + 1], m[i * 4 + 2]])
// The ship between two poses, both seen from the camera: it comes nearer by an equal share at every step and rolls one way only.
function glide(a, b, k, near) {
  const pa = M.pt(a, MID), pb = M.pt(b, MID), sa = V.len(a.slice(4, 7)), sb = V.len(b.slice(4, 7)), p = V.mul(slerp(N(pa), N(pb), k), exp(mix(Math.log(V.len(pa)), Math.log(V.len(pb)), near)))
  const side = y => { const f = N(V.mad([0, 0, 1], y, -y[2])); return [f, V.cross(y, f)] }, roll = m => { const [f, g] = side(axis(m, 1)), z = axis(m, 2); return Math.atan2(V.dot(z, g), V.dot(z, f)) }
  const ra = roll(a), d = ((roll(b) - ra) % (2 * PI) + 2 * PI) % (2 * PI), y = slerp(axis(a, 1), axis(b, 1), k), [f, g] = side(y), r = ra + d * k, z = V.add(V.mul(f, cos(r)), V.mul(g, sin(r)))
  return M.chain(M.basis(V.cross(y, z), y, z, p), M.scale(exp(mix(Math.log(sa), Math.log(sb), near))), M.move(...V.mul(MID, -1)))
}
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

export class Flight {
  constructor(world) { this.w = world; this.intro = 0; this.lamps = 1; this.row = 1; this.yaw = this.yawV = 0; this.held = false; this.last = {} }

  // Limb of the planet as composed for a chapter's own camera; kept fixed while that camera drifts.
  limb(c, tall) { const [tau, alpha, alt] = c.p, d = Math.acos(1 / (1 + alt)), e = (alpha + (tall ? 4 : 0)) * D - d, k = tau * (tall ? .5 : 1) * D; return N([sin(k) * cos(e), cos(k) * cos(e), -sin(e)]) }

  // Compass heading per chapter. All of them are measured from the same axis, and each takes the short way from the last.
  heading(tall) {
    const K = tall ? 'tall' : 'wide'; this.heads = this.heads || {}; if (this.heads[K]) return this.heads[K]
    let last = null; return this.heads[K] = ORB.map(c => { const n = this.limb(c, tall); let h = c.p[3]; if (Math.abs(n[1]) <= .9) { const e = N(V.cross([0, 1, 0], n)), f = N(V.cross([0, 0, -1], n)), u = V.cross(n, f); h += Math.atan2(V.dot(e, u), V.dot(e, f)) } if (last !== null) h += Math.round((last - h) / (2 * PI)) * 2 * PI; return last = h })
  }

  render(st) {
    const s = st.s, t = st.t, tall = st.portrait, w = this.w, px = st.still ? 0 : st.pointer.x, py = st.still ? 0 : st.pointer.y, f = this.frame = (this.frame || 0) + 1
    if (this.tall !== tall) { this.tall = tall; w.layout(tall) }
    if (!this.held) { const dt = min(st.dt || 0, .05), near = Math.abs(s - Math.round(s)); this.yaw += this.yawV * dt; this.yawV *= exp(-dt * 1.7); if (near > .22) this.yaw *= exp(-dt * 7) } // a craft keeps turning after you let go
    const v = { t, frame: f % 64, post: {} }
    v.wall = this.wall?.pose(st, s, s >= 9.4 && s < 11 ? this.lens(st, s, tall, px, py) : null) || null
    if (s < 2.42) this.pad(v, st, s, tall, px, py)
    else if (s <= 3) this.air(v, st, s, tall, px, py)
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
      mirror: 1 - smooth(38, 66, c.eye[1]), ink: [.8, this.ink ?? .05, 1], post: { exposure: mix(1, .56, fire), veil: clamp((u - .02) / .40), drift: u, scrim: this.scrim(s, tall), words: this.shade(st, tall) },
    })
    this.w.pad(v)
  }

  air(v, st, s, tall, px, py) {
    const Q = s < 3 ? 0 : st.hold('ascent'), q = min(1, Q / .70), c = clamp((Q - .60) / .40), t = v.t, live = st.still ? 0 : 1 // q: boosters, core, ship alone. c: the climb out of the air
    const rise = s < 3 ? (s - 2.42) / .58 * .12 : .12 + q * .88
    const top = mix(18, -640, pow(rise, 1.15)) - 5600 * pow(c, 1.9), hi = smooth(.45, 1, rise), tilt = mix(.10, .62, smooth(.1, 1, rise)), bs = smooth(.30, .60, q), cs = smooth(.70, .98, q), lost = cs + pow(c, 1.5) * 7
    const B = M.chain(M.move(0, 6, 0), M.rot([0, 0, 1], -tilt), M.move(0, -12 - cs * 6.2, 0)), drift = bs * bs
    const boost = [-1, 1].map(i => bs > 0 ? M.chain(M.move(i * (bs * 5 + drift * 3), -drift * 17, i * drift * 2.5), M.move(i * STACK.booster, 6, 0), M.rot([.15 * i, .2, -i], drift * .75), M.move(-i * STACK.booster, -6, 0)) : null)
    const core = cs > 0 ? M.chain(M.move(lost * 1.2, -lost * lost * 15 - lost * 2, 0), M.move(0, 7, 0), M.rot([.2, 0, 1], lost * lost * .28), M.move(0, -7, 0)) : undefined
    const az = mix(26, -34, smooth(0, 1, rise)) * D + px * .10 + sin(t * .1) * .02 * live, el = (mix(6, 12.5, smooth(.08, .45, rise)) - mix(0, 6, smooth(.55, 1, rise)) - py * 4) * D, d = (tall ? 96 : 66) * mix(1.05, mix(1, .74, cs), smooth(.1, .5, rise))
    const sunD = N([-.88, mix(.10, .16, hi), -.36]), band = mix(.11, .030, hi), burn = 1 - smooth(.20, .31, q), coreOn = 1 - smooth(.60, .68, q), shipOn = smooth(.86, .97, q) * (1 - smooth(.62, .84, c)), dn = [-B[4], -B[5], -B[6]], P = [], fl = (.95 + .05 * sin(t * 41))
    if (burn > .01) for (const i of [-1, 1]) P.push({ o: M.pt(B, [i * STACK.booster, 0, 0]), d: dn, len: 30, gain: 4.4 * burn * fl, r0: .42, r1: 2.4, core: 3 })
    if (coreOn > .01) P.push({ o: M.pt(B, [0, 0, 0]), d: dn, len: 24, gain: 4 * coreOn * fl, r0: .55, r1: 2.2, core: 4, dia: 1.7 })
    const fire = max(burn, coreOn * .5) * .8, glow = mix(.34, .22, hi)
    const A = {
      base: B, boost: q < .72 ? boost : null, core: lost > 3.2 ? null : core, fire, sunD, sunOn: 1, band, glow, deck: [top - 185, top], off: [t * .0006, rise * .10 + c * .06], stars: smooth(.4, .9, rise), plumes: P, ink: [.8, .02, 1],
      cyl: bs > .02 ? null : new Float32Array([0, 0, 1, 24, -STACK.booster, 0, .72, 14.4, STACK.booster, 0, .72, 14.4]), cam: { eye: [sin(az) * cos(el) * d, sin(el) * d + 3, cos(az) * cos(el) * d], at: [0, 3, 0], fov: tall ? 38 : 34, sx: 0, sy: (tall ? .06 : 0) - .12 * smooth(.5, 1, rise), near: 1, far: 9000 },
      post: { exposure: mix(.92, 1.05, hi), veil: 1 - clamp((s - 2.42) / .46), drift: s - 2 },
    }
    if (c > 0) return this.climb(v, st, c, shipOn * fl, A, tall, px, py)
    if (shipOn > .01) P.push({ o: M.pt(B, [0, STACK.ship - 1, 0]), d: dn, len: 26, gain: 2.4 * shipOn * fl, r0: .5, r1: 4.6, core: 7 })
    this.cube('cubeAir', 'airenv', { uSunD: sunD, uBand: band, uGlowS: glow, uSunOn: 1, uDip: 0, uFill: 0 }, s + q)
    this.w.air(Object.assign(v, A))
  }

  // Out of the air in one take. Both ends are known: the view over the clouds (A) and the first view in orbit (O).
  // The rocket, the horizon and the sun move from one to the other as the camera sees them, while the horizon sinks and bends.
  climb(v, st, c, burn, A, tall, px, py) {
    const O = this.space(st, 3, tall, px, py, v.t), VA = M.look(A.cam.eye, A.cam.at), VB = M.look(O.eye, [0, 0, 0]), RA = spin(VA), RB = spin(VB), back = flip(RB)
    const k = ease(c), up = ease(clamp(c * 1.06)), R = O.R
    const pose = M.mul(M.inv(VB), glide(M.chain(VA, A.base, M.move(0, STACK.ship, 0)), M.mul(VB, this.host(3).m), k, ease(clamp(c * 1.15 - .15)))), size = V.len(pose.slice(4, 7)), base = M.mul(pose, M.move(0, -STACK.ship, 0))
    const U = M.dir(back, slerp(M.dir(RA, [0, 1, 0]), M.dir(RB, O.U), k)), sunD = M.dir(back, slerp(M.dir(RA, A.sunD), M.dir(RB, O.sunD), k))
    const dip = Math.acos(1 / (1 + O.alt)) * up, alt = max(1 / cos(dip) - 1, 1e-6)
    const Q0 = M.mul(flip(RA), RB), deck = M.mul(between(N(M.dir(Q0, U)), [0, 1, 0]), Q0), turnG = between(O.U, U), g = O.geo, geoU = [0, 3, 6].flatMap(i => M.dir(turnG, [g[i], g[i + 1], g[i + 2]]))
    const centre = V.add(V.mul(U, -R * (1 + alt)), V.mix(O.eye, [0, 0, O.d], k)), dn = N([-pose[4], -pose[5], -pose[6]]), list = this.w.ship(pose, 0), mid = M.pt(pose, MID)
    if (A.core) list.push(['rocket', 'core', M.mul(base, A.core)])
    const E = { center: centre, radius: R, geo: geoU, sunD, city: 1 }, sky = { uSunA: M.dir(deck, sunD), uBand: A.band, uGlowS: A.glow, uSunOn: 1, uDip: dip, uFill: 0 }
    this.cube('cubeAir', 'airenv', { ...sky, uSunD: sky.uSunA }, 3 + c, m3(deck)); this.cube('cubeOrb', 'orbenv', { ...this.w.planet(E), uPl: V.mul(U, -R * (1 + alt)), uKick: O.kick }, 3 + c)
    this.w.climb(Object.assign(v, E, sky, {
      list, dip, deckM: m3(deck), starM: m3(less(Q0, 1 - k)), mix: [smooth(.26, .62, c), smooth(.36, .66, c), smooth(0, .28, c)], stars: mix(A.stars, .8, k), envK: smooth(.15, .85, c), hemi: [mix(.02, .004, k), mix(.10, .035, k)], focus: mid, reach: mix(20, 11, k),
      deck: A.deck, off: A.off, from: A.cam.eye, toDeck: M.chain(M.move(...A.cam.eye), deck, M.move(...V.mul(O.eye, -1))), gone: [mix(9000, 1200, smooth(.08, .60, c)), mix(17000, 5600, smooth(.08, .66, c))], cloud: 1 - smooth(.62, .86, c), haze: smooth(.05, .5, c),
      plumes: burn > .01 ? [{ o: M.pt(pose, [0, -1, 0]), d: dn, len: 26 * size, gain: 2.4 * burn, r0: .5 * size, r1: 4.6 * size, core: 7 }] : null, decals: [{ list: [['decals', 'vb', pose]], ink: [.8, mix(.02, .01, k), 1] }],
      cam: { eye: O.eye, at: [0, 0, 0], fov: mix(A.cam.fov, O.fov, k), sx: mix(A.cam.sx, O.sx, k), sy: mix(A.cam.sy, O.sy, k), near: .2, far: 4000 }, post: { exposure: mix(A.post.exposure, O.exposure, k), bloom: mix(.09, .08, k), scrim: [.5, .5, 1, 1, 0], words: this.shade(st, tall) },
    }))
  }

  // Where the camera, the Earth and the sun are for a place in the chapters above it.
  space(st, s, tall, px, py, t) {
    const x = clamp(s - 4, -.5, 5.6), i = clamp(Math.floor(x), 0, 4), k = ease(clamp(x - i)), a = ORB[i], b = ORB[i + 1], live = st.still ? 0 : 1, m = f => mix(f(a), f(b), k), H = this.heading(tall)
    const away = smooth(9.08, 9.56, s), wide = clamp((1.75 - st.aspect) / .5) * (tall ? 0 : 1), d = m(c => c.d) * (tall ? 1.62 : 1 + wide * .32) * (1 + sin(PI * k) * .16), L = this.lens(st, s, tall, px, py), R = 900
    const U = N(V.mix(this.limb(a, tall), this.limb(b, tall), k)), alt = m(c => c.p[2]) * (1 + away * away * 260), sunD = N(V.mix(N(a.sun), N(b.sun), k))
    return { x, m, d, eye: [sin(L.az) * cos(L.el) * d, sin(L.el) * d, cos(L.az) * cos(L.el) * d], U, alt, R, sunD, geo: geo(U, mix(H[i], H[i + 1], k), m(c => c.p[4]) + sin(t * .01) * 1.5 * live, m(c => c.p[5]) + sin(t * .006) * 3 * live), kick: m(c => c.kick), fov: L.fov, sx: L.sx ?? (tall ? 0 : m(c => c.side) * .43), sy: L.sy, exposure: L.exposure ?? m(c => c.city ? 1.35 : 1) }
  }
  // Camera angles and lens. After the last satellites they turn, without a break, into the view of the black hole.
  lens(st, s, tall, px, py) {
    const t = st.t, live = st.still ? 0 : 1, a = { az: px * .16 + sin(t * .09) * .05 * live, el: -py * .08 + .06, fov: 32, sy: tall ? .40 : 0 }; if (s <= 9) return a
    const q = s < 11 ? 0 : s > 11 ? 1 : st.hold('fall'), near = this.near(st, s), end = ease(s - 11), k = ease((s - 9.04) / .90)
    const b = { az: px * .05 + sin(t * .07) * .015 * live + q * .10 - this.yaw * .4 * end, el: Math.atan(mix(3.0, 2.75, q) / 21 + py * .012), fov: tall ? 56 : 40, sx: tall ? 0 : .40 * (1 - near), sy: tall ? mix(.40, .34, near) : mix(0, mix(.06, .40, end), near) }
    return { az: mix(a.az, b.az, k), el: mix(a.el, b.el, k), fov: mix(a.fov, b.fov, k), sx: mix(tall ? 0 : -.43, b.sx, k), sy: mix(a.sy, b.sy, k), exposure: mix(1.35, 1.05, k) }
  }
  near(st, s) { return s < 10 ? 0 : ease((s === 10 ? smooth(.62, 1, st.hold('toolkit')) * .24 : .24 + (s - 10) * .76)) }

  orbit(v, st, s, tall, px, py) {
    const t = v.t, live = st.still ? 0 : 1, O = this.space(st, s, tall, px, py, t), { x, m, d, U, alt, R, sunD } = O, list = [], decals = []
    // Each craft leaves past the camera while the next comes up from the distance.
    for (let j = 0; j < 6; j++) {
      const c = ORB[j], o = x - j; if (o < -.995 || o > .98 || (j === 0 && s < 3.5)) continue
      const name = c.id === 'work' ? null : c.id, prog = clamp((st.through(name || 'work') - .16) / .56), out = o > 0 ? ease(o * (name ? 1.12 : 1.95)) : 0, inn = o < 0 ? 1 - ease(1 + o) : 0; if (out > .995) continue
      const away = d * pow(20, inn), bob = c.y + sin(t * .23 + j) * .05 * live, pos = [c.side * (out * 9 - inn * .25 * away), bob + out * 2.6 + inn * .10 * away, out * d * .92 + d - away], sway = [sin(t * .17 + j) * .03 * live - inn * .7, sin(t * .052 + j * 1.7) * .16 * live + inn * 1.5 - out * .7, inn * .5]
      let at = pos, rot = V.add(c.rot, sway), size = smooth(-1, -.84, o)
      if (j === 0 && o < 0) { const e = ease((s - 3.56) / .44); at = V.mix(this.host(s).bay, [0, bob, 0], e); rot = [(c.rot[0] + sway[0] + inn * .7) * e, c.rot[1] + (sway[1] - inn * 1.5) * e - (1 - e) * 1.2, c.rot[2]]; size = mix(.36, 1, e) * smooth(3.5, 3.60, s) } // out of the open bay: the way there ends in exactly the pose it then keeps
      const B = M.chain(M.move(...at), M.rot([0, 1, 0], name ? this.yaw * (1 - smooth(.10, .45, Math.abs(o))) : 0), turn(...rot), M.scale(size))
      if (name) { list.push(...FLEET[c.id](name === 'triagent' ? (clamp((s - 3.86) / .5) * .5 + prog * .7) * smooth(3.80, 4, s) : prog * 1.05, t, B)); if (name === 'triagent') decals.push({ list: [['decals', 'triagent', B]], ink: [.02, 0, 1] }) }
      else { const h = M.chain(B, M.move(tall ? -1.6 : -2.7, tall ? 2.0 : 1.9, -1), turn(.22, .55 + sin(t * .045) * .16 * live, .1)), e = M.chain(B, M.move(tall ? 1.3 : 2.5, tall ? -2.2 : -1.7, 1.4), turn(.28, -.5 + sin(t * .038 + 1) * .15 * live, -.08)); list.push(...FLEET.hinvox(1, t, h), ...FLEET.exportreach(1, t, e)); decals.push({ list: [['decals', 'hinvox', h], ['decals', 'exportreach', e]], ink: [.02, 0, 1] }) }
    }
    let plumes = null
    if (s < 4.92) { const h = this.host(s); if (h.burn > .01) plumes = [{ o: M.pt(h.m, [0, -1, 0]), d: N([-h.m[4], -h.m[5], -h.m[6]]), len: 24, gain: 2 * h.burn * (.95 + .05 * sin(t * 41)), r0: .58, r1: 4.2, core: 7 }]; list.push(...this.w.ship(h.m, h.open)); decals.push({ list: [['decals', 'vb', h.m]], ink: [.8, .01, 1] }) }
    const E = { center: V.add(V.mul(U, -R * (1 + alt)), [0, 0, d]), radius: R, geo: O.geo, sunD, city: m(c => c.city || 1) }, alone = 1 - smooth(3.55, 3.95, s)
    this.cube('cubeOrb', 'orbenv', { ...this.w.planet(E), uPl: V.mul(U, -R * (1 + alt)), uKick: O.kick }, s)
    Object.assign(v, E, { list, decals, plumes, reach: m(c => c.reach) + 4 * (1 - smooth(4.3, 4.6, s)), focus: V.mul(M.pt(this.host(s).m, MID), alone), stars: .8, sunI: 4.6, sunFar: pow(30, smooth(9.06, 9.46, s)), sunOn: 1 - smooth(9.30, 9.54, s), hemi: [.004, .035], cam: { eye: O.eye, at: [0, 0, 0], fov: O.fov, sx: O.sx, sy: O.sy, near: .2, far: 4000 }, post: { exposure: O.exposure, scrim: this.scrim(s, tall), words: this.shade(st, tall), bloom: mix(.08, .12, smooth(9.04, 9.56, s)) } })
    this.w.orbit(v)
  }
  host(s) { // the ship with its bay open lets the first craft go, then lights its engine again and climbs out of view
    const e = ease((s - 3.66) / .66), f = ease((s - 4.06) / .86), at = V.mix([mix(1.2, -13, e), mix(-1.2, 9, e), mix(-7, -30, e)], [-64, 150, -400], f * f)
    const m = M.chain(M.move(...at), turn(.10, PI + .42 + (s - 3.5) * .25, .46), M.scale(1.15), M.move(0, -4, 0)); return { m, open: smooth(3.55, 3.78, s) * (1 - smooth(4.2, 4.4, s)), bay: M.pt(m, [0, 3.2, -.2]), burn: smooth(4.10, 4.30, s) }
  }

  hole(v, st, s, tall, px, py) {
    const q = s < 11 ? 0 : s > 11 ? 1 : st.hold('fall'), t = v.t, near = this.near(st, s), end = ease(s - 11), L = this.lens(st, s, tall, px, py), seen = smooth(9.57, 9.96, s)
    // Fall in from far away: distance shrinks by the same share for every bit of scroll. At first the hole is so far that it bends nothing.
    const far = 420 * pow(2000, 1 - smooth(9.56, 9.99, s)), base = far * pow(21 / 420, near), push = ease((q - .16) / .62), r = mix(base * mix(1, .64, push), 25.6, end), eye = [sin(L.az) * r, r * Math.tan(L.el), cos(L.az) * r]
    // The ship rides ahead of the camera until the hole takes it.
    const S0 = -7.5 * (1 - ease(clamp((s - 10.16) / .80))), run = pow(clamp((q - .02) / .82), 1.12), P = tall ? SLIM : PATH, path = S0 + run * P.run, stretch = 1 + pow(run, 2.8) * 7, thin = 1 - .5 * pow(run, 2), [rad, ang] = onPath(max(path, -3), P.A0, P)
    let at = V.add(V.add(V.mul(DISC[0], cos(ang) * rad), V.mul(DISC[1], sin(ang) * rad)), V.mul(DISC[2], P.tilt * rad)); const back = V.mul(N(eye), base - 21); at = V.add(at, back)
    const gone = smooth(.90, .99, run), scale = tall ? .27 : .36
    Object.assign(v, {
      cam: { eye, at: V.mul(N([eye[0], 0, eye[2]]), .01), fov: L.fov, sx: L.sx, sy: L.sy, near: .05, far: 3000 }, disc: DISC, glow: 1, flare: smooth(.80, .93, q) * (1 - smooth(.93, 1, q)) * .9 + smooth(.6, .8, q) * .1, starG: [mix(2.08, 3, seen), mix(.72, 1.2, seen), mix(.27, .5, seen)], starK: mix(1, .7, seen), milky: seen,
      ship: gone < 1 && s < 11.6 && S0 > -7.4 ? { at, back, list: this.w.ship(M.move(0, -5, 0), 0), bend: [[path, stretch, thin, scale], [P.R0, P.A0, P.f, P.w]], tilt: P.tilt, hot: 9 * (1 - smooth(.5, .8, run)), fade: 1 - gone, env: 1.5, key: 2.4 } : null,
      post: { exposure: L.exposure, bloom: .12, scrim: this.scrim(s, tall), words: this.shade(st, tall) },
    })
    this.w.hole(v)
  }

  cube(name, prog, vals, key, rot) { const L = this.last; if (L[name] === undefined || Math.abs(L[name] - key) > 2e-4 || this.frame % 24 === 0) { L[name] = key; this.w.cube(this.w[name], this.w.pr[prog], vals, rot) } }

  // The words scroll over the scene, so a soft shade travels behind each block. main.js says where the blocks are.
  shade(st, tall) { const K = { pad: tall ? .86 : 0, work: .94, contact: tall ? .7 : .5 }; return (this.words?.(st) || []).map(w => ({ box: w.box, soft: tall ? [.4, .14] : [.17, .24], k: (K[w.name] ?? (tall ? .91 : .85)) })) }
  // A little shade under the words, only where the picture is bright.
  scrim(s, tall) {
    return tall || s > .7 ? [.5, .5, 1, 1, 0] : [.5, -.02, .9, .24, .5 * (1 - s / .7)]
  }

  // ---- numbers for the instrument line
  readout(st) {
    const s = st.s, q2 = s < 2 ? 0 : s > 2 ? 1 : st.hold('lift'), q3 = s < 3 ? 0 : s > 3 ? 1 : st.hold('ascent'), q = s < 11 ? 0 : s > 11 ? 1 : st.hold('fall')
    const km = s < 3 ? pow(max(0, q2 - .24) / .76, 2) * 1.2 + clamp(s - 2) * 12.8 : s < 9 ? 14 + min(1, q3 / .7) * 86 + ease((q3 - .60) / .40) * 308 : 408 * pow(900, clamp((s - 9) / 1.1))
    let esc = 11.186 * sqrt(6371 / (6371 + km)); const near = this.near(st, s), r = 420 * pow(21 / 420, near), c = 299792.458
    if (s > 10.1) { const run = pow(clamp((q - .02) / .82), 1.12), rad = q > 0 ? max(1, onPath(run * PATH.run, 0, PATH)[0] * 21 / PATH.R0) : r, k = smooth(10.1, 10.7, s); esc = exp(mix(Math.log(esc), Math.log(c * sqrt(1 / rad)), k)); esc = mix(esc, c, smooth(.66, .86, run)) }
const T0 = [-120, -40, 0, 64, 700, 1900, 3300, 4700, 6200, 9400, 21000, 31000, 40000], T1 = [...T0]; T1[2] = 60; T1[3] = 640; T1[10] = 24000; T1[11] = 40000
    const i = min(12, Math.floor(s)), clock = s === i ? mix(T0[i], T1[i], { 2: q2, 3: q3, 10: st.hold('toolkit'), 11: q }[i] || 0) : mix(T1[i], T0[i + 1], s - i)
    const run = pow(clamp((q - .02) / .82), 1.12), lag = s < 10.4 ? 0 : (exp(smooth(10.4, 11, s) * 3 + run * 17) - 1) * 9
    return { esc, ship: clock, earth: clock + lag, gone: q > .72 || s > 11 }
  }
}
