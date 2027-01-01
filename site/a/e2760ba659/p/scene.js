// Owns the GPU: programs, baked textures, models, and the passes that turn a "shot" into a frame.
import { Programs, use, set, target, into, tri, depthMap, imageTexture, mesh, drawNode, V, M } from './gl.js'
import { DETAIL, SURF_VS, SURF_FS, DEPTH_VS, DEPTH_FS, NOISE } from './surface.js'
import { PADENV, PADBACK, GROUND_VS, GROUND, PLUME, BANKS } from './pad.js'
import { DIM, NOISE3, SHAPE, LIGHT, MARCH, MERGE } from './volume.js'
import { AIR, AIRENV, CLOUDS, CLIMB, ORBIT, ORBENV } from './air.js'
import { DISCMAP, HOLE, HOLEENV } from './hole.js'
import { PALETTE, STACK, HINGE } from './craft.js'
import { Post } from './post.js'
import { PLATE_VS, PLATE, COPY } from './wall.js'

const PI = Math.PI, pal = new Float32Array(PALETTE.flat()), OFF = new Float32Array(8)
export const FACES = [[0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]]
const turned = (r, f) => [0, 3, 6].flatMap(i => [0, 1, 2].map(j => r[j] * f[i] + r[3 + j] * f[i + 1] + r[6 + j] * f[i + 2]))
const PUD = `out vec4 o;${NOISE}
float vn(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(mod(i,n)),h21(mod(i+vec2(1,0),n)),f.x),mix(h21(mod(i+vec2(0,1),n)),h21(mod(i+vec2(1,1),n)),f.x),f.y);}
float fb(vec2 p,float n){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn(p*n,n);n*=2.;a*=.5;}return s;}
void main(){o=vec4(fb(uv,4.),fb(uv+.37,8.),fb(uv+.71,16.),1.);}`

export class World {
  constructor(gl, { small = false } = {}) {
    this.gl = gl; this.small = small; this.mesh = {}; this.tex = {}
    const P = this.progs = new Programs(gl), S = small ? 26 : 46
    this.pr = {
      detail: P.add(DETAIL), pud: P.add(PUD), noise3: P.add(NOISE3), padenv: P.add(PADENV), orbenv: P.add(ORBENV), airenv: P.add(AIRENV),
      surf: P.add(SURF_FS, SURF_VS), decal: P.add(SURF_FS, SURF_VS, 'DECAL'), depth: P.add(DEPTH_FS, DEPTH_VS), merge: P.add(MERGE), plume: P.add(PLUME),
      padback: P.add(PADBACK), ground: P.add(GROUND, GROUND_VS), shape: P.add(SHAPE), light: P.add(LIGHT), march: P.add(MARCH, null, `STEPS=${S}`),
      air: P.add(AIR), clouds: P.add(CLOUDS, null, `STEPS=${small ? 48 : 80}`), climb: P.add(CLIMB), orbit: P.add(ORBIT), discmap: P.add(DISCMAP), hole: P.add(HOLE, null, `STEPS=${small ? 64 : 96}`), holeenv: P.add(HOLEENV, null, 'STEPS=48'), bent: P.add(SURF_FS, SURF_VS, 'BEND'), plate: P.add(PLATE.replace('NOISE', NOISE), PLATE_VS), copy: P.add(COPY.replace('NOISE', NOISE)),
    }
    this.post = new Post(gl, P)
    this.empty = gl.createVertexArray()
  }
  add(name, data) { this.mesh[name] = mesh(this.gl, data) }
  image(name, src, o) { this.tex[name] = imageTexture(this.gl, src, o) }

