// HDR render target, dual-filter bloom, filmic tone curve, calm area for text, dither.
import * as T from './three.module.min.js'

const V = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
const mat = (f, u) => new T.ShaderMaterial({ vertexShader: V, fragmentShader: 'varying vec2 v;' + f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false })

export class Post {
  constructor(renderer, { levels = 6, samples = 4 } = {}) {
    this.r = renderer; this.levels = levels; this.samples = samples
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false
    this.scene = new T.Scene(); this.scene.add(this.quad)
    this.down = mat(`uniform sampler2D a;uniform vec2 px;uniform float knee,first;
      vec3 S(vec2 d){vec3 c=texture2D(a,v+d*px).rgb;c=c.r+c.g+c.b<1e4?clamp(c,0.,40.):vec3(0.);if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(knee,knee*1.8+.2,l);}return c;}
      void main(){vec3 c=S(vec2(0))*4.+S(vec2(-1,-1))+S(vec2(1,-1))+S(vec2(-1,1))+S(vec2(1,1));gl_FragColor=vec4(c/8.,1.);}`,
      { a: { value: null }, px: { value: new T.Vector2() }, knee: { value: 1 }, first: { value: 1 } })
    this.up = mat(`uniform sampler2D a;uniform vec2 px;uniform float k;
      void main(){vec3 c=texture2D(a,v+vec2(-2,0)*px).rgb+texture2D(a,v+vec2(2,0)*px).rgb+texture2D(a,v+vec2(0,-2)*px).rgb+texture2D(a,v+vec2(0,2)*px).rgb;
      c+=2.*(texture2D(a,v+vec2(-1,1)*px).rgb+texture2D(a,v+vec2(1,1)*px).rgb+texture2D(a,v+vec2(1,-1)*px).rgb+texture2D(a,v-px).rgb);gl_FragColor=vec4(c/12.*k,1.);}`,
      { a: { value: null }, px: { value: new T.Vector2() }, k: { value: .85 } })
    this.up.blending = T.AdditiveBlending; this.up.transparent = true
    this.final = mat(`uniform sampler2D a,b;uniform float bloom,exposure,t,lift,sat;uniform vec4 scrim;uniform vec2 scrimK;uniform vec3 scrimC;
      vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      vec3 enc(vec3 c){return mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055,c*12.92,step(c,vec3(.0031308)));}
      void main(){vec3 c=texture2D(a,v).rgb+texture2D(b,v).rgb*bloom;c=film(c*exposure);
      float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);c=enc(c);
      vec2 e=(v-scrim.xy)*scrimK;c=mix(c,scrimC,scrim.w*smoothstep(scrim.z,scrim.z*.4,length(e)));
      c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+fract(t)*61.,vec2(.06711056,.00583715))))-.5)/200.;gl_FragColor=vec4(c,1.);}`,
      { a: { value: null }, b: { value: null }, bloom: { value: .5 }, exposure: { value: 1 }, t: { value: 0 }, lift: { value: 0 }, sat: { value: 1.05 }, scrim: { value: new T.Vector4(.5, .5, .5, 0) }, scrimK: { value: new T.Vector2(1, .62) }, scrimC: { value: new T.Vector3() } })
    this.chain = []
  }
  resize(w, h) {
    const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }
    this.rt?.dispose(); this.chain.forEach(t => t.dispose()); this.chain = []
    this.rt = new T.WebGLRenderTarget(w, h, { ...o, samples: this.samples })
    for (let i = 0; i < this.levels; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.chain.push(new T.WebGLRenderTarget(w, h, { ...o, depthBuffer: false })) }
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam) }
  render(scene, camera, { bloom = .5, knee = 1, exposure = 1, t = 0, sat = 1.05, scrim, scrimK, scrimC } = {}) {
    const { r, chain, down, up, final } = this, auto = r.autoClear
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera)
    r.autoClear = false
    let from = this.rt
    chain.forEach((c, i) => { down.uniforms.a.value = from.texture; down.uniforms.px.value.set(1 / from.width, 1 / from.height); down.uniforms.knee.value = knee; down.uniforms.first.value = i ? 0 : 1; this.pass(down, c); from = c })
    for (let i = chain.length - 1; i > 0; i--) { up.uniforms.a.value = chain[i].texture; up.uniforms.px.value.set(.5 / chain[i].width, .5 / chain[i].height); this.pass(up, chain[i - 1]) }
    const u = final.uniforms
    u.a.value = this.rt.texture; u.b.value = chain[0].texture; u.bloom.value = bloom; u.exposure.value = exposure; u.t.value = t; u.sat.value = sat
    if (scrim) u.scrim.value.set(...scrim); if (scrimK) u.scrimK.value.set(...scrimK); if (scrimC) u.scrimC.value.set(...scrimC)
    this.pass(final, null)
    r.autoClear = auto
  }
}

export function makeRenderer(canvas) {
  let r
  try { r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }) } catch { document.documentElement.classList.add('no-gl'); return null }
  r.toneMapping = T.NoToneMapping; r.setPixelRatio(1)
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); document.documentElement.classList.add('no-gl') })
  return r
}
