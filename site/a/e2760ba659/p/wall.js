// The tech stack: one steel plate per skill, bolted together into a wall. Far away the plates are points of light among the stars;
// they fly in and lock into place, and the black hole tears them off again. The names are ordinary text on the page. Each one is
// given exactly the same movement as its plate, so they stay sharp, can be read aloud, selected and searched.
import { V, M } from './gl.js'
import { smooth, clamp, mix } from '../shared/stage.js'

const { sin, cos, pow, hypot, max, min } = Math, FOV = 28 * Math.PI / 180, ease = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10) }
const rnd = (i, k) => { const x = sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x) }

export const PLATE_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in float aI;
uniform sampler2D uPose;uniform mat4 uVP;out vec3 vP,vN,vT;out vec2 vL;flat out vec4 vS;flat out vec4 vK;
void main(){int i=int(aI+.5);mat4 m=mat4(texelFetch(uPose,ivec2(0,i),0),texelFetch(uPose,ivec2(1,i),0),texelFetch(uPose,ivec2(2,i),0),texelFetch(uPose,ivec2(3,i),0));vS=texelFetch(uPose,ivec2(4,i),0);vK=texelFetch(uPose,ivec2(5,i),0);
  vec4 w=m*vec4(aP,1.);vP=w.xyz;vN=mat3(m)*aN;vT=mat3(m)*vec3(1,0,0);vL=aP.xy;gl_Position=uVP*w;}`

// Brushed steel. The brushing runs along the plate, so light is smeared up and down and stays crisp from side to side:
// that gives the tall bands that slide over the metal when the light or the eye moves.
export const PLATE = `in vec3 vP,vN,vT;in vec2 vL;flat in vec4 vS;flat in vec4 vK;out vec4 o;uniform float uZ,uT,uDrift,uSweep;uniform vec3 uLamp;uniform vec4 uOver;uniform float uOverK;NOISE
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float bump_(float x,float c,float w){x=(x-c)/w;return exp(-x*x);}
float lights(float a,float e,float w){ // a: left to right, e: up and down, w: how much the surface blurs from side to side
  float k=.43+.72*bump_(a,-.60,.28+w)+.40*bump_(a,.155,.034+w)+.72*bump_(a,.74,.24+w)-.10*bump_(a,.33,.08+w)+.12*bump_(a,-.12,.05+w);
  return max(k,.02)*(.86+.34*smoothstep(-.5,.7,e))+1.15*smoothstep(.55,1.15,e)-.20*smoothstep(-.45,-1.1,e);}
