// Jaipur's stone observatory, built to scale in code. x is east, y is up, z is south.
import * as T from '../shared/three.module.min.js'

export const LAT = 26.92 * Math.PI / 180
const TAU = Math.PI * 2, S = Math.sin(LAT), C = Math.cos(LAT)
export const POLE = new T.Vector3(0, S, -C), NOON = new T.Vector3(0, C, S), EAST = new T.Vector3(1, 0, 0)
export const sunDir = (hour, dec) => { const H = (hour - 12) * Math.PI / 12; return new T.Vector3(-Math.cos(dec) * Math.sin(H), S * Math.sin(dec) + C * Math.cos(dec) * Math.cos(H), -(C * Math.sin(dec) - S * Math.cos(dec) * Math.cos(H))) }

const NOISE = `float hh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`
// Lime plaster: mottled, streaked by rain, a little darker where walls meet the ground.
function plaster(color, { rough = .86, map = null, ground = 1, metal = 0, streak = 1, paving = 0 } = {}) {
  const m = new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map, side: T.DoubleSide, shadowSide: T.DoubleSide })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvW=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + NOISE).replace('#include <map_fragment>', `#include <map_fragment>
      {float n=vn(vW*.55)*.5+vn(vW*1.9)*.3+vn(vW*6.)*.2,k=vn(vec3(vW.x*1.7,vW.y*.12,vW.z*1.7));
      diffuseColor.rgb*=${paving ? '.94+.12*n' : '.86+.26*n'};diffuseColor.rgb*=1.-.16*${streak.toFixed(2)}*smoothstep(.55,.95,k);
      diffuseColor.rgb*=mix(1.,.70+.30*smoothstep(-.2,2.2,vW.y),${ground.toFixed(2)});
      ${paving ? 'vec2 g=vW.xz/2.6;g.x+=mod(floor(g.y),2.)*.5;vec2 f=abs(fract(g)-.5);float d=length(vW.xz);diffuseColor.rgb*=1.-.26*smoothstep(.474,.490,max(f.x,f.y))*smoothstep(150.,30.,d);diffuseColor.rgb*=.92+.15*hh(vec3(floor(g),1.));' : ''}}`)
  }
  return m
}
const RED = '#bd5646', PINK = '#d98672', CREAM = '#f3e3c6', MARBLE = '#f8f3e6', SAND = '#eab084'

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16; return t }
const DEVA = n => String(n).replace(/\d/g, d => '०१२३४५६७८९'[d])
// One quadrant of the great dial: twelve o'clock at the foot, six at the tip.
const scale = east => canvas(4096, 384, (c, W, H) => {
  c.fillStyle = '#fbf7ea'; c.fillRect(0, 0, W, H)
  for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(150,120,90,${Math.random() * .05})`; c.fillRect(Math.random() * W, 0, 40 + Math.random() * 200, H) }
  c.fillStyle = '#2a1512'
  for (let m = 0; m <= 360; m++) { const x = m / 360 * W, big = m % 60 === 0, q = m % 15 === 0, f = m % 5 === 0, h = big ? H : q ? H * .5 : f ? H * .3 : H * .16; c.fillRect(x - (big ? 6 : q ? 3 : 1.5), H - h, big ? 12 : q ? 6 : 3, h); c.fillRect(x - 1, 0, 2, big ? H : H * .08) }
  c.fillRect(0, H - 5, W, 5); c.fillRect(0, 0, W, 4)
  c.font = '150px Rozha'; c.textBaseline = 'middle'; c.textAlign = 'center'
  for (let h = 0; h < 6; h++) { const v = east ? (h || 12) : (12 - h); const x = (h + .5) * W / 6; c.save(); c.translate(x, H * .30); c.fillStyle = '#9c2f22'; c.fillText(DEVA(east ? h + 1 : 11 - h), 0, 0); c.restore() }
})

const add = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m }
const box = (g, mat, w, h, d, x, y, z) => add(g, new T.BoxGeometry(w, h, d), mat, x, y + h / 2, z)
const lathe = (g, mat, pts, x, y, z, seg = 40) => add(g, new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg), mat, x, y, z)

function wedge(g, mat, H, t, { arches = [], lat = LAT, drop = 0 } = {}) {
  const L = H / Math.tan(lat), s = new T.Shape(); s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, H - drop); s.lineTo(drop / Math.tan(lat), 0); s.closePath()
  for (const [u, w, h, y = 0] of arches) { const a = new T.Path(); a.moveTo(u - w / 2, y + .02); a.lineTo(u + w / 2, y + .02); a.lineTo(u + w / 2, y + h - w * .62); a.quadraticCurveTo(u + w / 2, y + h - w * .12, u, y + h); a.quadraticCurveTo(u - w / 2, y + h - w * .12, u - w / 2, y + h - w * .62); a.closePath(); s.holes.push(a) }
  const geo = new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 14 }); geo.translate(-L / 2, 0, -t / 2); geo.rotateY(Math.PI / 2)
  return add(g, geo, mat)
}
// Curved slab lying in the plane of the equator, centred on the gnomon's edge.
function arc(R0, R1, w0, w1, a0, a1, side, centre, seg = 72, faces = 'all') {
  const P = [], U = [], I = [], pt = (a, r, w) => new T.Vector3().copy(centre).addScaledVector(NOON, -Math.cos(a) * r).addScaledVector(EAST, side * Math.sin(a) * r).addScaledVector(POLE, w)
  const strip = (f, uv) => { const b = P.length / 3; for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, [p, q] = f(a); P.push(...p.toArray(), ...q.toArray()); U.push(i / seg, uv ? 0 : 0, i / seg, 1) } for (let i = 0; i < seg; i++) { const k = b + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) } }
  if (faces === 'inner') strip(a => [pt(a, R0, w0), pt(a, R0, w1)], 1)
  else { strip(a => [pt(a, R0, w0), pt(a, R0, w1)]); strip(a => [pt(a, R1, w1), pt(a, R1, w0)]); strip(a => [pt(a, R0, w0), pt(a, R1, w0)]); strip(a => [pt(a, R1, w1), pt(a, R0, w1)]); for (const a of [a0, a1]) { const b = P.length / 3; for (const q of [pt(a, R0, w0), pt(a, R0, w1), pt(a, R1, w1), pt(a, R1, w0)]) { P.push(...q.toArray()); U.push(0, 0) } I.push(b, b + 1, b + 2, b, b + 2, b + 3) } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g
}
function chhatri(g, m, trim, x, y, z, s) {
  box(g, m, 4.2 * s, .5 * s, 4.2 * s, x, y, z)
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16; add(g, new T.CylinderGeometry(.14 * s, .17 * s, 2.3 * s, 12), trim, x + Math.cos(a) * 1.55 * s, y + 1.65 * s, z + Math.sin(a) * 1.55 * s) }
  lathe(g, trim, [[2.35 * s, 0], [2.35 * s, .12 * s], [1.8 * s, .34 * s], [1.72 * s, .5 * s]], x, y + 2.75 * s, z)
  lathe(g, m, [[1.66 * s, 0], [1.78 * s, .4 * s], [1.6 * s, .95 * s], [1.1 * s, 1.45 * s], [.45 * s, 1.75 * s], [.12 * s, 1.95 * s], [.16 * s, 2.1 * s], [.05 * s, 2.3 * s], [0, 2.7 * s]], x, y + 3.2 * s, z)
}

export function buildYard(TOOLS) {
  const g = new T.Group(), red = plaster(RED), pink = plaster(PINK), cream = plaster(CREAM, { streak: .6 }), marble = plaster(MARBLE, { rough: .5, streak: .25, ground: .4 }), brass = plaster('#c98f35', { rough: .34, metal: .85, ground: 0, streak: .3 }), dark = plaster('#5a2a22')
  const at = {}

  // Vrihat Samrat Yantra: 27 m high, sloped to the latitude so its edge points at the pole.
  { const s = new T.Group(), H = 27, t = 3.4, L = H / Math.tan(LAT)
    wedge(s, red, H, t, { drop: .9, arches: [[24, 3.0, 6.2], [30.5, 3.4, 9.2], [37.4, 3.6, 12.2], [44.4, 3.6, 9.4], [44.4, 3.0, 6.2, 12.2], [50, 2.0, 5], [50, 2.0, 5, 7.4], [50, 2.0, 5, 14.6]] })
    for (const sd of [-1, 1]) { const p = shadow(new T.Mesh(trim(H, .55, -1.25, .03), pink)); p.position.x = sd * (t / 2 - .24); s.add(p) }
    for (const sd of [-1, 1]) { const p = shadow(new T.Mesh(trim(H, .66), marble)); p.position.x = sd * (t / 2 - .24); s.add(p) }
    const n = 84, st = new T.InstancedMesh(new T.BoxGeometry(t - 1.1, .34, L / n + .02), cream, n), o = new T.Object3D(); st.castShadow = st.receiveShadow = true
    for (let i = 0; i < n; i++) { const u = (i + .5) / n; o.position.set(0, u * H - .62, L / 2 - u * L); o.updateMatrix(); st.setMatrixAt(i, o.matrix) } s.add(st)
    const c = new T.Vector3(0, H / 2, 0), R = (H / 2 - .5) / C
    for (const sd of [-1, 1]) {
      const cc = c.clone(); cc.x = sd * t / 2
      s.add(shadow(new T.Mesh(arc(R + .06, R + 1.2, -1.75, 1.75, 0, Math.PI / 2 + .04, sd, cc), red)))
      s.add(shadow(new T.Mesh(arc(R, R + .06, -1.5, 1.5, 0, Math.PI / 2, sd, cc, 96, 'inner'), plaster('#ffffff', { map: scale(sd > 0), rough: .5, streak: .2, ground: .2 }))))
      for (const w of [-1, 1]) s.add(shadow(new T.Mesh(arc(R - .5, R + 1.2, w > 0 ? 1.55 : -2.0, w > 0 ? 2.0 : -1.55, 0, Math.PI / 2 + .04, sd, cc), pink)))
      for (const [a, w] of [[26, 2.2], [46, 2.4], [66, 2.6], [86, 3.2]]) { const r = a * Math.PI / 180, x = cc.x + sd * Math.sin(r) * (R + .5), h = c.y - Math.cos(r) * (R + 1) * C, z = -Math.cos(r) * (R + .5) * S; if (h > .6) box(s, pink, w, h, 4.6, x, 0, z) }
      box(s, red, 4.2, H / 2 + 1.4, 6.6, cc.x + sd * (R + 2.7), 0, 0); chhatri(s, cream, marble, cc.x + sd * (R + 2.7), H / 2 + 1.4, 0, .8)
    }
    box(s, red, 5.4, H - .4, 5, 0, 0, -L / 2 - 1.9); chhatri(s, cream, marble, 0, H - .4, -L / 2 - 1.9, 1.15)
    box(s, cream, 9, .35, L + 12, 0, 0, 0)
    g.add(s); at.samrat = s }

  // Unnatamsa Yantra: a free-hanging brass circle for measuring height above the horizon.
  { const s = new T.Group(); s.position.set(62, 0, 26)
    box(s, red, 15, 1.1, 11, 0, 0, 0); box(s, cream, 13, .3, 9, 0, 1.1, 0); for (let i = 0; i < 4; i++) box(s, cream, 4, .28 * (4 - i), .6, 0, 0, 5.8 + i * .6)
    for (const sd of [-1, 1]) { box(s, red, 1.7, 11.2, 1.9, sd * 5.9, 1.3, 0); box(s, marble, 2.1, .4, 2.3, sd * 5.9, 12.5, 0); chhatri(s, cream, marble, sd * 5.9, 12.9, 0, .46) }
    box(s, pink, 13.4, .9, 1.2, 0, 11.4, 0)
    const ring = new T.Group(); ring.position.y = 6.5; s.add(ring); const r = 4.4
    add(ring, new T.TorusGeometry(r, .17, 14, 120), brass); add(ring, new T.TorusGeometry(r - .62, .05, 8, 120), brass)
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, m = add(ring, new T.BoxGeometry(.05, i % 6 ? .3 : .6, .07), brass, Math.cos(a) * (r - .3), Math.sin(a) * (r - .3), 0); m.rotation.z = a - Math.PI / 2 }
    add(ring, new T.CylinderGeometry(.11, .11, r * 2 + .9, 12), brass); const h = add(ring, new T.CylinderGeometry(.10, .10, r * 2, 12), brass); h.rotation.z = Math.PI / 2
    const sight = add(ring, new T.CylinderGeometry(.07, .07, r * 2 + .5, 12), brass); sight.rotation.z = .72; add(ring, new T.SphereGeometry(.34, 24, 16), brass)
    s.ring = ring; g.add(s); at.ring = s }

  // Ram Yantra: twelve pillars around one pole.
  { const s = new T.Group(); s.position.set(-66, 0, 22)
    add(s, new T.CylinderGeometry(9.4, 9.6, .7, 64), cream, 0, .35, 0)
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, w = TAU / 12 * .5
      add(s, new T.CylinderGeometry(7.9, 7.9, 6.4, 12, 1, true, a - w / 2, w), red, 0, 3.9, 0); add(s, new T.CylinderGeometry(7.1, 7.1, 6.4, 12, 1, true, a - w / 2, w), marble, 0, 3.9, 0)
      for (const e of [-1, 1]) { const b = a + e * w / 2, m = add(s, new T.PlaneGeometry(.8, 6.4), red, Math.sin(b) * 7.5, 3.9, Math.cos(b) * 7.5); m.rotation.y = b - Math.PI / 2 }
      const sh = new T.Shape(), n = 8; for (let j = 0; j <= n; j++) { const b = -w / 2 + w * j / n; sh[j ? 'lineTo' : 'moveTo'](Math.sin(b) * 7.1, -Math.cos(b) * 7.1) } for (let j = n; j >= 0; j--) { const b = -w / 2 + w * j / n; sh.lineTo(Math.sin(b) * 1.5, -Math.cos(b) * 1.5) }
      const e = new T.ExtrudeGeometry(sh, { depth: .42, bevelEnabled: false }); e.rotateX(-Math.PI / 2); const m = add(s, e, marble, 0, 2.3, 0); m.rotation.y = a + Math.PI
      box(s, red, .5, 1.7, .5, Math.sin(a) * 5.6, .7, Math.cos(a) * 5.6); box(s, red, .4, 1.7, .4, Math.sin(a) * 2.6, .7, Math.cos(a) * 2.6)
    }
    const top = add(s, new T.CylinderGeometry(8.1, 8.1, .5, 72, 1, true), pink, 0, 7.3, 0), t2 = add(s, new T.CylinderGeometry(6.95, 6.95, .5, 72, 1, true), pink, 0, 7.3, 0), cap = add(s, new T.RingGeometry(6.95, 8.1, 72), cream, 0, 7.55, 0); cap.rotation.x = -Math.PI / 2
    add(s, new T.CylinderGeometry(.16, .22, 7, 16), brass, 0, 4, 0); add(s, new T.SphereGeometry(.34, 20, 14), brass, 0, 7.6, 0)
    g.add(s); at.ram = s }

  // Rashivalaya Yantra: twelve small dials, one for each sign.
  { const s = new T.Group(); s.position.set(-58, 0, -40); box(s, cream, 46, .5, 26, 0, 0, 0)
    for (let i = 0; i < 12; i++) {
      const d = new T.Group(), k = 5.4 + (i % 3) * .5, tt = 1.0, cc = new T.Vector3(0, k / 2, 0), R = (k / 2 - .1) / C; d.position.set((i % 6 - 2.5) * 7.3, .5, i < 6 ? -6.2 : 6.2)
      d.rotation.y = [-.62, -.35, -.12, .12, .35, .62, .55, .3, .1, -.1, -.3, -.55][i]
      wedge(d, i % 2 ? red : pink, k, tt); const cap = new T.Mesh(trim(k, .12), marble); for (const sd of [-1, 1]) { const m = cap.clone(); m.position.x = sd * (tt / 2 - .06); m.castShadow = true; d.add(m) }
      for (const sd of [-1, 1]) { const c2 = cc.clone(); c2.x = sd * tt / 2; d.add(shadow(new T.Mesh(arc(R, R + .34, -.62, .62, 0, Math.PI * .42, sd, c2, 24), marble))); d.add(shadow(new T.Mesh(arc(R + .34, R + .6, -.75, .75, 0, Math.PI * .42, sd, c2, 24), red))); const r = 1.15; box(d, red, .7, Math.max(.3, k / 2 - Math.cos(r) * (R + .6) * C), 1.2, sd * (tt / 2 + Math.sin(r) * (R + .3)), 0, -Math.cos(r) * R * S) }
      s.add(d)
    } g.add(s); at.rashi = s }

  // Jai Prakash Yantra: a pair of bowls; each is solid where the other is open.
  const holes = [[46, -34], [64, -34]], BR = 7
  { const s = new T.Group(); g.add(s); at.bowls = new T.Group(); at.bowls.position.set(55, 0, -34); s.add(at.bowls)
    const lines = canvas(512, 1024, (c, W, H) => { c.fillStyle = '#fbf6e9'; c.fillRect(0, 0, W, H); c.strokeStyle = '#6b2a20'; c.lineWidth = 3; for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(i * W / 6, 0); c.lineTo(i * W / 6, H); c.stroke() } for (let i = 0; i <= 18; i++) { c.lineWidth = i % 3 ? 2 : 6; c.beginPath(); c.moveTo(0, i * H / 18); c.lineTo(W, i * H / 18); c.stroke() } })
    const seg = plaster('#ffffff', { map: lines, rough: .5, streak: .15, ground: 0 })
    holes.forEach(([x, z], b) => {
      const w = new T.Group(); w.position.set(x, 0, z); s.add(w)
      const pit = add(w, new T.CylinderGeometry(BR + .9, BR + .3, 8.2, 64, 1, true), dark, 0, -4.1, 0); const fl = add(w, new T.CircleGeometry(BR + .9, 64), dark, 0, -8.2, 0); fl.rotation.x = -Math.PI / 2
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + b * TAU / 12, len = TAU / 12 * 1.0; add(w, new T.SphereGeometry(BR, 14, 30, a, len, Math.PI / 2, Math.PI / 2 * .985), seg); add(w, new T.SphereGeometry(BR + .4, 14, 30, a, len, Math.PI / 2, Math.PI / 2 * .985), red)
        for (const e of [0, len]) { const q = new T.RingGeometry(BR, BR + .4, 30, 1, Math.PI, Math.PI / 2), m = add(w, q, cream); m.rotation.y = a + e + Math.PI } }
      const rim = add(w, new T.RingGeometry(BR - .02, BR + 1.7, 72), marble, 0, .12, 0); rim.rotation.x = -Math.PI / 2; add(w, new T.CylinderGeometry(BR + 1.7, BR + 1.7, .5, 72, 1, true), pink, 0, -.13, 0); add(w, new T.TorusGeometry(BR + .06, .09, 8, 96), brass, 0, .14, 0).rotation.x = Math.PI / 2
      for (const r of [0, Math.PI / 2]) { const wire = add(w, new T.CylinderGeometry(.045, .045, BR * 2, 6), brass, 0, .14, 0); wire.rotation.z = Math.PI / 2; wire.rotation.y = r + .4 }
      const ring = add(w, new T.TorusGeometry(.42, .11, 10, 32), brass, 0, .14, 0); ring.rotation.x = Math.PI / 2
    }) }

  // Nadi Valaya Yantra: two faces, one for each half of the year.
  { const s = new T.Group(); s.position.set(14, 0, 62)
    box(s, red, 13, 1.4, 11, 0, 0, 0); box(s, cream, 11.4, .3, 9.4, 0, 1.4, 0); box(s, pink, 6.4, 2.6, 5, 0, 1.7, -.4)
    const dial = canvas(1024, 1024, (c, W) => { c.translate(W / 2, W / 2); c.fillStyle = '#fbf6e9'; c.beginPath(); c.arc(0, 0, W / 2, 0, TAU); c.fill(); c.strokeStyle = c.fillStyle = '#35150f'; for (const r of [.485, .42, .30, .12]) { c.lineWidth = 7; c.beginPath(); c.arc(0, 0, W * r, 0, TAU); c.stroke() } for (let i = 0; i < 144; i++) { const a = i / 144 * TAU, b = i % 6 === 0; c.lineWidth = b ? 8 : 3; c.beginPath(); c.moveTo(Math.cos(a) * W * (b ? .30 : .39), Math.sin(a) * W * (b ? .30 : .39)); c.lineTo(Math.cos(a) * W * .485, Math.sin(a) * W * .485); c.stroke() } c.font = '64px Rozha'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#9c2f22'; for (let i = 0; i < 24; i++) { const a = (i + .5) / 24 * TAU; c.save(); c.rotate(a); c.translate(0, W * .355); c.rotate(Math.PI); c.fillText(DEVA((i % 12) + 1), 0, 0); c.restore() } })
    const d = new T.Group(); d.position.set(0, 7.4, 0); d.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), POLE.clone().negate()); s.add(d)
    const drum = add(d, new T.CylinderGeometry(4.7, 4.7, 2.2, 72, 1, true), red); drum.rotation.x = Math.PI / 2
    const face = plaster('#ffffff', { map: dial, rough: .5, streak: .12, ground: 0 }); add(d, new T.CircleGeometry(4.45, 72), face, 0, 0, 1.12); const bk = add(d, new T.CircleGeometry(4.45, 72), face, 0, 0, -1.12); bk.rotation.y = Math.PI
    for (const z of [1.1, -1.1]) add(d, new T.TorusGeometry(4.6, .17, 10, 90), pink, 0, 0, z)
    const pin = add(d, new T.CylinderGeometry(.09, .13, 6.4, 12), brass); pin.rotation.x = Math.PI / 2
    g.add(s); at.nadi = s }

  // Yantra Raj: the great brass astrolabe, engraved with the toolkit.
  { const s = new T.Group(); s.position.set(-24, 0, 58)
    box(s, red, 14, 1, 8, 0, 0, 0); for (const sd of [-1, 1]) { box(s, red, 1.6, 12.4, 1.8, sd * 5.7, 1, 0); chhatri(s, cream, marble, sd * 5.7, 13.4, 0, .44) } box(s, pink, 13, .9, 1.2, 0, 12.2, 0)
    const tex = canvas(2048, 2048, (c, W) => {
      const q = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); q.addColorStop(0, '#f0bf62'); q.addColorStop(.7, '#d99d40'); q.addColorStop(1, '#b67a28'); c.fillStyle = q; c.fillRect(0, 0, W, W); c.translate(W / 2, W / 2); c.strokeStyle = c.fillStyle = '#3a1c06'
      for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(90,48,10,${.03 + Math.random() * .05})`; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, Math.random() * W / 2, 0, TAU); c.stroke() } c.strokeStyle = '#3a1c06'
      const rings = [.487, .447, .372, .297, .222, .147]; for (const r of rings) { c.lineWidth = 6; c.beginPath(); c.arc(0, 0, W * r, 0, TAU); c.stroke() }
      for (let i = 0; i < 360; i++) { const a = i / 360 * TAU, h = i % 30 === 0 ? .447 : i % 5 === 0 ? .462 : .473; c.lineWidth = i % 5 ? 2.5 : 5; c.beginPath(); c.moveTo(Math.cos(a) * W * h, Math.sin(a) * W * h); c.lineTo(Math.cos(a) * W * .487, Math.sin(a) * W * .487); c.stroke() }
      TOOLS.forEach((words, j) => { const r = W * (rings[j + 1] + rings[j + 2]) / 2; c.font = '600 86px Anek'; c.fontStretch = 'semi-condensed'; c.textBaseline = 'middle'; c.textAlign = 'center'; const s2 = words.join('   ✦   ') + '   ✦   ', tot = c.measureText(s2).width, k = TAU * r / tot; let a = j * .9; for (const ch of s2) { const w = c.measureText(ch).width * k / r; c.save(); c.rotate(a + w / 2); c.translate(0, -r); c.scale(Math.min(1.12, k), 1); c.fillText(ch, 0, 4); c.restore(); a += w } })
      c.beginPath(); c.arc(0, 0, W * .03, 0, TAU); c.fill() })
    const disc = new T.Group(); disc.position.set(0, 6.9, 0); s.add(disc); s.disc = disc
    const m = plaster('#ffffff', { map: tex, rough: .36, metal: .55, streak: .1, ground: 0 }); add(disc, new T.CircleGeometry(4.55, 90), m, 0, 0, .16); const b2 = add(disc, new T.CircleGeometry(4.55, 90), m, 0, 0, -.16); b2.rotation.y = Math.PI
    add(disc, new T.TorusGeometry(4.6, .2, 12, 110), brass); const al = add(disc, new T.BoxGeometry(8.6, .22, .1), brass, 0, 0, .3); al.rotation.z = .6; add(disc, new T.CylinderGeometry(.09, .09, 1.2, 10), brass, 0, 5.0, 0); g.add(s); at.raj = s }

  // Marble paths, and the pink city beyond the walls
  { for (const [x, z, w, d] of [[27, 4, 3, 180], [-27, 4, 3, 180], [0, 44, 218, 3], [0, -52, 218, 3]]) { const m = box(g, cream, w, .05, d, x, .0, z); m.castShadow = false }
    const n = 900, city = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), plaster('#ffffff', { ground: 0, streak: .4 }), n), o = new T.Object3D(), c = new T.Color(), R = i => { const v = Math.sin(i * 127.1 + 11.3) * 43758.5453; return v - Math.floor(v) }
    for (let i = 0; i < n; i++) { const a = R(i) * TAU, r = 150 + Math.pow(R(i + 3000), .8) * 520, h = 7 + R(i + 6000) * 15 * (1 + r / 900); o.position.set(Math.cos(a) * r, h / 2, 4 + Math.sin(a) * r); o.scale.set(9 + R(i + 9000) * 20, h, 9 + R(i + 12000) * 20); o.rotation.y = Math.floor(R(i + 15000) * 4) * .4; o.updateMatrix(); city.setMatrixAt(i, o.matrix); c.set(['#d98672', '#c96a58', '#e6a48c', '#f0d9bf', '#cf7a62'][Math.floor(R(i + 18000) * 5)]); city.setColorAt(i, c) } city.frustumCulled = false; g.add(city) }

  // Ground with the two bowls cut out, low walls and lawns
  { const sh = new T.Shape(); sh.absarc(0, 0, 900, 0, TAU); for (const [x, z] of holes) { const p = new T.Path(); p.absarc(x, -z, BR + .88, 0, TAU); sh.holes.push(p) } const gg = new T.ShapeGeometry(sh, 90); gg.rotateX(-Math.PI / 2); const m = add(g, gg, plaster(SAND, { paving: 1, streak: 0, ground: 0, rough: .95 })); m.castShadow = false
    const wall = [[0, -92, 230, 0], [0, 100, 230, 0], [-112, 4, 192, 1], [112, 4, 192, 1]]
    for (const [x, z, l, v] of wall) { box(g, red, v ? 2 : l, 7.5, v ? l : 2, x, 0, z); box(g, marble, v ? 2.6 : l + .6, .5, v ? l + .6 : 2.6, x, 7.5, z); const n = Math.round(l / 7); for (let i = 0; i < n; i++) { const o = (i + .5) / n * l - l / 2; box(g, pink, v ? .3 : 4.2, 4.6, v ? 4.2 : .3, x + (v ? (x < 0 ? 1.1 : -1.1) : o), 1, z + (v ? o : (z < 0 ? 1.1 : -1.1))) } }
    for (const [x, z] of [[-112, -92], [112, -92], [-112, 100], [112, 100]]) { box(g, red, 9, 11, 9, x, 0, z); chhatri(g, cream, marble, x, 11, z, 1.9) } }
  return { group: g, at }

  function trim(H, w, lo = .02, hi = .22) { const L = H / Math.tan(LAT), s = new T.Shape(), k = Math.tan(LAT), u = Math.max(0, -lo / k); s.moveTo(u, Math.max(0, lo)); s.lineTo(L, H + lo); s.lineTo(L, H + hi); s.lineTo(-.4, hi - .4 * k); if (u) s.lineTo(-.4, 0); s.closePath(); const e = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); e.translate(-L / 2, 0, -w / 2); e.rotateY(Math.PI / 2); return e }
  function shadow(m) { m.castShadow = m.receiveShadow = true; return m }
}

