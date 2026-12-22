import { Stage, keys, mix, smooth, clamp, isSmall } from '../shared/stage.js'
import { createGL, program, use, canvasTexture } from '../shared/gl.js'
import { projects } from '../shared/content.js'

const $ = s => document.querySelector(s)
// Seventeen notes, C4 to E5. Each drives a pair of plate modes (n, m, sign); higher notes draw finer figures.
const NOTE = ['C4', 'C♯4', 'D4', 'D♯4', 'E4', 'F4', 'F♯4', 'G4', 'G♯4', 'A4', 'A♯4', 'B4', 'C5', 'C♯5', 'D5', 'D♯5', 'E5']
const MODE = [[1, 3, 1], [2, 3, -1], [1, 4, -1], [2, 4, 1], [3, 4, -1], [2, 5, -1], [3, 5, 1], [2, 6, 1], [4, 5, -1], [3, 6, -1], [4, 6, 1], [3, 7, 1], [5, 6, -1], [4, 7, -1], [5, 7, 1], [4, 8, 1], [7, 5, -1]]
const KEYS = 'awsedftgyhujkolp;'
const HOLD = { triagent: 11, twelfthman: 6, blog: 15, selfrag: 12, crag: 13 }
const slot = [...$('main').childNodes].find(n => n.nodeType === 8 && n.data === 'projects')
if (slot) projects.forEach((p, i) => {
  const s = document.createElement('section'), k = HOLD[p.id]
  s.id = p.id; s.dataset.scene = p.id; s.className = 'gutter' + (i % 2 ? ' r' : '')
  s.innerHTML = `<div><h2>${p.name}</h2><dl class="io"><dt>In</dt><dd>${p.in}</dd><dt>Out</dt><dd>${p.out}</dd></dl><p>${p.text}</p>
    <ul class="nums">${p.nums.map(([b, t]) => `<li><b>${b}</b>${t}</li>`).join('')}</ul>
    <div class="links"><button class="btn" type="button" data-note="${k}">Hear it in ${NOTE[k].replace(/\d/, '')}</button><a href="${p.url}">Code on GitHub</a>${p.live ? `<a href="${p.live}">Live demo</a>` : ''}</div></div>`
  slot.before(s)
})
slot?.remove()

// The keyboard
const piano = $('.piano'), whites = NOTE.filter(n => !n.includes('♯')).length
{ let w = 0; const black = []
  NOTE.forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = i; b.setAttribute('aria-label', n); b.textContent = KEYS[i].toUpperCase(); if (n.includes('♯')) { b.className = 'b'; b.style.left = `${w / whites * 100}%`; black.push(b) } else { b.className = 'w'; w++; piano.append(b) } })
  piano.append(...black) }

const FIELD = `
uniform vec3 uA,uB;uniform float uMix,uName;uniform sampler2D uSdf;uniform vec3 uTouch;
float mode(vec3 k,vec2 p){vec2 q=(p*.5+.5)*3.14159265;return .5*(cos(k.x*q.x)*cos(k.y*q.y)+k.z*cos(k.y*q.x)*cos(k.x*q.y));}
vec3 field(vec2 p){ // amplitude and its slope
  float e=.004;vec3 r;
  #define M(P) mix(mode(uA,P),mode(uB,P),uMix)
  float a=M(p);r=vec3(a,M(p+vec2(e,0))-M(p-vec2(e,0)),M(p+vec2(0,e))-M(p-vec2(0,e)));r.yz/=2.*e;
  if(uName>.001){vec4 t=texture(uSdf,vec2(p.x*.5+.5,p.y*.5+.5));vec3 n=vec3(t.r*.95,(t.gb*2.-1.)*1.9*step(.004,t.r));r=mix(vec3(abs(r.x),r.yz*sign(r.x)),n,uName);}
  float d=length(p-uTouch.xy);float g=1.-uTouch.z*exp(-d*d*22.);r.x*=g;return r;}`

const canvas = $('#sky'), gl = createGL(canvas)
if (gl) await start()