void main(){
  vec3 N=normalize(vN),E=normalize(vec3(0,0,uZ)-vP),T=normalize(vT),B=cross(N,T);vec2 h=vS.xy*.5;float u=vK.z;
  float flat_=smoothstep(1.1*u,2.6*u,min(h.x-abs(vL.x),h.y-abs(vL.y)));vec4 r4=h42(vec2(vS.z,7.1));
  // no two plates lie quite the same, and none is perfectly flat
  float px=length(fwidth(vL))*.7071,fine=smoothstep(1.7,.6,px);vec2 q=vL+vS.z*vec2(37.,91.);
  float l1=vn(q*vec2(.011,1.35)),l2=vn(q*vec2(.05,2.9)+7.),wave=vn(q*vec2(.006,.021)+3.)-.5;
  vec3 n=normalize(N+(T*((r4.x-.5)*.060+wave*.030)+B*((r4.y-.5)*.05+((l1-.5)*.30+(l2-.5)*.20)*fine))*flat_);
  // a rivet in every corner
  vec2 c=abs(vL)-(h-9.5*u);float R=3.1*u,d=length(c),aa=max(px,.35),dome=1.-smoothstep(R-aa,R+aa*.5,d),ring=smoothstep(R*2.1,R*1.02,d)*(1.-dome);
  if(dome>0.){vec2 s=sign(vL)*c/R;vec3 m=normalize(vec3(s*.95,sqrt(max(1.-dot(s,s)*.9,.02))));n=normalize(mix(n,T*m.x+B*m.y+N*m.z,dome));}
  vec3 r=reflect(-E,n);float a=atan(r.x,max(r.z,1e-3)),e=asin(clamp(r.y,-1.,1.)),L=lights(a-uDrift,e,mix(.012,.05,flat_));if(r.z<0.)L=.10+.25*max(r.y,0.);
  L*=mix(1.,.955+.18*((l1-.5)+(l2-.5)*.7)*fine+.06*(r4.z-.5),flat_);L*=1.-.62*ring;
  L+=.85*bump_(a-uDrift,uSweep,.045)*smoothstep(1.2,.2,abs(uSweep));                 // a glint that crosses the wall
  vec2 g=(vP.xy-uLamp.xy)/vec2(95.,330.)/max(u,.6);L+=uLamp.z*.42*exp(-dot(g,g))*(.6+.4*max(n.z,0.)); // the lamp at the pointer
  if(vS.w>.5)L=L*mix(.40,.052,flat_*(1.-dome))+.004;                               // the group names: the same steel, blackened
  if(uOverK>.001&&vK.y<.5){vec2 s=max(abs(vP.xy-uOver.xy-vec2(5.,-16.)*uOverK)-uOver.zw,0.);L*=1.-.55*uOverK*exp(-dot(s,s)/900.);} // shade under a lifted plate
  L=min(L*vK.x,40.);o=OUT(L);}`
export const COPY = `uniform sampler2D a;out vec4 o;NOISE
void main(){float l=texture(a,uv).r;o=OUT(l);}`

export class Wall {
  constructor(world, board) {
    this.w = world; this.board = board; this.els = [...board.querySelectorAll('dt,dd')]; this.head = board.querySelector('h2'); this.lift = this.els.map(() => 0); this.over = -1; this.n = this.els.length; this.data = new Float32Array(this.n * 24); this.shown = ''; this.lamp = 0
    this.els.forEach((e, i) => { e.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'touch') this.over = i }); e.addEventListener('pointerleave', () => { if (this.over === i) this.over = -1 }) })
  }

  fit() { if (this.board.clientWidth !== this.W || this.board.clientHeight !== this.H || innerHeight !== this.vh) this.layout() }
  // Where every name sits on the page, and a plate to match.
  layout() {
    const { board, els, head } = this, W = this.W = board.clientWidth, H = this.H = board.clientHeight; if (!W || !H) return; this.vh = innerHeight
    for (const e of [...els, head]) { e.style.transform = 'none'; e._c = 'none' } const o = board.getBoundingClientRect(), z = this.Z = H / 2 / Math.tan(FOV / 2)
    let row = -1, col = 0; this.P = els.map((e, i) => { const r = e.getBoundingClientRect(), label = e.tagName === 'DT'; if (label) { row++; col = 0 } return { x: r.left - o.left + r.width / 2 - W / 2, y: H / 2 - (r.top - o.top + r.height / 2), w: r.width, h: r.height, label, row, col: col++, a: rnd(i, 1), b: rnd(i, 2), c: rnd(i, 3), d: rnd(i, 4) } })
    const h0 = head.getBoundingClientRect(), bottom = max(...this.P.map(p => H / 2 - p.y + p.h / 2)); this.spill = max(0, bottom + (W <= 760 ? 74 : 60) - innerHeight); this.top = h0.top - o.top
    this.reach = max(...this.P.map(p => p.col + p.row * 1.6)); const t = 1 / Math.tan(FOV / 2)
    this.vp = M.mul([t / (W / H), 0, 0, 0, 0, t, 0, 0, 0, 0, -1.0004, -1, 0, 0, -8, 0], M.move(0, 0, -z)); this.w.wallMesh(this.build()); this.shown = ''
  }
  build() {
    const pos = [], nor = [], id = [], idx = [], S = 5
    this.P.forEach((p, i) => {
      const u = p.u = clamp(p.h / 84, .5, 1.25), R = 6.5 * u, b = 2.6 * u, th = 11 * u, base = () => pos.length / 3, ring = (inset, z, n) => { const at = base(), hw = p.w / 2, hh = p.h / 2, r = R - inset * .8; for (let q = 0; q < 4; q++) for (let k = 0; k <= S; k++) { const a = (q + k / S) * Math.PI / 2, c = cos(a), s = sin(a), sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1; pos.push(sx * (hw - R) + c * r + sx * (R - r - inset), sy * (hh - R) + s * r + sy * (R - r - inset), z); nor.push(c * n[0], s * n[0], n[1]); id.push(i) } return at }
      const N = 4 * (S + 1), join = (a, c) => { for (let k = 0; k < N; k++) { const j = (k + 1) % N; idx.push(a + k, c + k, c + j, a + k, c + j, a + j) } }, cap = (z, nz) => { const at = base(); pos.push(0, 0, z); nor.push(0, 0, nz); id.push(i); return at }
      const c0 = cap(0, 1), r0 = ring(b, 0, [0, 1]); for (let k = 0; k < N; k++) idx.push(c0, r0 + k, r0 + (k + 1) % N)
      const r1 = ring(b * .32, -b * .22, [.62, .78]), r2 = ring(0, -b, [1, .02]), r3 = ring(0, -th, [1, 0]); join(r0, r1); join(r1, r2); join(r2, r3)
      const c1 = cap(-th, -1), r4 = ring(0, -th, [0, -1]); for (let k = 0; k < N; k++) idx.push(c1, r4 + (k + 1) % N, r4 + k)
    })
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), id: new Float32Array(id), idx: new Uint16Array(idx) }
  }

  // Moves plates and names for this moment. Returns what the renderer needs, or null when the wall is out of sight.
  pose(st, s, lens) {
    if (!this.P) return null
    if (s <= 9.44 || s >= 10.62) { if (this.shown !== 'off') { this.shown = 'off'; this.board.classList.remove('rest', 'live'); this.els.forEach(e => { e.style.opacity = e._o = '0' }); this.head.style.opacity = '0' } return null }
    const { W, H, Z, P } = this, q = s < 10 ? 0 : s > 10 ? 1 : st.hold('toolkit'), t = st.t, dt = min(st.dt || 0, .05), A = clamp((s - 9.44) / .53), D = s < 10 ? 0 : s === 10 ? clamp((q - .62) / .38) * .40 : .40 + clamp((s - 10) / .60) * .60
    const pan = this.spill * smooth(.02, .52, q), hx = (lens?.sx || 0) * W / 2, hy = (lens?.sy || 0) * H / 2, far = max(...P.map(p => hypot(p.x - hx, p.y + pan - hy))), rest = A >= 1 && D <= 0, pts = st.pointer
    const lx = pts.x * W / 2, ly = pts.y * H / 2; this.lamp += ((pts.active && rest ? 1 : 0) - this.lamp) * (1 - Math.exp(-dt * 5)); let over = null, overK = 0
    P.forEach((p, i) => {
      const y0 = p.y + pan; let k = this.lift[i]; k += ((rest && this.over === i ? 1 : 0) - k) * (1 - Math.exp(-dt * 11)); if (k < .001) k = 0; this.lift[i] = k
      let m, gain = 1, ink = 1
      if (A < 1) { // from a point of light among the stars to its place
        const a = clamp((A - .36 * (p.col + p.row * 1.6) / this.reach - .07 * p.a) / .57), e = ease(a), left = 1 - e, dist = Z * pow(70, left), f = 1.15 * left * (p.b < .5 ? -1 : 1) * (.4 + p.c), X = mix((p.b * 2 - 1) * W * .62, p.x, e), Y = mix((p.c * 2 - 1) * H * .60, y0, e), c = cos(f), z = sin(f), g = dist / Z
        m = M.chain(M.move((X * c - Y * z) * g, (X * z + Y * c) * g, Z - dist), M.rot([p.a - .5, p.d - .3, p.c - .5], left * (5 + 5 * p.d))); gain = smooth(0, .16, a) * mix(1.7, 1, e); ink = smooth(.62, .93, e)
      } else if (D > 0) { // pulled loose, nearest first, drawn out and gone
        const dx = p.x - hx, dy = y0 - hy, r0 = hypot(dx, dy) || 1, b = clamp((D - .46 * r0 / far - .05 * p.a) / .47), f = pow(clamp((b - .05) / .95), 1.75), peel = smooth(0, .30, b), g = pow(80, f), w = 1.9 * f * f, c = cos(w), z = sin(w), near = 1 - pow(f, .62), X = hx + (dx * c - dy * z) * near, Y = hy + (dx * z + dy * c) * near
        const ux = -(dx * c - dy * z) / r0, uy = -(dx * z + dy * c) / r0, long = 1 + 6 * smooth(.25, .95, f), thin = 1 / Math.sqrt(long), pull = M.basis([ux, uy, 0], [-uy, ux, 0], [0, 0, 1]), back = M.basis([ux, -uy, 0], [uy, ux, 0], [0, 0, 1])
        const lead = 46 * p.u * sin(Math.PI * smooth(0, .5, b)); m = M.chain(M.move(X * g, Y * g, Z - Z * g + lead * g), pull, M.scale(long, thin, thin), back, M.rot([uy, -ux, .25 * (p.a - .5)], -peel * .75 * (1 - f)), M.rot([p.a - .5, p.d - .5, p.b - .5], f * (2 + 3 * p.c)))
        gain = (1 - smooth(.80, .98, f)) * (1 + .5 * f); ink = 1 - smooth(.10, .42, f)
      } else m = k ? M.chain(M.move(p.x, y0, 44 * p.u * k), M.rot([-(ly - y0) / max(p.h, 40), (lx - p.x) / max(p.w, 80), 0.0001], .16 * k * min(1, hypot((ly - y0) / max(p.h, 40), (lx - p.x) / max(p.w, 80)) * 1.4))) : M.move(p.x, y0, 0)
      if (k > overK) { overK = k; over = p }
      this.data.set(m, i * 24); this.data.set([p.w, p.h, i + 1, p.label ? 1 : 0, gain, k > .01 ? 1 : 0, p.u, 0], i * 24 + 16)
      // the name: project the same movement, then take away the place the browser already gives it
      const el = this.els[i], still = rest && !k && !pan; let css = 'none'
      if (!still) { if (ink <= .004) css = ''; else { const F = (r, c) => m[c * 4 + r] * (r === 1 ? -1 : 1) * (c === 1 ? -1 : 1), w = [0, 1, 2, 3].map(c => (c === 3 ? 1 : 0) - F(2, c) / Z), o = []; for (let c = 0; c < 4; c++) o.push(F(0, c) - p.x * w[c], F(1, c) + p.y * w[c], F(2, c), w[c]); css = `matrix3d(${o.map(x => Math.abs(x) < 1e-7 ? 0 : +x.toFixed(7)).join()})` } }
      if (el._c !== css) { el._c = css; if (css) el.style.transform = css } const op = css ? ink.toFixed(3) : '0'; if (el._o !== op) { el._o = op; el.style.opacity = op }
    })
    const hs = smooth(.70, .98, A) * (1 - smooth(.02, .30, D)); this.head.style.opacity = hs.toFixed(3); this.head.style.transform = pan ? `translateY(${-pan.toFixed(1)}px)` : 'none'
    if (this.shown !== 'on') { this.shown = 'on'; this.board.classList.add('live') } this.board.classList.toggle('rest', rest)
    if (A < 1) this.since = t; const u = t - (this.since ?? t) - 3.5, glint = A < 1 ? mix(-.62, .62, clamp((A - .58) / .42)) : u < 0 ? 3 : (u * .44) % 4.6 - 1.1 // a beam that crosses once as the wall closes, then every ten seconds
    return { up: smooth(0, .5, A) * (1 - smooth(.55, 1, D)), data: this.data, n: this.n, vp: this.vp, u: { uZ: Z, uT: t, uDrift: -pts.x * .11 * (st.still ? 0 : 1) + sin(t * .17) * .035, uSweep: glint, uLamp: [lx, ly, this.lamp], uOver: over ? [over.x, over.y + pan, over.w / 2, over.h / 2] : [0, 0, 0, 0], uOverK: overK } }
  }
}
