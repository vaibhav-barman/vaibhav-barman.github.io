// A small WebGL2 layer: context, programs that compile in parallel, render targets,
// and the matrix maths the scene needs. Everything is drawn in one grey channel (R16F),
// which costs a quarter of the memory traffic of a colour pipeline.

const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp samplerCube;precision highp sampler2DArray;precision highp sampler2DShadow;\n'
const TRI = 'out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,1,1);}'

export function createGL(canvas, keep) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!keep })
  if (!gl) return null
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null
  gl.aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  gl.par = gl.getExtension('KHR_parallel_shader_compile')
  const s = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R16F, gl.SAMPLES)
  gl.maxSamples = s && s.length ? s[0] : 0
  return gl
}

// ---- programs. Start them all, then wait: the driver compiles them side by side.
export class Programs {
  constructor(gl) { this.gl = gl; this.list = [] }
  add(fs, vs, defs = '') {
    const gl = this.gl, p = gl.createProgram(), sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s }
    const D = defs ? defs.split(' ').map(d => `#define ${d.replace('=', ' ')}\n`).join('') : ''
    const o = { p, u: {}, vs: sh(gl.VERTEX_SHADER, HEAD + D + (vs || TRI)), fs: sh(gl.FRAGMENT_SHADER, HEAD + D + (vs ? '' : 'in vec2 uv;\n') + fs) }
    gl.linkProgram(p); this.list.push(o); return o
  }
  done(o) { const { gl } = this; return !gl.par || gl.getProgramParameter(o.p, gl.par.COMPLETION_STATUS_KHR) }
  async ready(on = () => {}) {
    const gl = this.gl, all = this.list.filter(o => !o.ok); let n = 0
    for (const o of all) {
      while (!this.done(o)) await new Promise(r => setTimeout(r, 8))
      this.finish(o); on(++n / all.length)
      if (!gl.par) await new Promise(r => setTimeout(r)) // no parallel compile here: give the page a turn between programs
    }
  }
  finish(o) {
    const gl = this.gl
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) {
      const log = [gl.getShaderInfoLog(o.vs), gl.getShaderInfoLog(o.fs), gl.getProgramInfoLog(o.p)].join('\n')
      const n = +(log.match(/0:(\d+)/) || [])[1], src = gl.getShaderSource(gl.getShaderInfoLog(o.vs) ? o.vs : o.fs).split('\n')
      throw new Error('shader: ' + log + (n ? '\n' + src.slice(Math.max(0, n - 3), n + 2).map(l => l.slice(0, 400)).join('\n') : ''))
    }
    const N = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); let unit = 0
    gl.useProgram(o.p)
    const T = { [gl.SAMPLER_2D]: gl.TEXTURE_2D, [gl.SAMPLER_3D]: gl.TEXTURE_3D, [gl.SAMPLER_CUBE]: gl.TEXTURE_CUBE_MAP, [gl.SAMPLER_2D_ARRAY]: gl.TEXTURE_2D_ARRAY, [gl.SAMPLER_2D_SHADOW]: gl.TEXTURE_2D }
    for (let i = 0; i < N; i++) {
      const a = gl.getActiveUniform(o.p, i), name = a.name.replace(/\[0\]$/, ''), loc = gl.getUniformLocation(o.p, a.name)
      const e = o.u[name] = { loc, type: a.type, size: a.size, target: T[a.type] }
      if (e.target) { e.unit = unit++; gl.uniform1i(loc, e.unit) }
    }
    gl.deleteShader(o.vs); gl.deleteShader(o.fs); o.ok = true
  }
}

export function set(gl, p, vals) {
  for (const k in vals) {
    const u = p.u[k]; if (!u) continue
    const v = vals[k]
    if (u.target) { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(u.target, v && v.tex !== undefined ? v.tex : v); continue }
    switch (u.type) {
      case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break
      case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break
      case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break
      case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break
      case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break
      default: gl.uniform1i(u.loc, v)
    }
  }
}
export function use(gl, p, vals) { gl.useProgram(p.p); if (vals) set(gl, p, vals) }

