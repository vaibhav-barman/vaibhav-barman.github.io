// A small modelling kit: lathes, rounded boxes, struts, tubes, extrusions.
// Everything is deterministic, so the shading baked offline lines up vertex for vertex.
import { M, V } from './gl.js'

const TAU = Math.PI * 2, { sin, cos, hypot, max, min, round, floor } = Math

export class Kit {
  constructor() { this.P = []; this.N = []; this.U = []; this.X = []; this.I = []; this.nodes = {}; this.S = [M.id()]; this.T = this.S[0]; this.m = 0; this.k = 0; this.r = 77 }
  rnd() { this.r = this.r * 16807 % 2147483647; return this.r / 2147483647 }
  at(m, f) { this.S.push(this.T = M.mul(this.T, m)); f(this); this.S.pop(); this.T = this.S[this.S.length - 1]; return this }
  move(x, y, z, f) { return this.at(M.move(x, y, z), f) }
  turn(ax, a, f) { return this.at(M.rot(ax, a), f) }
  node(name, f) { const s = this.I.length; this.r = 77; f(this); this.nodes[name] = [s, this.I.length - s]; return this }
  as(m) { this.m = m; return this }
  // Local frame on the outside of a cylinder: x along the surface, y up, z outward.
  onCyl(a, y, r, f) { return this.at(M.basis([cos(a), 0, -sin(a)], [0, 1, 0], [sin(a), 0, cos(a)], [r * sin(a), y, r * cos(a)]), f) }
  v(p, n, u, w) {
    const T = this.T, i = this.P.length / 3, a = T[0] * n[0] + T[4] * n[1] + T[8] * n[2], b = T[1] * n[0] + T[5] * n[1] + T[9] * n[2], c = T[2] * n[0] + T[6] * n[1] + T[10] * n[2], l = 127 / (hypot(a, b, c) || 1)
    this.P.push(T[0] * p[0] + T[4] * p[1] + T[8] * p[2] + T[12], T[1] * p[0] + T[5] * p[1] + T[9] * p[2] + T[13], T[2] * p[0] + T[6] * p[1] + T[10] * p[2] + T[14])
    this.N.push(round(a * l), round(b * l), round(c * l), 127); this.U.push(u, w); this.X.push(this.m, this.k & 255)
    return i
  }
  quad(a, b, c, d) { this.I.push(a, b, c, a, c, d) }
  tri(a, b, c) { // wound to face the way its normals point
    const { P, N } = this, s = k => P[b * 3 + k] - P[a * 3 + k], t = k => P[c * 3 + k] - P[a * 3 + k]
    const x = s(1) * t(2) - s(2) * t(1), y = s(2) * t(0) - s(0) * t(2), z = s(0) * t(1) - s(1) * t(0)
    const f = k => N[a * 4 + k] + N[b * 4 + k] + N[c * 4 + k]
    x * f(0) + y * f(1) + z * f(2) >= 0 ? this.I.push(a, b, c) : this.I.push(a, c, b)
  }