export function buildSky() {
  const C2 = h => new T.Color(h), u = { t: { value: 0 }, sun: { value: new T.Vector3(0, 1, 0) }, day: { value: 1 }, dusk: { value: 0 }, trail: { value: 0 }, pole: { value: POLE }, dx: { value: EAST }, dy: { value: NOON },
    c: { value: ['#1f5cb8', '#6fb0e6', '#d8e6ea', '#30286f', '#ff8e5c', '#ffcf8f', '#070a26', '#1b1c52'].map(C2) } }
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position*400.,1.);}',
    fragmentShader: `varying vec3 d;uniform float t,day,dusk,trail;uniform vec3 sun,pole,dx,dy,c[8];
    float h1(float n){return fract(sin(n*127.1)*43758.5453);} ${NOISE}
    void main(){vec3 v=normalize(d);float e=max(0.,v.y),mu=dot(v,sun),az=clamp(dot(normalize(v.xz+1e-4),normalize(sun.xz+1e-4))*.5+.5,0.,1.);
      vec3 D=mix(c[2],c[1],smoothstep(-.02,.13,e));D=mix(D,c[0],smoothstep(.08,.55,e));
      vec3 K=mix(mix(c[7],c[4],az*az),mix(c[3],c[5],pow(az,6.)),smoothstep(.10,.0,e)*.8);K=mix(K,mix(c[3],c[4]*.75,pow(az,3.)*.6),smoothstep(.05,.3,e));K=mix(K,c[7],smoothstep(.22,.8,e));
      vec3 N=mix(c[7]*.9,c[6],smoothstep(0.,.5,e));
      vec3 col=mix(N,K,dusk);col=mix(col,D,day);
      float a=acos(clamp(mu,-1.,1.));col+=vec3(1.,.86,.62)*(day*.35+dusk*.5)*exp(-a*5.)+vec3(1.,.93,.78)*smoothstep(.021,.016,a)*9.*(day+dusk);
      if(v.y>0.){float cl=vn(vec3(v.xz/(v.y+.18)*1.4,t*.006))*.55+vn(vec3(v.xz/(v.y+.18)*3.7,t*.01+4.))*.3+vn(vec3(v.xz/(v.y+.18)*9.,2.))*.15;cl=smoothstep(.60,.86,cl)*smoothstep(.02,.25,v.y);col=mix(col,mix(vec3(1.),mix(c[4],c[5],az),dusk*(1.-day)),cl*.42*(day+dusk*.8));}
      float ni=trail;if(ni>.001){ // stars wheel around the pole the wall points at
        float th=acos(clamp(dot(v,pole),-1.,1.)),al=atan(dot(v,dy),dot(v,dx))+t*.012;float N1=150.;vec3 s=vec3(0);
        for(int k=0;k<2;k++){float q=th*(k==0?N1:N1*1.7)+float(k)*37.,r=floor(q),f=fract(q)-.5;for(int j=0;j<3;j++){float o=h1(r*1.7+float(j)*91.+float(k)*13.),L=.35+.75*h1(r*3.1+float(j)*7.),b=pow(h1(r*5.3+float(j)*17.),5.);float x=fract((al)/6.2831853+o)*6.2831853;float arc2=smoothstep(0.,.03,x)*smoothstep(L,L*.55,x);float w=exp(-f*f*26.);s+=mix(vec3(.72,.82,1.),vec3(1.,.84,.66),h1(r+float(j)*3.))*b*arc2*w*(k==0?1.5:.7);}}
        s+=vec3(1.,.96,.88)*2.6*exp(-pow(th/.0055,2.));col+=s*ni*smoothstep(-.01,.12,v.y);}
      gl_FragColor=vec4(col,1.);}` })
  const mesh = new T.Mesh(new T.SphereGeometry(1, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = -10
  return { mesh, u }
}

// Paper kites, as over Jaipur in January.
export function buildKites(n = 26) {
  const g = new T.InstancedBufferGeometry(), v = [0, .72, 0, -.62, .06, 0, 0, -.62, 0, .62, .06, 0, 0, -.6, 0, -.16, -.86, 0, .16, -.86, 0], cols = ['#ff4b3a', '#ffcf2e', '#19a5b8', '#ff7ab0', '#ffffff', '#ff8a1f', '#7a3fb0', '#29b56a']
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6])
  const o = [], c = [], c3 = new T.Color(); for (let i = 0; i < n; i++) { const r = k => (Math.sin(i * 91.7 + k * 47.3) * 43758.5) % 1 * .5 + .5; o.push(r(1), r(2), r(3), r(4)); c3.set(cols[i % cols.length]); c.push(c3.r, c3.g, c3.b) }
  g.setAttribute('o', new T.InstancedBufferAttribute(new Float32Array(o), 4)); g.setAttribute('col', new T.InstancedBufferAttribute(new Float32Array(c), 3)); g.instanceCount = n
  const u = { t: { value: 0 }, lit: { value: 1 }, cen: { value: new T.Vector3() } }
  const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: u, transparent: true, vertexShader: `attribute vec4 o;attribute vec3 col;uniform float t;uniform vec3 cen;varying vec3 c;varying vec2 q;void main(){float s=2.2+o.w*2.4,a=.5*sin(t*(.5+o.x*.5)+o.y*20.)+.25*sin(t*1.7+o.z*9.);vec3 b=cen+vec3((o.x-.5)*150.,24.+o.y*44.,(o.z-.5)*90.)+vec3(sin(t*.23+o.w*30.)*5.,sin(t*.31+o.x*30.)*3.,0.);
    vec2 p=position.xy*s;p=vec2(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a));vec4 mv=viewMatrix*vec4(b,1.);mv.xy+=p;c=col;q=position.xy;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: 'varying vec3 c;varying vec2 q;uniform float lit;void main(){float r=smoothstep(.018,.0,abs(q.x))+smoothstep(.016,.0,abs(q.y-.06-.10*(1.-q.x*q.x*2.6)));gl_FragColor=vec4(mix(c,c*.45,min(1.,r))*lit,smoothstep(0.,.3,lit));}' })
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; return { mesh, u }
}