async function start() {
  const small = isSmall(), N = small ? 90000 : 240000
  await Promise.race([document.fonts.load('200px "SG Expanded"'), new Promise(r => setTimeout(r, 2500))])
  const sdf = nameField()

  // Grains move by transform feedback: random hops, longer where the plate shakes harder.
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n'
  const tf = (() => {
    const vs = HEAD + `layout(location=0) in vec2 p;out vec2 q;uniform float uT,uE,uD;${FIELD}
      uvec2 pcg(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v=v^(v>>16u);v.x+=v.y*1664525u;v.y+=v.x*1664525u;return v^(v>>16u);}
      void main(){vec2 r=vec2(pcg(uvec2(uint(gl_VertexID),floatBitsToUint(uT))))/4294967295.;vec3 f=field(p);float a=abs(f.x);
      float s=(mix(.0031,.0044*step(a,.012)+.0012,uName)+pow(a,.85)*.055*uE)*(.25+1.1*r.y);vec2 d=vec2(cos(r.x*6.2831853),sin(r.x*6.2831853))*s;
      vec2 g=f.yz*(uName>.5?1.:sign(f.x));float gl2=length(g);if(gl2>1e-4)d-=g/gl2*min(gl2*mix(.00055,.0016,uName),mix(.0034,.0075,uName))*min(1.,a*9.)*uE*uD;
      vec2 t=normalize(p-uTouch.xy+1e-5);d-=t*uTouch.z*.010*exp(-dot(p-uTouch.xy,p-uTouch.xy)*9.)*smoothstep(0.,.05,length(p-uTouch.xy));
      q=p+d;q=mix(q,2.*sign(q)*.985-q,step(.985,abs(q)));q=clamp(q,-.985,.985);}`
    const c = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x }, p = gl.createProgram()
    gl.attachShader(p, c(gl.VERTEX_SHADER, vs)); gl.attachShader(p, c(gl.FRAGMENT_SHADER, HEAD + 'void main(){}')); gl.transformFeedbackVaryings(p, ['q'], gl.SEPARATE_ATTRIBS); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p))
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size } }
    return { p, u }
  })()
  const seed = new Float32Array(N * 2); for (let i = 0; i < seed.length; i++) seed[i] = (Math.random() * 2 - 1) * .97
  const buf = [0, 1].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, seed, gl.DYNAMIC_COPY); return b })
  const vao = buf.map(b => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return v }), fb = gl.createTransformFeedback(), empty = gl.createVertexArray()
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null)

  const plate = program(gl, `in vec3 w;in vec2 l;flat in int f;${FIELD}uniform float uT,uE;uniform vec3 uEye;out vec4 o;
    float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float rr(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
    void main(){
      if(f==0){ // soft shadow on the floor
        vec2 p=l-vec2(.10,-.16);float d=rr(p,vec2(1.),.05);float s=smoothstep(.62,-.42,d);float c=smoothstep(.16,-.10,rr(l-vec2(.02,-.03),vec2(.94),.05));o=vec4(.42,.22,.0,(s*.40+c*.22));return;}
      if(f==2){float k=.5+.5*l.y;o=vec4(mix(vec3(.030,.026,.020),vec3(.20,.165,.10),smoothstep(.1,.95,k))+vec3(.30,.24,.10)*smoothstep(.90,1.,k),1.);return;}
      float e=rr(l,vec2(1.),.035),aa=fwidth(e);if(e>aa)discard;
      vec3 F=field(l*.995);float b=sin(uT*41.)*.55+sin(uT*27.)*.45;
      vec3 n=normalize(vec3(-F.yz*b*.030*uE,1.));vec3 V=normalize(uEye-w),L=normalize(vec3(-.55,.75,.95)),H=normalize(V+L);
      float br=h(vec2(floor(l.y*620.),3.))*.5+h(vec2(floor(l.y*1300.),9.))*.5;
      float sp=pow(max(0.,dot(n,H)),34.),sp2=pow(max(0.,dot(normalize(n+vec3((br-.5)*.10,0.,0.)),H)),120.);
      vec3 R=reflect(-V,n);float fr=pow(1.-max(0.,dot(n,V)),3.2);
      vec3 c=vec3(.0060,.0056,.0062)*(1.+.5*br)+vec3(1.,.58,.05)*fr*(.55+.45*R.y)*.34+vec3(1.,.92,.78)*(sp*.055+sp2*.05);
      c+=vec3(1.,.86,.55)*.030*smoothstep(.2,1.,abs(F.x))*uE*(.5+.5*b);
      float bolt=length(l);c=mix(c,vec3(.36,.33,.28)*(.55+.6*max(0.,dot(normalize(vec3(l/.034,.6)),L))),smoothstep(.034,.031,bolt));c*=1.-.6*smoothstep(.052,.034,bolt)*smoothstep(.030,.034,bolt);
      c+=vec3(1.,.75,.25)*smoothstep(-.012,-.002,e)*.35;
      o=vec4(pow(c,vec3(1./2.2)),smoothstep(aa,-aa*.2,e));}`,
    `uniform mat4 uVP;out vec3 w;out vec2 l;flat out int f;uniform float uH;
     const vec2 Q[6]=vec2[](vec2(-1),vec2(1,-1),vec2(1),vec2(-1),vec2(1),vec2(-1,1));
     void main(){int t=gl_VertexID/6,i=gl_VertexID%6;vec2 q=Q[i];
      if(t==0){l=q*2.1;w=vec3(l,-.46);f=0;}
      else if(t<5){vec2 a=t==1?vec2(0,-1):t==2?vec2(1,0):t==3?vec2(0,1):vec2(-1,0);vec2 s=vec2(-a.y,a.x);w=vec3(a*.998+s*q.x*.978,q.y*.5*.045-.0225);l=q;f=2;}
      else{l=q*1.01;w=vec3(l,0.);f=1;}
      gl_Position=uVP*vec4(w,1.);}`)
  const grain = program(gl, `in float s,k;uniform float uShade;out vec4 o;void main(){vec2 c=gl_PointCoord*2.-1.;float r=dot(c,c);if(r>1.)discard;
      if(uShade>.5){o=vec4(0,0,0,.42*(1.-r));return;}
      float d=.62+.38*clamp(dot(normalize(vec3(c.x,-c.y,sqrt(1.-r)+.2)),normalize(vec3(-.5,.75,.7))),0.,1.);vec3 col=mix(vec3(1.,.985,.94),vec3(1.,.86,.60),s*s*.55)*d*k;o=vec4(col,1.);}`,
    `layout(location=0) in vec2 p;uniform mat4 uVP;uniform float uT,uE,uPx,uShade,uHop;${FIELD}out float s,k;
      float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
      void main(){float id=float(gl_VertexID);s=h1(id*.137+1.);float r2=h1(id*.071+7.);vec3 f=field(p);float a=abs(f.x);
      float z=pow(a,1.2)*uHop*uE*abs(sin(uT*(5.+6.*s)+r2*40.))*(.2+r2*r2*1.8)+.004+.017*r2*r2*exp(-a*11.);
      vec3 w=vec3(p,z);if(uShade>.5)w=vec3(p+vec2(.55,-.75)*z*.55+vec2(.0022,-.003),.0015);
      gl_Position=uVP*vec4(w,1.);gl_PointSize=max(1.,uPx/gl_Position.w*(.72+.75*r2)*(uShade>.5?1.35:1.));k=.90+.10*s;}`)

  // cam: where the plate sits on screen, how it is tilted, how big it is.
  const names = [...document.querySelectorAll('[data-scene]')].map(e => e.dataset.scene)
  const wide = [
    { sx: 0, sy: .30, az: 0, el: 52, d: 2.92 }, { sx: -.44, sy: .0, az: 26, el: 40, d: 3.15 },
    { sx: .46, sy: .02, az: -22, el: 56, d: 3.05 }, { sx: -.46, sy: .02, az: 16, el: 64, d: 3.0 }, { sx: .46, sy: .0, az: -36, el: 44, d: 3.1 }, { sx: -.46, sy: .02, az: 45, el: 50, d: 3.25 }, { sx: .46, sy: .02, az: -10, el: 70, d: 3.05 },
    { sx: -.48, sy: .02, az: 32, el: 38, d: 3.15 }, { sx: .48, sy: .06, az: -24, el: 58, d: 3.1 }, { sx: 0, sy: .42, az: 45, el: 36, d: 3.5 },
  ]
  const tall = wide.map((k, i) => ({ ...k, sx: 0, sy: i ? .48 : .34, d: i ? 5.2 : 5.1, el: i ? k.el : 60, az: k.az * .8 }))
  const track = { wide: keys(wide), tall: keys(tall) }
  const FIG = [-1, 8, 11, 6, 15, 12, 13, 9, 16, -2] // -1: his name, -2: an at sign

  const st0 = { a: MODE[2], b: MODE[2], mix: 1, name: 1, nameT: 1, e: 1.5, fig: null, played: -99, which: 'name' }, touch = { x: 9, y: 9, z: 0, on: 0 }
  const show = (fig, kick = 1.35) => { if (st0.fig === fig) return; st0.fig = fig; st0.e = Math.max(st0.e, kick); if (fig < 0) { st0.nameT = 1; st0.which = fig === -1 ? 'name' : 'at' } else { st0.nameT = 0; if (st0.name > .6) { st0.a = st0.b = MODE[fig]; st0.mix = 1 } else { st0.a = st0.b; st0.b = MODE[fig]; st0.mix = 0 } } }
  const vals = () => ({ uA: st0.a, uB: st0.b, uMix: st0.mix, uName: st0.name, uSdf: sdf[st0.which], uTouch: [touch.x, touch.y, touch.z] })
  let cur = 0, VP, eye, seedT = 1

  const stepSim = (n, dt) => {
    gl.enable(gl.RASTERIZER_DISCARD)
    for (let i = 0; i < n; i++) {
      st0.mix = Math.min(1, st0.mix + dt * 3.2); st0.name += Math.sign(st0.nameT - st0.name) * Math.min(Math.abs(st0.nameT - st0.name), dt * 4); st0.e += ((st0.nameT ? .30 : .36) - st0.e) * (1 - Math.exp(-dt * .85)); touch.z += (touch.on - touch.z) * .12
      seedT += .61803; use(gl, tf, { uT: seedT % 977 + i * .013, uE: st0.e, uD: 1, ...vals() })
      gl.bindVertexArray(vao[cur]); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, fb); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buf[1 - cur])
      gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, N); gl.endTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); cur = 1 - cur
    }
    gl.disable(gl.RASTERIZER_DISCARD)
  }
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s } return o }

  const stage = window.__stage = new Stage({
    canvas, stack: 1100, maxDpr: 2, startScale: .9,
    render(st) {
      const k = track[st.portrait ? 'tall' : 'wide'](st.s), i = Math.round(st.s), t = st.t; if (window.__art) Object.assign(k, window.__art)
      if (!st.portrait) { const a = st.short * Math.max(0, 1 - st.s), b = st.short * Math.max(0, st.s - wide.length + 2); k.d *= 1 + .15 * a + .22 * b; k.sy += .05 * a + .12 * b } // a low window leaves less room above the words
      if (t - st0.played > 7 || (i !== st0.sec && st0.sec !== undefined)) { if (i !== st0.sec) st0.played = -99; show(FIG[i]) } st0.sec = i
      if (!st.filming) stepSim(st.still ? (st0.done ? 0 : 420) : 1, 1 / 60); if (st.still) st0.done = 1

      // Camera on a sphere around the plate, with an off-axis shift
      const D = Math.PI / 180, az = (k.az + st.pointer.x * 5 + Math.sin(t * .11) * 2) * D, el = (k.el + st.pointer.y * 3) * D, f = 1 / Math.tan(30 * D / 1), d = k.d, asp = st.aspect
      eye = [Math.sin(az) * Math.cos(el) * d, -Math.cos(az) * Math.cos(el) * d, Math.sin(el) * d]
      const z = eye.map(v => v / d), x = [Math.cos(az), Math.sin(az), 0], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
      const V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, -d, 1], n = .1, F = 60
      const P = [f / asp, 0, 0, 0, 0, f, 0, 0, -k.sx, -k.sy, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0]
      VP = mul(P, V); st0.cam = { x, y, z, f, asp, sx: k.sx, sy: k.sy }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, st.w, st.h); gl.clearColor(1, .7765, .102, 1); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE)
      gl.bindVertexArray(empty); use(gl, plate, { ...vals(), uVP: VP, uT: t, uE: st0.e, uEye: eye }); gl.drawArrays(gl.TRIANGLES, 0, 36)
      const px = st.h * .0066 * (small ? 1.15 : 1)
      gl.bindVertexArray(vao[cur])
      for (const s of [1, 0]) { use(gl, grain, { ...vals(), uVP: VP, uT: t, uE: st0.e, uPx: px, uShade: s, uHop: .20 }); gl.drawArrays(gl.POINTS, 0, N) }
      gl.bindVertexArray(null)
      document.body.classList.toggle('away', st.s > .6)
    },
  })
  stage.warm = n => stepSim(n, 1 / 60)
  window.__show = f => { show(f); st0.played = 1e9 }

  // A finger on the plate stills it there, and the sand gathers.
  addEventListener('pointermove', e => {
    const c = st0.cam; if (!c || e.target.closest?.('.piano')) { touch.on = 0; return }
    const nx = (e.clientX / innerWidth * 2 - 1 - c.sx) * c.asp / c.f, ny = (1 - e.clientY / innerHeight * 2 - c.sy) / c.f, r = [0, 1, 2].map(i => c.x[i] * nx + c.y[i] * ny - c.z[i]), q = -eye[2] / r[2], X = eye[0] + r[0] * q, Y = eye[1] + r[1] * q
    touch.on = Math.abs(X) < 1 && Math.abs(Y) < 1 ? 1 : 0; if (touch.on) { touch.x = X; touch.y = Y }
  }, { passive: true })
  document.addEventListener('pointerleave', () => { touch.on = 0 })

  // Sound only ever starts from a key press or a button.
  let ctx, out
  const tone = i => {
    if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); out = ctx.createDynamicsCompressor(); const g = ctx.createGain(); g.gain.value = .5; out.connect(g); g.connect(ctx.destination) }
    ctx.resume?.(); const t = ctx.currentTime, f = 261.63 * Math.pow(2, i / 12)
    ;[[1, .34, 2.6], [2.76, .085, 1.5], [5.4, .035, .7], [.5, .10, 2.2]].forEach(([k, g, d]) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * k; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .012); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a); a.connect(out); o.start(t); o.stop(t + d + .05) })
  }
  const play = i => { try { tone(i) } catch {} st0.fig = null; show(i, 1.7); st0.played = stage.t; const b = piano.querySelector(`[data-k="${i}"]`); if (b) { b.classList.add('on'); clearTimeout(b.tm); b.tm = setTimeout(() => b.classList.remove('on'), 260) } if (stage.still) { stepSim(420, 1 / 60); stage.once() } }
  let down = false, last = -1
  const at = e => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.piano button'); return b ? +b.dataset.k : -1 }
  piano.addEventListener('pointerdown', e => { down = true; last = at(e); if (last >= 0) play(last); e.target.releasePointerCapture?.(e.pointerId) })
  addEventListener('pointerup', () => { down = false; last = -1 })
  piano.addEventListener('pointermove', e => { if (!down) return; const k = at(e); if (k >= 0 && k !== last) { last = k; play(k) } })
  piano.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.k) { e.preventDefault(); play(+e.target.dataset.k) } })
  addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || /input|textarea/i.test(e.target.tagName)) return; const k = KEYS.indexOf(e.key.toLowerCase()); if (k >= 0) play(k) })
  document.querySelectorAll('[data-note]').forEach(b => b.addEventListener('click', () => play(+b.dataset.note)))
  stage.start(); window.__ready = true

  // Distance to the lettering, plus the way back to it: the sand's map of where it may rest.
  function nameField() {
    const S = 512, make = draw => {
      const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; draw(x)
      const d = x.getImageData(0, 0, S, S).data, INF = 1e9, g = new Float64Array(S * S); for (let i = 0; i < S * S; i++) g[i] = d[i * 4 + 3] > 127 ? 0 : INF
      const f = new Float64Array(S), v = new Int32Array(S), z = new Float64Array(S + 1), out = new Float64Array(S)
      const edt = () => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < S; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r) } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF } k = 0; for (let q = 0; q < S; q++) { while (z[k + 1] < q) k++; const r = v[k]; out[q] = f[r] + (q - r) * (q - r) } }
      for (let a = 0; a < S; a++) { for (let b = 0; b < S; b++) f[b] = g[b * S + a]; edt(); for (let b = 0; b < S; b++) g[b * S + a] = out[b] } for (let b = 0; b < S; b++) { for (let a = 0; a < S; a++) f[a] = g[b * S + a]; edt(); for (let a = 0; a < S; a++) g[b * S + a] = out[a] }
      const r = Float32Array.from(g, v => Math.sqrt(v) / S * 2), p = new Uint8Array(S * S * 4), G = (a, b) => r[Math.max(0, Math.min(S - 1, b)) * S + Math.max(0, Math.min(S - 1, a))]
      for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) { const j = ((S - 1 - b) * S + a) * 4, w = r[b * S + a]; let u = G(a + 1, b) - G(a - 1, b), q = G(a, b - 1) - G(a, b + 1); const l = Math.hypot(u, q) || 1; p[j] = Math.min(255, Math.pow(Math.min(1, w / .30), .72) * 255); p[j + 1] = (u / l * .5 + .5) * 255; p[j + 2] = (q / l * .5 + .5) * 255; p[j + 3] = 255 }
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, p); for (const [k, v2] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v2)
      return { tex }
    }
    return {
      name: make(x => { x.textAlign = 'center'; x.font = '100px "SG Expanded", Arial Black, sans-serif'; x.letterSpacing = '-4px'; for (const [w, y] of [['Vaibhav', 232], ['Barman', 356]]) { const k = 452 / x.measureText(w).width; x.save(); x.translate(256, y); x.scale(k, 1.12); x.fillText(w, 0, 0); x.restore() } }),
      at: make(x => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.translate(256, 256); x.rotate(-Math.PI / 4); x.font = '430px "SG Expanded", Arial Black, sans-serif'; const k = Math.min(1, 400 / x.measureText('@').width); x.scale(k, k); x.fillText('@', 0, 14) }),
    }
  }
}
