// How each spacecraft is put together and how it moves. `k` runs 0 to 1 as its section is read.
import { M, V } from './gl.js'
import { DARK } from './craft.js'

const PI = Math.PI, TAU = PI * 2, { sin, cos, max, min } = Math
const cl = x => max(0, min(1, x)), ease = x => { x = cl(x); return x * x * x * (x * (x * 6 - 15) + 10) }
const R = (x, y, z, a) => M.rot([x, y, z], a), T = M.move

// A folding solar wing: `b` is a frame whose x axis points away from the body.
function wing(L, b, n, k, twist = 0, s = 1) {
  let m = M.chain(b, R(1, 0, 0, twist), M.scale(s)); L.push(['parts', 'yoke', m]); m = M.mul(m, T(.72, 0, 0))
  for (let i = 0; i < n; i++) { const c = ease(k * 1.7 - i * .28); m = M.mul(m, R(0, 1, 0, (1 - c) * (i === 0 ? 1.5 : i % 2 ? -3.04 : 3.04))); L.push(['parts', 'panel', m]); m = M.mul(m, T(1.66, 0, 0)) }
}
const out = (a, y, r) => M.basis([sin(a), 0, cos(a)], [0, 1, 0], [-cos(a), 0, sin(a)], [r * sin(a), y, r * cos(a)])

export const FLEET = {
  triagent(k, t, B) { const L = [['triagent', 'tri', B]]; for (let i = 0; i < 3; i++) wing(L, M.mul(B, out(i / 3 * TAU + PI / 3, -1.65, 1.42)), 3, k * 1.15 - i * .12, 1.05 + sin(t * .11) * .05); return L },
  twelfthman(k, t, B) {
    const g = (1 - ease(k * 2.2)) * .55, sew = cl((k - .34) / .5), S = M.mul(B, R(0, 1, 0, t * .05))
    return [['twelfthman', 'ballA', M.mul(S, T(0, g, 0))], ['twelfthman', 'ballB', M.mul(S, T(0, -g, 0))], ['twelfthman', 'seam', S], ...(sew > 0 ? [['twelfthman', 'stitch', S, sew]] : [])]
  },
  blog(k, t, B) {
    const L = [['blog', 'scope', B], ['blog', 'seg0', B]]
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + PI / 6, e = 1 - ease(k * 1.9 - .15 - i * .10), x = 1.07 * sin(a), y = 1.07 * cos(a); L.push(['blog', 'seg' + (i + 1), M.chain(B, T(x * (1 + e * .22), y * (1 + e * .22), e * (.10 + .05 * (i % 3))), R(cos(i * 2.4 + 1), sin(i * 2.4 + 1), 0, e * .42))]) }
    return L
  },
  selfrag(k, t, B) {
    const spin = t * .07 + k * .9, L = [['selfrag', 'ring', M.mul(B, R(0, 1, 0, spin))], ['selfrag', 'hub', M.mul(B, R(0, 1, 0, -spin * .4))]]
    for (const s of [0, PI]) wing(L, M.chain(B, R(0, 1, 0, .4), out(s, -1.02, .42)), 2, 1, 1.2, .62); return L
  },
  crag(k, t, B) {
    const L = [['crag', 'rack', B]], slot = i => M.mul(R(0, 0, 1, -(i * PI / 2 + PI / 4)), T(0, 1.05, 0)), go = ease((k - .16) / .5), come = 1 - ease((k - .42) / .5)
    for (let i = 0; i < 4; i++) { const m = M.mul(B, slot(i)); if (i !== 0) L.push(['crag', 'can', m], ['crag', 'lampbar', m]) }
    if (go < .995) L.push(['crag', 'can', M.chain(B, slot(0), T(go * 1.3, go * 6.4, -go * 3.2), M.rot([.5, .3, 1], go * 1.7))])
    if (come < .995) { const m = M.chain(B, slot(0), T(-come * 1.2, come * 7.5, come * 2.6), R(0, 1, 0, come * 1.6)); L.push(['crag', 'can', m], ['crag', 'lampbar', m]) }
    for (const s of [0, PI]) wing(L, M.chain(B, R(0, 0, 1, s), T(1.0, 0, 0)), 2, 1, (s ? -1 : 1) * (.35 + sin(t * .1) * .04)); return L
  },
  hinvox(k, t, B) { const L = [['work', 'comsat', B]]; for (const s of [0, PI]) wing(L, M.chain(B, R(0, 0, 1, s), T(.8, 0, 0)), 3, 1, s ? -.5 : .5); return L },
  exportreach(k, t, B) { const L = [['work', 'box', B]]; for (const s of [-1, 1]) wing(L, M.chain(B, T(-.5, 0, s * .8), R(0, 1, 0, -s * PI / 2)), 2, 1, .9 * s, .8); return L },
}
