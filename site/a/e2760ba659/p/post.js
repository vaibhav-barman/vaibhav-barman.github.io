// The darkroom: bloom, a black-and-white film curve, grain, and the small crosses of a Hasselblad reseau plate,
// which only show where the picture is bright, as on the Apollo frames.
import { use, set, into, tri, target } from './gl.js'

const DOWN = `uniform sampler2D a;uniform vec2 px;uniform float knee,first;out vec4 o;
float S(vec2 d){float c=min(texture(a,uv+d*px).r,40.);c=c>=0.?c:0.;return first>.5?c*smoothstep(knee,knee*2.,c):c;}
void main(){o=vec4((S(vec2(0))*4.+S(vec2(-1,-1))+S(vec2(1,-1))+S(vec2(-1,1))+S(vec2(1,1)))/8.,0,0,1);}`
const UP = `uniform sampler2D a;uniform vec2 px;uniform float k;out vec4 o;
void main(){float c=texture(a,uv+vec2(-2,0)*px).r+texture(a,uv+vec2(2,0)*px).r+texture(a,uv+vec2(0,-2)*px).r+texture(a,uv+vec2(0,2)*px).r;
c+=2.*(texture(a,uv+vec2(-1,1)*px).r+texture(a,uv+vec2(1,1)*px).r+texture(a,uv+vec2(1,-1)*px).r+texture(a,uv-px).r);o=vec4(c/12.*k,0,0,1);}`
const FINAL = `uniform sampler2D a,b,uDepth;uniform vec2 uRes;uniform float bloom,exposure,t,grain,vig,fade,cross_;uniform vec4 uGlare[6];uniform float uAsp,lift,veil,drift;uniform vec4 uScrim,uBoxA,uBoxB;uniform vec2 uBoxK,uSoft;uniform float uScrimK;out vec4 o;
float shade(vec2 p,vec4 b){return 1.-smoothstep(0.,1.,length(max(abs(p-b.xy)-b.zw,0.)/uSoft));} // a soft shadow behind a block of words
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 c=uv-.5;c.x*=uAsp;float l=texture(a,uv).r+texture(b,uv).r*bloom;
  // starbursts from the aperture blades, for the few lamps that face the lens
  for(int i=0;i<6;i++){vec4 g=uGlare[i];if(g.z<=0.)continue;float vis=0.;for(int k=0;k<4;k++)vis+=step(g.w,texture(uDepth,g.xy+vec2(k&1,k>>1)*.004-.002).r)*.25;if(vis<=0.)continue;vec2 d=uv-g.xy;d.x*=uAsp;float r=length(d)+1e-4,an=atan(d.y,d.x)+.35;float ray=pow(abs(cos(an*3.)),90.)+.5*pow(abs(cos(an*3.+.9)),160.);l+=g.z*vis*(ray*.0032/(r+.012)*exp(-r*9.)+.00055/(r*r+.0016)*exp(-r*5.));}
  l*=exposure*(1.-vig*3.56*dot(c,c)/(uAsp*uAsp+1.));vec2 e=(uv-uScrim.xy)/uScrim.zw;l*=1.-uScrimK*smoothstep(1.,.25,length(e));if(uBoxK.x>0.)l*=1.-uBoxK.x*shade(uv,uBoxA);if(uBoxK.y>0.)l*=1.-uBoxK.y*shade(uv,uBoxB);if(veil>0.){vec2 q=vec2(uv.x*uAsp,uv.y+drift*4.2)*2.4;float n=0.,a=.5;for(int i=0;i<4;i++){n+=a*vn(q);q=q*2.1+3.7;a*=.5;}l=mix(l,.13+.18*uv.y+.34*n,smoothstep(0.,1.,veil*2.1-1.1*n));}l+=lift;l=l*(2.55*l+.02)/(l*(2.40*l+.62)+.13);l=clamp(l,0.,1.);
  l=l<.0031308?l*12.92:1.055*pow(l,1./2.4)-.055;
  vec2 px=gl_FragCoord.xy,m=uRes*.5,s=vec2(uRes.y*.236),q=abs(mod(px-m+s*.5,s)-s*.5);float u=uRes.y/900.,arm=11.*u,th=.62*max(1.,u*.9);float x=max(step(q.x,th)*step(q.y,arm),step(q.y,th)*step(q.x,arm));l-=x*cross_*smoothstep(.10,.75,l)*.55;
  float g=h(px+fract(t*7.13)*vec2(311.,173.))+h(px*.5+fract(t*3.7)*vec2(97.,211.))-1.;l+=g*grain*(.35+1.3*sqrt(l)*(1.1-l));l+=(h(px+.5)-.5)/255.;o=vec4(vec3(clamp(l*fade,0.,1.)),1.);}`

export class Post {
  constructor(gl, progs, levels = 6) { this.gl = gl; this.levels = levels; this.chain = []; this.down = progs.add(DOWN); this.up = progs.add(UP); this.final = progs.add(FINAL) }
  resize(w, h) { this.chain.forEach(t => t.free()); this.chain = []; for (let i = 0; i < this.levels && Math.min(w, h) > 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.chain.push(target(this.gl, w, h)) } }
  bloom(src, knee) {
    const { gl, chain, down, up } = this; let from = src
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(down.p)
    chain.forEach((c, i) => { into(gl, c); set(gl, down, { a: from, px: [1 / from.w, 1 / from.h], knee, first: i ? 0 : 1 }); tri(gl); from = c })
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(up.p)
    for (let i = chain.length - 1; i > 0; i--) { const a = chain[i]; into(gl, chain[i - 1]); set(gl, up, { a, px: [.5 / a.w, .5 / a.h], k: .86 }); tri(gl) }
    gl.disable(gl.BLEND)
  }
  run(src, depth, to, { knee = 1, bloom = .1, exposure = 1, t = 0, grain = .022, vig = .35, fade = 1, crosses = 1, glare = [], lift = 0, veil = 0, drift = 0, scrim = [.5, .5, 1, 1, 0], words = [] } = {}) {
    const { gl } = this; this.bloom(src, knee); into(gl, to)
    const g = new Float32Array(24); glare.slice(0, 6).forEach((v, i) => g.set(v, i * 4))
    use(gl, this.final, { a: src, b: this.chain[0], uDepth: depth, uRes: [src.w, src.h], bloom, exposure, t, grain, vig, fade, cross_: crosses, uGlare: g, uAsp: src.w / src.h, lift, veil, drift, uScrim: scrim.slice(0, 4), uScrimK: scrim[4], uBoxA: words[0]?.box || [0, 0, 0, 0], uBoxB: words[1]?.box || [0, 0, 0, 0], uBoxK: [words[0]?.k || 0, words[1]?.k || 0], uSoft: words[0]?.soft || [.2, .2] }); tri(gl)
  }
}