// ---- render targets
const fmt = (gl, f) => ({
  r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT], rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
  r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], rg8: [gl.RG8, gl.RG, gl.UNSIGNED_BYTE], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
})[f]
function params(gl, t, { linear = true, wrap = false, mips = false, aniso = 0 }) {
  const w = wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE
  gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : linear ? gl.LINEAR : gl.NEAREST)
  gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST)
  gl.texParameteri(t, gl.TEXTURE_WRAP_S, w); gl.texParameteri(t, gl.TEXTURE_WRAP_T, w); if (t !== gl.TEXTURE_2D) gl.texParameteri(t, gl.TEXTURE_WRAP_R, w)
  if (aniso && gl.aniso) gl.texParameterf(t, gl.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(gl.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
}
const levels = (...s) => 1 + Math.floor(Math.log2(Math.max(...s)))

// kind '2d' | 'cube' | '3d' | 'array'. samples > 0 draws into renderbuffers and `resolve` copies to the textures.
export function target(gl, w, h, { format = 'r16f', kind = '2d', layers = 1, samples = 0, depth = false, depthTex = false, ...o } = {}) {
  const F = fmt(gl, format), T = { '2d': gl.TEXTURE_2D, cube: gl.TEXTURE_CUBE_MAP, '3d': gl.TEXTURE_3D, array: gl.TEXTURE_2D_ARRAY }[kind], n = o.mips ? levels(w, h) : 1
  const t = { w, h, T, kind, layers, samples, tex: gl.createTexture(), fb: gl.createFramebuffer(), all: [] }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, t.tex)
  if (kind === '3d' || kind === 'array') gl.texStorage3D(T, n, F[0], w, h, layers); else gl.texStorage2D(T, n, F[0], w, h)
  params(gl, T, o)
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb)
  if (kind === '2d') gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, t.tex, 0)
  if (depthTex) {
    t.depth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t.depth); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); params(gl, gl.TEXTURE_2D, { linear: false })
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.depth, 0)
  } else if (depth && !samples) { const r = gl.createRenderbuffer(); t.all.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r) }
  if (samples) {
    t.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.ms)
    for (const [f, a] of [[F[0], gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const r = gl.createRenderbuffer(); t.all.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r)
    }
  }
  t.resolve = () => {
    if (!t.ms) return
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fb)
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    if (t.depth) gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
  }
  t.mip = () => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, t.tex); gl.generateMipmap(T) }
  t.free = () => { gl.deleteTexture(t.tex); if (t.depth) gl.deleteTexture(t.depth); gl.deleteFramebuffer(t.fb); if (t.ms) gl.deleteFramebuffer(t.ms); t.all.forEach(r => gl.deleteRenderbuffer(r)) }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return t
}
export function into(gl, t, layer) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? (t.ms || t.fb) : null)
  if (t && layer !== undefined) {
    if (t.kind === 'cube') gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + layer, t.tex, 0)
    else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.tex, 0, layer)
  }
  if (t) gl.viewport(0, 0, t.w, t.h); else gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
}
export const tri = gl => gl.drawArrays(gl.TRIANGLES, 0, 3)
export function depthMap(gl, n) { // shadow map with hardware comparison
  const tex = gl.createTexture(), fb = gl.createFramebuffer()
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n); params(gl, gl.TEXTURE_2D, {})
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { tex, fb, w: n, h: n }
}
export function imageTexture(gl, src, { format = 'rgba8', flip = true, ...o } = {}) {
  const tex = gl.createTexture(), F = fmt(gl, format), w = src.width, h = src.height
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texStorage2D(gl.TEXTURE_2D, o.mips ? levels(w, h) : 1, F[0], w, h); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, F[1], F[2], src)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (o.mips) gl.generateMipmap(gl.TEXTURE_2D)
  params(gl, gl.TEXTURE_2D, o)
  return { tex, w, h }
}

// ---- meshes. Vertex: position (3 floats), normal (3 bytes) + shade (1 byte), uv (2 floats), material + seed (2 bytes)
export function mesh(gl, { pos, nor, uv, mat, idx, nodes }) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao)
  const buf = (loc, data, n, type, norm, int) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); int ? gl.vertexAttribIPointer(loc, n, type, 0, 0) : gl.vertexAttribPointer(loc, n, type, norm, 0, 0) }
  buf(0, pos, 3, gl.FLOAT, false); buf(1, nor, 4, gl.BYTE, true); buf(2, uv, 2, gl.FLOAT, false); buf(3, mat, 2, gl.UNSIGNED_BYTE, false, true)
  const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  return { vao, nodes, n: idx.length }
}
export function drawNode(gl, m, name, part = 1) { const r = m.nodes[name]; gl.drawElements(gl.TRIANGLES, part < 1 ? Math.floor(r[1] / 3 * part) * 3 : r[1], gl.UNSIGNED_INT, r[0] * 4) }

// ---- maths. Matrices are column-major, vectors are plain arrays.
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], mad: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
}
export const M = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0] },
  ortho(r, n, f) { return [1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1] },
  look(e, c, up = [0, 1, 0]) { const z = V.norm(V.sub(e, c)); let x = V.cross(up, z); x = V.norm(x); const y = V.cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1] },
  move: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
  scale: (s, t = s, u = s) => [s, 0, 0, 0, 0, t, 0, 0, 0, 0, u, 0, 0, 0, 0, 1],
  rot(ax, a) { const [x, y, z] = V.norm(ax), c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1] },
  basis: (x, y, z, p = [0, 0, 0]) => [...x, 0, ...y, 0, ...z, 0, ...p, 1],
  pt: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]],
  dir: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]],
  chain: (...a) => a.reduce((x, y) => M.mul(x, y)),
  inv(m) {
    const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m, A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g, G = i * o - j * n, H = i * p - k * n, I = i * q - l * n, J = j * p - k * o, K = j * q - l * o, L = k * q - l * p, t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G)
    return [(f * L - g * K + h * J) * t, (c * K - b * L - d * J) * t, (o * F - p * E + q * D) * t, (k * E - j * F - l * D) * t, (g * I - e * L - h * H) * t, (a * L - c * I + d * H) * t, (p * C - n * F - q * B) * t, (i * F - k * C + l * B) * t, (e * K - f * I + h * G) * t, (b * I - a * K - d * G) * t, (n * E - o * C + q * A) * t, (j * C - i * E - l * A) * t, (f * H - e * J - g * G) * t, (a * J - b * H + c * G) * t, (o * B - n * D - p * A) * t, (i * D - j * B + k * A) * t]
  },
}
