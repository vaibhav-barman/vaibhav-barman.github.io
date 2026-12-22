// A small WebGL2 toolkit: programs, framebuffers, a fullscreen triangle and bloom.
export function createGL(canvas, opts = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve })
  if (!gl) { document.documentElement.classList.add('no-gl'); return null }
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear')
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); document.documentElement.classList.add('no-gl') })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  return gl
}

const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n'
const TRI = HEAD + 'out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0,1);}'

export function program(gl, fs, vs, defines = '') {
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s)
      console.error(log + '\n' + src.split('\n').map((l, i) => i + 1 + ': ' + l).join('\n').slice(0, 9000))
      throw new Error('shader: ' + log)
    }
    return s
  }
  const p = gl.createProgram()
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs ? HEAD + defines + vs : TRI))
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, HEAD + defines + (vs ? '' : 'in vec2 uv;') + fs))
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p))
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i), name = a.name.replace(/\[0\]$/, '')
    u[name] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size }
  }
  return { p, u }
}

// Sets uniforms by name; textures are given as { tex } and get units in order.
export function use(gl, prog, vals) {
  gl.useProgram(prog.p)
  let unit = 0
  for (const k in vals) {
    const u = prog.u[k]; if (!u) continue
    const v = vals[k], l = u.loc
    if (v && (v.tex || v instanceof WebGLTexture)) {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(l, unit++)
    } else if (u.type === gl.FLOAT) u.size > 1 ? gl.uniform1fv(l, v) : gl.uniform1f(l, v)
    else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(l, v)
    else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(l, v)
    else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(l, v)
    else if (u.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(l, false, v)
    else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v)
    else gl.uniform1i(l, v)
  }
}

export function target(gl, w, h, { format = 'rgba16f', linear = true, wrap = false, data = null } = {}) {
  const F = {
    rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT],
    rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
  }[format]
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, F[0], w, h, 0, F[1], F[2], data)
  const f = linear ? gl.LINEAR : gl.NEAREST, wr = wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, wr], [gl.TEXTURE_WRAP_T, wr]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  const fb = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { tex, fb, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb) } }
}

export function into(gl, t, W, H) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null)
  gl.viewport(0, 0, t ? t.w : W, t ? t.h : H)
}
export const tri = gl => gl.drawArrays(gl.TRIANGLES, 0, 3)

// Canvas 2D drawing uploaded as a mipmapped texture.
export function canvasTexture(gl, w, h, draw, { mip = true, aniso = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  if (mip) gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const ext = aniso && gl.getExtension('EXT_texture_filter_anisotropic')
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8)
  return { tex, w, h }
}

// Dual-filter bloom: progressively halved, then added back up.
export class Bloom {
  constructor(gl, levels = 5) {
    this.gl = gl; this.levels = levels; this.chain = []
    this.down = program(gl, `uniform sampler2D a;uniform vec2 px;uniform float knee;uniform int first;out vec4 o;
      vec3 S(vec2 d){vec3 c=min(texture(a,uv+d*px).rgb,vec3(24.));if(first==1){float l=max(c.r,max(c.g,c.b));c*=smoothstep(knee,knee+.7,l);}return c;}
      void main(){vec3 c=S(vec2(0))*4.;c+=S(vec2(-1,-1))+S(vec2(1,-1))+S(vec2(-1,1))+S(vec2(1,1));o=vec4(c/8.,1);}`)
    this.up = program(gl, `uniform sampler2D a;uniform vec2 px;uniform float k;out vec4 o;
      void main(){vec3 c=vec3(0);
      c+=texture(a,uv+vec2(-2,0)*px).rgb+texture(a,uv+vec2(2,0)*px).rgb+texture(a,uv+vec2(0,-2)*px).rgb+texture(a,uv+vec2(0,2)*px).rgb;
      c+=2.*(texture(a,uv+vec2(-1,1)*px).rgb+texture(a,uv+vec2(1,1)*px).rgb+texture(a,uv+vec2(1,-1)*px).rgb+texture(a,uv+vec2(-1,-1)*px).rgb);
      o=vec4(c/12.*k,1);}`)
  }
  resize(w, h) {
    this.chain.forEach(t => t.free()); this.chain = []
    for (let i = 0; i < this.levels; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.chain.push(target(this.gl, w, h)) }
  }
  run(src, knee = 0.8, spread = 0.85) {
    const { gl, chain } = this; let from = src
    gl.disable(gl.BLEND)
    chain.forEach((t, i) => { into(gl, t); use(gl, this.down, { a: from, px: [1 / from.w, 1 / from.h], knee, first: i ? 0 : 1 }); tri(gl); from = t })
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    for (let i = chain.length - 1; i > 0; i--) { const a = chain[i]; into(gl, chain[i - 1]); use(gl, this.up, { a, px: [0.5 / a.w, 0.5 / a.h], k: spread }); tri(gl) }
    gl.disable(gl.BLEND)
    return chain[0]
  }
}