  // Profile [r, y] from bottom to top is seen from outside; `flip` shows the inside.
  lathe(prof, { seg = 64, a0 = 0, a1 = TAU, crease = .55, flip = false, ref, v0 = 0 } = {}) {
    this.k++
    const n = prof.length, R = ref ?? max(...prof.map(p => p[0])), sg = flip ? -1 : 1, sn = [], rows = [], ab = []
    for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = hypot(dr, dy) || 1; sn.push([dy / l * sg, -dr / l * sg]) }
    const smooth = i => i > 0 && i < n - 1 && sn[i - 1][0] * sn[i][0] + sn[i - 1][1] * sn[i][1] > cos(crease)
    let w = v0
    for (let i = 0; i < n - 1; i++) {
      const l = hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]), avg = j => { const x = sn[j - 1][0] + sn[j][0], y = sn[j - 1][1] + sn[j][1], h = hypot(x, y); return [x / h, y / h] }
      let a
      if (smooth(i)) a = ab[i - 1][1]; else { rows.push([prof[i], sn[i], w]); a = rows.length - 1 }
      w += l; rows.push([prof[i + 1], smooth(i + 1) ? avg(i + 1) : sn[i], w]); ab.push([a, rows.length - 1])
    }
    const base = rows.map(([p, m, vv]) => { let f; for (let j = 0; j <= seg; j++) { const a = a0 + (a1 - a0) * j / seg, s = sin(a), c = cos(a), i = this.v([p[0] * s, p[1], p[0] * c], [m[0] * s, m[1], m[0] * c], a * R, vv); if (!j) f = i } return f })
    for (const [a, b] of ab) for (let j = 0; j < seg; j++) { const A = base[a] + j, B = base[b] + j; flip ? this.quad(A, B, B + 1, A + 1) : this.quad(A, A + 1, B + 1, B) }
    return this
  }
  cyl(r, y0, y1, o = {}) { const n = o.rows ?? 1, p = []; for (let i = 0; i <= n; i++) p.push([(o.r2 === undefined ? r : r + (o.r2 - r) * i / n), y0 + (y1 - y0) * i / n]); return this.lathe(p, o) }
  cap(r, y, up = true, o = {}) { return this.lathe(up ? [[r, y], [o.r0 ?? 0, y]] : [[o.r0 ?? 0, y], [r, y]], o) }
  rod(r, y0, y1, o = {}) { const b = min(r * .3, o.bev ?? r * .2); return this.lathe([[0, y0], [r - b, y0], [r, y0 + b], [r, y1 - b], [r - b, y1], [0, y1]], { seg: 20, crease: .9, ...o }) }
  ball(r, o = {}) { const n = o.rows ?? 24, t0 = o.t0 ?? 0, t1 = o.t1 ?? Math.PI, p = []; for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; p.push([max(0, r * sin(t)), -r * cos(t)]) } return this.lathe(p, { crease: 1, ...o }) }
  torus(R, r, { seg = 64, sr = 10, a0 = 0, a1 = TAU } = {}) { const p = []; for (let i = 0; i <= sr; i++) { const t = i / sr * TAU - Math.PI; p.push([R + r * cos(t), r * sin(t)]) } return this.lathe(p, { seg, a0, a1, crease: 2, ref: R }) }

  // Box with chamfered edges whose normals blend, so edges catch the light like real ones.
  box(w, h, d, b = .02) {
    this.k++
    const id = [], X = w / 2, Y = h / 2, Z = d / 2; b = min(b, X * .9, Y * .9, Z * .9)
    for (let c = 0; c < 8; c++) {
      const sx = c & 1 ? 1 : -1, sy = c & 2 ? 1 : -1, sz = c & 4 ? 1 : -1
      id.push(this.v([sx * X, sy * (Y - b), sz * (Z - b)], [sx, 0, 0], sz * Z, sy * Y), this.v([sx * (X - b), sy * Y, sz * (Z - b)], [0, sy, 0], sx * X, sz * Z), this.v([sx * (X - b), sy * (Y - b), sz * Z], [0, 0, sz], sx * X, sy * Y))
    }
    const q = (a, b2, c, d2) => { this.tri(a, b2, c); this.tri(a, c, d2) }, g = (c, f) => id[c * 3 + f]
    for (const s of [0, 1]) { q(g(s, 0), g(s + 2, 0), g(s + 6, 0), g(s + 4, 0)); q(g(s * 2, 1), g(s * 2 + 1, 1), g(s * 2 + 5, 1), g(s * 2 + 4, 1)); q(g(s * 4, 2), g(s * 4 + 1, 2), g(s * 4 + 3, 2), g(s * 4 + 2, 2)) }
    for (let c = 0; c < 8; c++) {
      this.tri(g(c, 0), g(c, 1), g(c, 2))
      if (!(c & 1)) q(g(c, 1), g(c | 1, 1), g(c | 1, 2), g(c, 2))
      if (!(c & 2)) q(g(c, 0), g(c | 2, 0), g(c | 2, 2), g(c, 2))
      if (!(c & 4)) q(g(c, 0), g(c | 4, 0), g(c | 4, 1), g(c, 1))
    }
    return this
  }
  strut(a, b, r = .04, seg = 7) { const d = V.sub(b, a), l = V.len(d), y = V.mul(d, 1 / l), x = V.norm(V.cross(Math.abs(y[1]) < .95 ? [0, 1, 0] : [1, 0, 0], y)), z = V.cross(x, y); return this.at(M.basis(x, y, z, a), () => this.lathe([[r, 0], [r, l]], { seg })) }
  struts(list, r, seg) { for (const [a, b, q] of list) this.strut(a, b, q ?? r, seg); return this }
  tube(pts, r = .04, seg = 8) { // smooth pipe through points
    this.k++
    const n = pts.length, at = t => { const i = min(n - 2, floor(t)), f = t - i, p = j => pts[max(0, min(n - 1, j))], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]; return [0, 1, 2].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)) }
    const N = (n - 1) * 6; let x = [1, 0, 0], last = null, w = 0, prev = at(0)
    for (let i = 0; i <= N; i++) {
      const p = at(i / 6), q = at(min(n - 1, i / 6 + .05)), o = at(max(0, i / 6 - .05)), y = V.norm(V.sub(q, o)); w += V.len(V.sub(p, prev)); prev = p
      if (!i && Math.abs(y[0]) > .9) x = [0, 0, 1]
      x = V.norm(V.sub(x, V.mul(y, V.dot(x, y)))); const z = V.cross(x, y); let f
      for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, m = V.add(V.mul(x, sin(a)), V.mul(z, cos(a))), id = this.v(V.mad(p, m, r), m, a * r, w); if (!j) f = id }
      if (last !== null) for (let j = 0; j < seg; j++) this.quad(last + j, last + j + 1, f + j + 1, f + j)
      last = f
    }
    return this
  }
  // Flat outline (counter-clockwise, holes clockwise) pushed out along z, with a soft bevel.
  extrude(outlines, tris, depth, bev = .03) {
    this.k++
    const D = depth / 2, inset = c => c.map((p, i) => {
      const a = c[(i + c.length - 1) % c.length], b = c[(i + 1) % c.length], d0 = V.norm([p[0] - a[0], p[1] - a[1], 0]), d1 = V.norm([b[0] - p[0], b[1] - p[1], 0])
      const n0 = [d0[1], -d0[0]], n1 = [d1[1], -d1[0]], k = 1 + n0[0] * n1[0] + n0[1] * n1[1], m = [(n0[0] + n1[0]) / k, (n0[1] + n1[1]) / k]
      return { p, q: [p[0] - m[0] * bev, p[1] - m[1] * bev], n0, n1, soft: n0[0] * n1[0] + n0[1] * n1[1] > .85 }
    })
    const rings = outlines.map(inset), flat = rings.flat()
    for (const s of [1, -1]) { const id = flat.map(o => this.v([o.q[0], o.q[1], s * D], [0, 0, s], o.q[0], o.q[1])); for (let i = 0; i < tris.length; i += 3) this.tri(id[tris[i]], id[tris[i + 1]], id[tris[i + 2]]) }
    for (const R of rings) {
      let w = 0
      R.forEach((o, i) => {
        const e = R[(i + 1) % R.length], l = hypot(e.p[0] - o.p[0], e.p[1] - o.p[1]), a = o.soft ? V.norm([o.n0[0] + o.n1[0], o.n0[1] + o.n1[1], 0]) : [...o.n1, 0], b = e.soft ? V.norm([e.n0[0] + e.n1[0], e.n0[1] + e.n1[1], 0]) : [...e.n0, 0]
        const g = (x, n, z, u) => this.v([x[0], x[1], z], n, u, z), A = g(o.p, a, D - bev, w), B = g(e.p, b, D - bev, w + l), C = g(e.p, b, bev - D, w + l), E = g(o.p, a, bev - D, w)
        this.tri(A, B, C); this.tri(A, C, E)
        for (const s of [1, -1]) { const F = g(o.q, [0, 0, s], s * D, w), G = g(e.q, [0, 0, s], s * D, w + l), [p, q] = s > 0 ? [A, B] : [E, C]; this.tri(F, G, q); this.tri(F, q, p) }
        w += l
      })
    }
    return this
  }
  poly(pts, depth, bev = .02) { const t = []; for (let i = 1; i < pts.length - 1; i++) t.push(0, i, i + 1); return this.extrude([pts], t, depth, bev) } // convex outline
  // Four-legged lattice along +y, tapering from w0 to w1.
  lattice(len, n, w0, w1, r = .05, r2 = r * .6) {
    const c = i => { const y = len * i / n, w = (w0 + (w1 - w0) * i / n) / 2; return [[-w, y, -w], [w, y, -w], [w, y, w], [-w, y, w]] }, L = []
    for (let j = 0; j < 4; j++) L.push([c(0)[j], c(n)[j], r])
    for (let i = 0; i <= n; i++) for (let j = 0; j < 4; j++) { L.push([c(i)[j], c(i)[(j + 1) % 4], r2]); if (i < n) L.push((i + j) % 2 ? [c(i)[j], c(i + 1)[(j + 1) % 4], r2] : [c(i)[(j + 1) % 4], c(i + 1)[j], r2]) }
    return this.struts(L, r, 6)
  }
  bell(rt, re, h, { seg = 48, rings = 3, body = 2, hot = 12 } = {}) { // engine nozzle: throat at y = 0, exit at y = -h
    const p = []; for (let i = 0; i <= 16; i++) { const k = 1 - i / 16; p.push([rt + (re - rt) * Math.pow(k, .62), -h * k]) }
    this.as(body).lathe(p, { seg, crease: 1 }); this.as(hot).lathe(p.map(q => [q[0] * .965, q[1]]), { seg, crease: 1, flip: true }); this.as(body).lathe([[re * .965, -h], [re, -h]], { seg })
    for (let i = 0; i < rings; i++) { const k = 1 - (i + .15) / rings * .8; this.move(0, -h * k, 0, () => this.torus(rt + (re - rt) * Math.pow(k, .62) + .004, .014 + re * .012, { seg, sr: 6 })) }
    return this
  }
  pack() { return { pos: new Float32Array(this.P), nor: new Int8Array(this.N), uv: new Float32Array(this.U), mat: new Uint8Array(this.X), idx: new Uint32Array(this.I), nodes: this.nodes } }
}