  // Everything that can be painted once is painted here, in small steps so the page stays alive.
  *bake() {
    const { gl, pr, small } = this
    gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE)
    const n = small ? 256 : 512
    this.det = target(gl, n, n, { format: 'rgba8', kind: 'array', layers: 8, mips: true, wrap: true, aniso: small ? 4 : 8 })
    for (let i = 0; i < 8; i++) { use(gl, pr.detail, { uLayer: i }); into(gl, this.det, i); tri(gl); yield }
    this.det.mip()
    this.pud = target(gl, 512, 512, { format: 'rgba8', mips: true, wrap: true, aniso: 4 }); into(gl, this.pud); use(gl, pr.pud); tri(gl); this.pud.mip(); yield
    this.map = target(gl, small ? 1024 : 2048, 512, { format: 'rgba8', wrap: true }); into(gl, this.map); use(gl, pr.discmap); tri(gl); yield
    const N = 64; this.n3 = target(gl, N, N, { format: 'rg8', kind: '3d', layers: N, wrap: true })
    for (let i = 0; i < N; i++) { use(gl, pr.noise3, { uZ: (i + .5) / N }); into(gl, this.n3, i); tri(gl); if (i % 16 === 15) yield }
    this.sm = depthMap(gl, small ? 1024 : 2048)
    this.shapeT = target(gl, DIM[0], DIM[1], { format: 'r8', kind: '3d', layers: DIM[2] }); this.lightT = target(gl, DIM[0], DIM[1], { format: 'rgba16f', kind: '3d', layers: DIM[2] })
    const cube = () => target(gl, small ? 128 : 256, small ? 128 : 256, { kind: 'cube', mips: true })
    this.cubePad = cube(); this.cubeFire = cube(); this.cubeAir = cube(); this.cubeOrb = cube(); this.cubeHole = cube()
    this.layout(false); yield
  }
  masts = BANKS
  // Phones see a narrower pad, so the masts stand closer in.
  layout(tall) {
    this.masts = BANKS.map(([x, y, z]) => tall ? [x * (z < 0 ? .53 : .8), y, z * (z < 0 ? 1.5 : 1)] : [x, y, z]); this.banks = new Float32Array(16); this.masts.forEach((b, i) => this.banks.set([...b, i < 2 ? 1.25 : .8], i * 4))
    for (const [c, f] of [[this.cubePad, 0], [this.cubeFire, 1]]) this.cube(c, this.pr.padenv, { uFrom: [0, 12, 0], uFire: f, uLamps: 1, uBank: this.banks })
  }
  cube(t, prog, vals, rot) { const { gl } = this; gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST); use(gl, prog, vals); for (let f = 0; f < 6; f++) { set(gl, prog, { uFace: rot ? turned(rot, FACES[f]) : FACES[f] }); into(gl, t, f); tri(gl) } t.mip() }

  resize(w, h) {
    const { gl, small } = this; this.w = w; this.h = h
    for (const k of ['hdr', 'lin', 'glow', 'refX', 'ref', 'vol', 'volR', 'shipX', 'far']) this[k]?.free()
    const half = [Math.max(8, w >> 1), Math.max(8, h >> 1)], d = Math.max(1.6, w / (small ? 260 : 720), h / (small ? 460 : 620)), v = [Math.max(8, Math.round(w / d)), Math.max(8, Math.round(h / d))]
    this.hdr = target(gl, w, h, { samples: Math.min(gl.maxSamples, small ? 2 : 4), depthTex: true }); this.lin = target(gl, w, h); this.glow = target(gl, ...half)
    const low = [Math.max(8, Math.round(w * .36)), Math.max(8, Math.round(h * .36))]; this.refX = target(gl, ...low, { samples: Math.min(gl.maxSamples, small ? 2 : 4), depthTex: true }); this.ref = target(gl, ...low, { mips: true })
    this.vol = target(gl, ...v, { format: 'rg16f' }); this.volR = target(gl, v[0] >> 1, v[1] >> 1, { format: 'rg16f' })
    this.shipX = target(gl, w, h, { format: 'rg16f', samples: Math.min(gl.maxSamples, 4), depthTex: true }); this.far = target(gl, Math.round(w * (small ? .75 : .8)), Math.round(h * (small ? .75 : .8)))
    this.post.resize(w, h)
  }

  // Camera with a shift lens: verticals stay upright and the subject can sit off-centre.
  camera({ eye, at, fov, sx = 0, sy = 0, up = [0, 1, 0], near = .1, far = 900 }) {
    const p = M.persp(fov * PI / 180, this.w / this.h, near, far); p[8] = -sx; p[9] = -sy
    const vp = M.mul(p, M.look(eye, at, up)); return { eye, vp, ivp: M.inv(vp), ray: M.inv(M.mul(p, M.look([0, 0, 0], V.sub(at, eye), up))) /* directions only, exact however far out the camera is */, fov, starA: Math.min(1, this.h / 820) ** 1.7 /* same light from fewer, larger pixels */, starK: 1.5 / (2 * Math.tan(fov * PI / 360) / this.h) ** 2 }
  }
  sun(dir, center, r, depth = 60) {
    const eye = V.mad(center, dir, depth / 2), up = Math.abs(dir[1]) > .95 ? [1, 0, 0] : [0, 1, 0]
    return { dir, m: M.mul(M.ortho(r, .1, depth), M.look(eye, center, up)), n: 2 * r / this.sm.w * 1.6 }
  }

  // The launcher as a list of [mesh, node, matrix].
  launcher(v) {
    const L = [], B = v.base, r = 'rocket'
    if (v.core !== null) L.push([r, 'core', v.core ? M.mul(B, v.core) : B])
    if (v.boost) v.boost.forEach((m, i) => L.push([r, 'booster', M.chain(B, m || M.id(), M.move((i ? 1 : -1) * STACK.booster, 0, 0), i ? M.rot([0, 1, 0], PI) : M.id())]))
    L.push(...this.ship(M.mul(B, M.move(0, STACK.ship, 0)), v.doors || 0)); return L
  }
  ship(m, open = 0) {
    const w = HINGE[2], L = [['rocket', 'ship', m]]
    for (const s of [-1, 1]) { const a = PI + s * w; L.push(['rocket', s < 0 ? 'doorL' : 'doorR', M.chain(m, M.move(Math.sin(a), 0, Math.cos(a)), M.rot([0, 1, 0], s * open * 2.0))]) }
    return L
  }

  draw(list, prog) {
    const { gl } = this; let last = null
    for (const [name, node, m, part] of list) { const g = this.mesh[name]; if (!g || !g.nodes[node]) continue; if (g !== last) { gl.bindVertexArray(g.vao); last = g } gl.uniformMatrix4fv(prog.u.uM.loc, false, m); drawNode(gl, g, node, part) }
  }
  surface(list, cam, L, { flip, prog = this.pr.surf, ...extra } = {}) {
    const { gl } = this, s = L.sun
    gl.enable(gl.DEPTH_TEST); gl.depthMask(prog !== this.pr.decal); gl.depthFunc(gl.LEQUAL)
    use(gl, prog, {
      uVP: cam.vp, uCam: cam.eye, uPal: pal, uDet: this.det, uEnvA: L.envA, uEnvB: L.envB || L.envA, uEnvK: L.envK || 0, uEnvG: L.envG || [1, 1], uSunD: s ? s.dir : L.dir || [0, 1, 0], uSun: L.sunI || 0, uSh: this.sm, uShM: s ? s.m : M.id(), uShOn: s ? 1 : 0, uShT: 1 / this.sm.w, uShN: s ? s.n : 0,
      uGlow: L.glow ?? 1, uHot: L.hot || 0, uAo: L.ao ?? 1, uT: L.t || 0, uGain: 1, uFl: L.fl || OFF, uHemi: L.hemi || [0, 0], uRow: L.row || [0, 0, 0, 0], uToR: L.toR || M.id(), uCyl: L.cyl || new Float32Array(12), uCylOn: L.cyl ? 1 : 0, ...extra,
    })
    gl.enable(gl.CULL_FACE); gl.frontFace(flip ? gl.CW : gl.CCW); this.draw(list, prog); gl.disable(gl.CULL_FACE); gl.frontFace(gl.CCW); gl.depthMask(true)
  }
  shadows(list, sun) {
    const { gl, pr } = this; into(gl, this.sm); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); use(gl, pr.depth, { uVP: sun.m }); this.draw(list, pr.depth); gl.disable(gl.POLYGON_OFFSET_FILL)
  }
  begin(t) { const { gl } = this; into(gl, t); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND) }
  full(prog, vals, to) { const { gl } = this; gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); if (to !== undefined) into(gl, to); use(gl, prog, vals); tri(gl) }

  // ---- one frame. `back` paints the distance, `groups` are solids with their light, `vol` is smoke or cloud.
  frame(v, to = null) {
    const { gl, pr } = this, cam = this.camera(v.cam), t = v.t
    if (v.sun) this.shadows(v.casters, v.sun)
    if (v.ground && v.ground.uRefOn > .01) this.pass(v, { ...cam, eye: [cam.eye[0], -cam.eye[1], cam.eye[2]], vp: M.mul(cam.vp, M.scale(1, -1, 1)) }, this.refX, this.ref, this.volR, true)
    this.pass(v, cam, this.hdr, this.lin, this.vol, false)
    if (v.wall) v.post.crosses = 1 - v.wall.up
    const px = p => { const m = cam.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5 + .5, w > 0 ? 1 : 0, Math.min(1, (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w * .5 + .5)] }
    this.post.run(this.lin, this.hdr.depth, to, { t, bloom: .09, knee: 1.1, ...v.post, glare: (v.glare || []).map(([p, k]) => { const q = px(p); q[2] *= k; q[3] -= 4e-4; return q }) })
  }
  pass(v, cam, X, out, vol, flip) {
    const { gl, pr } = this, t = v.t; if (flip) cam.ivp = M.inv(cam.vp)
    this.begin(X); this.full(v.back[0], { uIVP: cam.ivp, uCam: cam.eye, uT: t, uStarK: cam.starK, uGain: 1, ...v.back[1], uStars: flip ? 0 : (v.back[1].uStars ?? 1) * (cam.starA ?? 1) })
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL)
    if (v.ground && !flip) { gl.bindVertexArray(this.empty); use(gl, pr.ground, { uVP: cam.vp, uY: 0, uCam: cam.eye, uT: t, uGain: 1, uRefOn: 1, uRef: this.ref, uPud: this.pud, uDet: this.det, uRes: [this.w, this.h], uSh: this.sm, uShT: 1 / this.sm.w, uShN: .05, ...v.ground }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
    for (const g of v.groups) if (g.list.length) this.surface(g.list, cam, g.L, { flip })
    if (v.decals && !flip) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); for (const d of v.decals) this.surface(d.list, cam, d.L, { prog: pr.decal, uAtlas: this.tex.atlas, uInk: d.ink }); gl.disable(gl.BLEND) }
    if (v.wall && !flip) this.plates(v.wall)
    X.resolve(); gl.disable(gl.DEPTH_TEST)
    const s = v.vol
    if (s) {
      if (s.field && (flip || !v.ground || v.ground.uRefOn <= .01)) this.field(s.field)
      this.full(s.prog, { uIVP: cam.ivp, uCam: cam.eye, uT: t, uDepth: X.depth, uN3: this.n3, uFrame: v.frame || 0, uShape: this.shapeT, uLight: this.lightT, ...s.vals, ...(flip ? { uLamps: 0 } : {}) }, vol)
    }
    const P = v.plumes?.length ? v.plumes : null
    if (P) {
      const A = new Float32Array(32), B = new Float32Array(32), C = new Float32Array(32)
      P.slice(0, 8).forEach((p, i) => { A.set([...p.o, p.len], i * 4); B.set([...p.d, p.gain], i * 4); C.set([p.r0, p.r1, p.dia || 0, p.core ?? 6], i * 4) })
      this.full(pr.plume, { uIVP: cam.ivp, uCam: cam.eye, uT: t, uFloor: v.floor ?? -1e5, uNoFloor: 0, uDepth: X.depth, uA: A, uB: B, uC: C, uN: Math.min(8, P.length) }, this.glow)
    }
    this.full(pr.merge, { uX: X, uVol: vol, uGlowT: this.glow, uPx: [1 / vol.w, 1 / vol.h], uOn: [s ? 1 : 0, P ? 1 : 0] }, out)
    if (flip) out.mip()
  }
  // ---- the wall of steel plates (wall.js): one draw, every plate placed by a row of a small texture
  wallMesh({ pos, nor, id, idx }) {
    const { gl } = this; if (this.wall) { gl.deleteVertexArray(this.wall.vao); this.wall.b.forEach(b => gl.deleteBuffer(b)); gl.deleteTexture(this.wall.tex) }
    const vao = gl.createVertexArray(), b = [], n = id[id.length - 1] + 1; gl.bindVertexArray(vao); [[pos, 3], [nor, 3], [id, 1]].forEach(([d, k], i) => { b[i] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, 0, 0) }); b[3] = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b[3]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null)
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 6, n); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); this.wall = { vao, b, tex, count: idx.length, n }
  }
  plates(p) {
    const { gl, pr, wall } = this; if (!wall) return; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, wall.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 6, wall.n, gl.RGBA, gl.FLOAT, p.data)
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW)
    use(gl, pr.plate, { uPose: wall.tex, uVP: p.vp, ...p.u }); gl.bindVertexArray(wall.vao); gl.drawElements(gl.TRIANGLES, wall.count, gl.UNSIGNED_SHORT, 0); gl.disable(gl.CULL_FACE)
  }
  field(b) { // the coarse smoke density and light, refreshed once a frame, four layers to a draw
    const { gl, pr } = this, n = DIM[2]; gl.bindVertexArray(this.empty); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST)
    const fill = (t, prog, vals) => {
      if (!t.slabs) t.slabs = Array.from({ length: n / 4 }, (_, i) => { const f = gl.createFramebuffer(), at = [0, 1, 2, 3].map(k => gl.COLOR_ATTACHMENT0 + k); gl.bindFramebuffer(gl.FRAMEBUFFER, f); at.forEach((a, k) => gl.framebufferTextureLayer(gl.FRAMEBUFFER, a, t.tex, 0, i * 4 + k)); gl.drawBuffers(at); return f })
      use(gl, prog, vals); gl.viewport(0, 0, t.w, t.h); t.slabs.forEach((f, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.uniform1f(prog.u.uZ.loc, (i * 4 + .5) / n); tri(gl) })
    }
    fill(this.shapeT, pr.shape, { ...b, uDz: 1 / n }); fill(this.lightT, pr.light, { ...b, uDz: 1 / n, uShape: this.shapeT })
  }

  // ---- the launch site
  pad(v, to) {
    const { pr } = this, lamps = v.lamps ?? 1, fire = v.fire || 0, list = this.launcher(v), bodies = list.slice(), uBank = this.banks
    if (v.site) {
      bodies.push(['pad', 'table', M.id()])
      for (let i = 0; i < 4; i++) bodies.push(['pad', 'arm', M.chain(M.rot([0, 1, 0], PI / 4 + i * PI / 2), M.move(0, 1.15, 3.62), M.rot([1, 0, 0], -.125 + (v.open || 0) * .62))])
      this.masts.forEach(b => bodies.push(['pad', 'mast', M.mul(M.move(b[0], 0, b[2]), M.rot([0, 1, 0], Math.atan2(-b[0], -b[2])))]))
      v.words.forEach(([w, m]) => bodies.push(['letters', w, m], ['pad', 'row', M.mul(m, M.move(0, 0, 2.2))]))
    }
    const sun = this.sun(V.norm([-.52, .42, .74]), [0, 12, 0], 27, 120), fl = new Float32Array(8), by = v.base[13]
    if (fire > 0) { fl.set([0, by - 2.2, 0, fire * 520]); fl.set([0, by - 9, 0, fire * 260], 4) }
    const row = [.25, v.rowZ ?? 3.7, 9 * lamps * (v.row ?? 1), v.rowX ?? 15.1]
    const L = { envA: this.cubePad, envB: this.cubeFire, envK: Math.min(1, fire) * .85, envG: [lamps, 1], sun, sunI: 1.15 * lamps, fl, hemi: [.012 * lamps, .02 * lamps], glow: lamps, hot: fire * 14 + (v.warm || 0), t: v.t, row, toR: M.inv(v.base), cyl: v.cyl === false ? null : new Float32Array([0, 0, 1, 24, -STACK.booster, 0, .72, 14.4, STACK.booster, 0, .72, 14.4]) }
    const k = v.smoke, field = k && { uBoxC: k.c, uBoxH: k.h, uAge: k.age, uRise: k.rise, uT: v.t, uVent: k.vent, uFl: fl }
    this.frame({
      ...v, sun, casters: bodies, groups: [{ list: bodies, L }], back: [pr.padback, { uFire: fire, uStars: v.stars ?? 1, uLamps: lamps, uBank }], floor: v.site ? 1.2 : -1e5,
      decals: v.ink && [{ list: [['decals', 'vb', M.mul(v.base, M.move(0, STACK.ship, 0))]], L, ink: v.ink }],
      ground: v.site && { uFire: fire, uSunD: sun.dir, uSun: .55 * lamps, uLamps: lamps, uFl: fl, uRow: row, uBank, uShM: sun.m, uShOn: 1, uRefOn: v.mirror ?? 1 },
      vol: k && { prog: pr.march, field, vals: { ...field, uLamps: lamps, uKey: lamps, uGain: 1, uDens: k.dens ?? 1.5, uSmoke: 1, uBank } },
      glare: v.site ? this.masts.slice(0, 2).map(b => [b, lamps * 1.1]) : [],
    }, to)
  }

  // ---- above the clouds
  air(v, to) {
    const { pr } = this, list = this.launcher(v), fire = v.fire || 0, fl = new Float32Array(8), down = V.mul([v.base[4], v.base[5], v.base[6]], -1), o = [v.base[12], v.base[13], v.base[14]]
    if (fire > 0) { fl.set([...V.mad(o, down, 3), fire * 420]); fl.set([...V.mad(o, down, 12), fire * 260], 4) }
    const S = { uSunD: v.sunD, uBand: v.band, uGlowS: v.glow, uSunOn: v.sunOn, uDip: v.dip || 0, uFill: 0 }, mid = V.mad(o, down, -12), sun = this.sun(v.sunD, mid, 20, 80)
    const L = { envA: this.cubeAir, envB: this.cubeFire, envK: fire * .10, sun, sunI: 4.6 * v.sunOn, fl, hemi: v.hemi || [.02, .10], hot: fire * 14, t: v.t, toR: M.inv(v.base), cyl: v.cyl }
    this.frame({
      ...v, sun, casters: list, groups: [{ list, L }], back: [pr.air, { ...S, uStars: v.stars ?? 1 }], decals: v.ink && [{ list: [['decals', 'vb', M.mul(v.base, M.move(0, STACK.ship, 0))]], L, ink: v.ink }],
      vol: v.deck && { prog: pr.clouds, vals: { ...S, uDeck: v.deck, uOff: v.off || [0, 0], uFl: fl, uCloud: 1, uHaze: 0, uGone: [1e6, 2e6] } }, glare: [[V.mad(v.cam.eye, v.sunD, 600), v.sunOn * 2.2]],
    }, to)
  }

  // ---- from the clouds to orbit, all in the frame of the orbit that follows
  climb(v, to) {
    const { pr } = this, sun = this.sun(v.sunD, v.focus, v.reach, 80), S = { uSunA: v.uSunA, uBand: v.uBand, uGlowS: v.uGlowS, uSunOn: 1, uDip: v.dip, uFill: 0 }, cam = this.camera(v.cam)
    const L = { envA: this.cubeAir, envB: this.cubeOrb, envK: v.envK, sun, sunI: 4.6, hemi: v.hemi, t: v.t, ao: 1 }
    this.frame({
      ...v, sun, casters: v.list, groups: [{ list: v.list, L }], back: [pr.climb, { ...this.planet(v), ...S, uDeckM: v.deckM, uStarM: v.starM, uMix: v.mix, uStars: v.stars }], decals: v.decals.map(d => ({ L, ...d })), glare: [[V.mad(v.cam.eye, v.sunD, 600), 2.3]],
      vol: v.cloud > .003 && { prog: pr.clouds, vals: { ...S, uSunD: v.uSunA, uDeck: v.deck, uOff: v.off, uFl: OFF, uCloud: v.cloud, uHaze: v.haze, uGone: v.gone, uCam: v.from, uIVP: M.mul(v.toDeck, cam.ivp) } },
    }, to)
  }

  // ---- at the black hole, which sits at the origin. The ship is drawn on its own, then found again by the bent rays.
  hole(v, to) {
    const { gl, pr } = this, cam = this.camera(v.cam), t = v.t, S = v.ship, wide = M.mul(M.scale(.86, .86, 1), cam.vp) // drawn a little wider than the screen: near the edges, bent light comes from outside it
    const H = { uCam: cam.eye, uAx: v.disc[0], uAy: v.disc[1], uAz: v.disc[2], uT: t, uDisc: v.glow ?? 1, uFlare: v.flare || 0, uStarK: cam.starK * v.starK, uStars: (v.stars ?? 1) * cam.starA, uMilky: v.milky ?? 1, uMap: this.map, uPud: this.pud, uShip: this.shipX, uVP: wide, uShipP: S ? S.at : [0, 1e4, 0], uShipOn: 0, uStarG: v.starG }
    if (S) {
      this.cube(this.cubeHole, pr.holeenv, { ...H, uCam: V.sub(S.at, S.back || [0, 0, 0]), uStars: 0, uKeyD: V.norm([-.78, .50, .42]) })
      const L = { envA: this.cubeHole, envG: [S.env ?? 1.6, 1], dir: V.norm([-.62, .62, .48]), sunI: S.key ?? 2.2, hemi: [.05, .05], hot: S.hot || 0, t, glow: 1 }
      gl.bindVertexArray(this.empty); into(gl, this.shipX); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND)
      this.surface(S.list, { ...cam, vp: wide }, L, { prog: S.bend ? pr.bent : pr.surf, uRaw: 1, uFade: S.fade ?? 1, ...(S.bend ? { uBend: S.bend[0], uBend2: S.bend[1], uTilt: S.tilt || 0, uBack: S.back || [0, 0, 0], uAx: v.disc[0], uAy: v.disc[1], uAz: v.disc[2] } : {}) }); this.shipX.resolve()
    }
    this.full(pr.hole, { ...H, uIVP: cam.ray, uShipOn: S ? 1 : 0 }, this.far)
    const post = { t, bloom: .11, knee: 1, ...v.post, glare: [], crosses: v.wall ? 1 - v.wall.up : 1 }; if (!v.wall) return this.post.run(this.far, this.shipX.depth, to, post)
    this.begin(this.hdr); this.full(pr.copy, { a: this.far }); this.plates(v.wall); this.hdr.resolve(); this.full(pr.merge, { uX: this.hdr, uVol: this.vol, uGlowT: this.glow, uPx: [0, 0], uOn: [0, 0] }, this.lin); this.post.run(this.lin, this.hdr.depth, to, post)
  }

  // ---- in orbit. `geo` says which way the planet lies and how it is turned.
  planet(v) { return { uPl: v.center, uPr: v.radius, uGeo: v.geo, uEarth: this.tex.earth, uPud: this.pud, uSunD: v.sunD, uCity: v.city ?? 1, uAir: v.air ?? 1 } }
  orbit(v, to) {
    const { pr } = this, E = this.planet(v), sun = this.sun(v.sunD, v.focus || [0, 0, 0], v.reach || 6, 60)
    const L = { envA: this.cubeOrb, sun, sunI: v.sunI ?? 5, hemi: v.hemi || [.004, .05], hot: v.hot || 0, t: v.t, ao: 1, glow: v.lamp ?? 1, dir: v.sunD }
    this.frame({ ...v, sun, casters: v.list, groups: [{ list: v.list, L }], back: [pr.orbit, { ...E, uStars: v.stars ?? .7, uSunOn: v.sunOn ?? 1, uSunS: v.sunFar ?? 1 }], decals: (v.decals || []).map(d => ({ L, ...d })), glare: [[V.mad(v.cam.eye, v.sunD, 600), 2.4 * (v.sunOn ?? 1)]] }, to)
  }
}

// East, north and up of the map's centre, turned so that `lat`/`lon` (degrees from the centre of the map) sits under `up`.
export function geo(up, heading, dLat = 0, dLon = 0) {
  const n = V.norm(up); let e = V.norm(V.cross([0, 0, -1], n)), t = V.cross(n, e); const c = Math.cos(heading), s = Math.sin(heading)
  ;[e, t] = [V.add(V.mul(e, c), V.mul(t, s)), V.add(V.mul(e, -s), V.mul(t, c))]
  const r = M.mul(M.rot(t, -dLon * PI / 180), M.rot(e, dLat * PI / 180)); return [...M.dir(r, e), ...M.dir(r, t), ...M.dir(r, n)]
}
