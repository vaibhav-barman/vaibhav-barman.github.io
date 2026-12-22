import { Stage, mix, smooth, clamp, isSmall } from '../shared/stage.js'
import { createGL, program, use, target, into, tri } from '../shared/gl.js'
import { projects } from '../shared/content.js'

const $ = s => document.querySelector(s)
const PICS = { triagent: 'hand', twelfthman: 'cricket', blog: 'nib', selfrag: 'eye', crag: 'lens' }, SHALLOW = 3
const slot = [...$('main').childNodes].find(n => n.nodeType === 8 && n.data === 'projects')
if (slot) projects.forEach((p, i) => {
  const s = document.createElement('section')
  s.id = p.id; s.dataset.scene = p.id; s.className = 'gutter' + (i % 2 ? '' : ' r') + (i >= SHALLOW ? ' deep' : '')
  s.innerHTML = `<div><h2>${p.name}</h2><dl class="io"><dt>In</dt><dd>${p.in}</dd><dt>Out</dt><dd>${p.out}</dd></dl><p>${p.text}</p>
    <ul class="nums">${p.nums.map(([b, t]) => `<li><b>${b}</b>${t}</li>`).join('')}</ul>
    <div class="links"><a href="${p.url}">Code on GitHub</a>${p.live ? `<a href="${p.live}">Live demo</a>` : ''}</div></div><div class="pic" data-pic="${PICS[p.id]}"></div>`
  slot.before(s)
})
slot?.remove()

const WAVES = `
// Surface slope: a handful of crossing swells plus whatever the visitor stirs up.
uniform float uT,uAsp,uScroll;uniform sampler2D uSim;
vec2 swell(vec2 p){p.y-=uScroll;vec2 g=vec2(0);
  #define W(ax,ay,k,w,a,f) {vec2 d=vec2(ax,ay);g+=d*cos(dot(d,p)*k-uT*w+f+1.3*sin(dot(p,vec2(-ay,ax))*k*.37+uT*w*.31))*a;}
  W(.94,.34,13.,1.15,.0056,0.) W(-.42,.91,17.,1.4,.0052,2.1) W(.18,-.98,23.,1.7,.0040,4.4) W(-.88,-.47,29.,2.0,.0034,1.2) W(.66,.75,41.,2.5,.0022,3.3) W(-.71,.70,53.,2.9,.0016,5.2) W(.31,.95,71.,3.4,.0008,.7)
  return g;}
vec2 stir(vec2 p){vec2 u=p/vec2(uAsp,1.),e=1./vec2(textureSize(uSim,0));
  return vec2(texture(uSim,u+vec2(e.x,0)).r-texture(uSim,u-vec2(e.x,0)).r,texture(uSim,u+vec2(0,e.y)).r-texture(uSim,u-vec2(0,e.y)).r)*.5;}`

const canvas = $('#sky'), gl = createGL(canvas)
if (gl) await start()

async function start() {
  const small = isSmall()
  // Lens maps: how far each ray must bend, 16 bits per axis.
  const names = [...new Set([...document.querySelectorAll('[data-pic]')].map(e => e.dataset.pic))], maps = {}
  await Promise.all(names.map(async n => {
    const im = new Image(); im.src = new URL(`maps/${n}.png`, import.meta.url).href; await im.decode()
    const c = document.createElement('canvas'), w = c.width = im.width, h2 = c.height = im.height, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0)
    const d = x.getImageData(0, 0, w, h2).data, h = h2 / 2, f = new Float32Array(w * h * 2)
    for (let i = 0; i < w * h; i++) { f[i * 2] = ((d[i * 4] * 256 + d[i * 4 + 1]) / 65535 * 2 - 1) * .12; const j = (i + w * h) * 4; f[i * 2 + 1] = ((d[j] * 256 + d[j + 1]) / 65535 * 2 - 1) * .12 }
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, w, h, 0, gl.RG, gl.FLOAT, f)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    maps[n] = { tex: t }
  }))

  const light = program(gl, `uniform float uPx;in vec2 s;out vec4 o;void main(){vec2 a=dFdx(s),b=dFdy(s);o=vec4(min(abs(a.x*b.y-a.y*b.x)/uPx,16.));}`,
    `layout(location=0) in vec2 p;${WAVES}uniform vec4 uP0,uP1,uQ;uniform vec4 uA;uniform float uAmp,uDisp;uniform sampler2D m0,m1;out vec2 s;
    vec3 D(sampler2D m,vec4 P,vec2 y,float fl,float ext){if(P.z<=0.)return vec3(0);vec2 u=(y-P.xy)/vec2(P.z,P.z*.5)+.5;if(fl>.5)u.x=1.-u.x;
      vec2 e=smoothstep(vec2(.5+ext),vec2(.5+ext)-vec2(.17,.24),abs(u-.5));vec2 d=vec2(0);
      if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){d=texture(m,vec2(u.x,1.-u.y)).rg*vec2(P.z,-P.z);if(fl>.5)d.x=-d.x;}return vec3(d,e.x*e.y);}
    void main(){vec2 y=p*vec2(uAsp,1.);vec3 a=D(m0,uP0,y,uA.x,uA.z),b=D(m1,uP1,y,uA.y,uA.w);s=y-a.xy-b.xy;
      vec2 t=y+(uP0.w-1.)*a.xy+(uP1.w-1.)*b.xy;
      float calm=max(a.z*smoothstep(.75,.0,abs(uP0.w-1.)),b.z*smoothstep(.75,.0,abs(uP1.w-1.)));
      float quiet=max(smoothstep(1.,.45,length((s-uQ.xy)/uQ.zw))*.82,smoothstep(.86,.95,s.y)*.86);float net=5.6+1.6*sin(dot(s,vec2(1.7,2.3))+uT*.21);
      t+=swell(s)*uAmp*mix(net,.24,max(calm,quiet))+stir(s)*.46;
      t=s+(t-s)*(1.+uDisp);
      gl_Position=vec4(t/vec2(uAsp,1.)*2.-1.,0,1);}`)
  const sim = program(gl, `uniform sampler2D a;uniform vec2 e;uniform float shift,asp;uniform vec4 dr[3];out vec4 o;
    void main(){vec2 u=uv+vec2(0.,shift);vec2 c=texture(a,u).rg;float l=texture(a,u+vec2(e.x,0)).r+texture(a,u-vec2(e.x,0)).r+texture(a,u+vec2(0,e.y)).r+texture(a,u-vec2(0,e.y)).r;
    float h=(2.*c.r-c.g+.235*(l-4.*c.r))*.9885;for(int i=0;i<3;i++){vec2 d=(uv-dr[i].xy)*vec2(asp,1.);h+=dr[i].z*exp(-dot(d,d)/(dr[i].w*dr[i].w));}
    vec2 b=smoothstep(vec2(0.),vec2(.02),uv)*smoothstep(vec2(0.),vec2(.02),1.-uv);h*=mix(.9,1.,b.x*b.y);if(u.y<0.||u.y>1.)h=0.;o=vec4(h,c.r,0,1);}`)
  const floor = program(gl, `${WAVES}uniform sampler2D uC;uniform vec2 uRes;uniform float uDrop,uAmp;uniform vec4 uScrim;uniform vec2 uScrimK;out vec4 o;
    float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
    void main(){
      vec2 y=uv*vec2(uAsp,1.),n=swell(y)*uAmp+stir(y)*.42;
      float dp=smoothstep(uDrop+.10,uDrop-.62,y.y+n.y*1.5);           // 0 shallow, 1 past the drop-off
      vec2 q=y+n*mix(.85,1.5,dp);
      float T=.0335;vec2 g=vec2(q.x-uAsp*.5,q.y-uScroll)/T,id=floor(g),f=abs(fract(g)-.5);
      float aa=fwidth(g.x)*1.2+.03,gr=smoothstep(.5-.045-aa,.5-.02,max(f.x,f.y));
      float r=h2(id),r2=h2(id+71.);
      vec3 tile=mix(vec3(.80,.93,.90),vec3(.66,.88,.88),r);tile=mix(tile,vec3(.42,.76,.80),step(.93,r2));tile*=.94+.12*r2;
      float edge=uDrop-uScroll;float row=floor((edge)/T);if(id.y<=row&&id.y>row-3.)tile=mix(vec3(.05,.22,.40),vec3(.08,.30,.50),r);
      tile=mix(tile,vec3(.90,.97,.95),gr*.55*(1.-dp*.6));
      vec3 c=texture(uC,uv+n*.12).rgb;
      vec2 px=1.2/uRes;c=c*.5+.125*(texture(uC,uv+px).rgb+texture(uC,uv-px).rgb+texture(uC,uv+vec2(px.x,-px.y)).rgb+texture(uC,uv+vec2(-px.x,px.y)).rgb);
      c=mix(c,vec3(1.),.10+.12*dp);
      vec3 sunc=mix(vec3(1.,.985,.92),vec3(.80,.97,1.),dp);
      vec3 lit=tile*(mix(vec3(.012,.235,.315),vec3(.003,.050,.105),dp)+min(c*c,6.)*mix(vec3(.10,.225,.232),vec3(.040,.130,.170),dp)*sunc+min(max(c-1.15,0.),4.)*mix(vec3(1.02,.66,.55),vec3(.70,.70,.68),dp)*sunc);
      vec3 col=lit;
      col*=mix(1.,.80+.25*vn(vec2(q.x*2.2,(q.y-uScroll)*2.2)),.5);
      // Sky glancing off the surface
      vec2 k=n*150.;float sp=pow(max(0.,1.-length(k-vec2(.42,.78))*.9),14.);col+=sp*.20*mix(1.,.5,dp);
      col+=mix(vec3(.02,.05,.05),vec3(.0,.015,.03),dp)*(k.x+k.y)*.22;
      vec2 e=(uv-uScrim.xy)*uScrimK;float m=uScrim.w*smoothstep(uScrim.z,uScrim.z*.35,length(e));
      col=mix(col,mix(vec3(.30,.74,.78),vec3(.003,.058,.110),dp),m);
      col=pow(clamp(col/(1.+max(vec3(0.),col-.9)*.6),0.,1.),vec3(1./2.2));
      col+=(h2(gl_FragCoord.xy+fract(uT)*91.)-.5)/200.;
      o=vec4(col,1.);
    }`)

  const NX = small ? 220 : 440, NY = small ? 330 : 300, vao = gl.createVertexArray(); gl.bindVertexArray(vao)
  const vb = new Float32Array((NX + 1) * (NY + 1) * 2), ib = new Uint32Array(NX * NY * 6); let v = 0, q = 0
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { vb[v++] = i / NX * 1.12 - .06; vb[v++] = j / NY * 1.12 - .06 }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i; ib[q++] = a; ib[q++] = a + 1; ib[q++] = a + NX + 1; ib[q++] = a + 1; ib[q++] = a + NX + 2; ib[q++] = a + NX + 1 }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, vb, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ib, gl.STATIC_DRAW)
  const empty = gl.createVertexArray()

  let C, A, B, lastY = scrollY, acc = 0, nextDrop = 3.2, k = 0
  const drops = [], pics = [...document.querySelectorAll('.pic')], blocks = [...document.querySelectorAll('section>div:not(.pic)')], firstDeep = $('.deep')
  const poke = (x, y, a, r) => drops.push([x / innerWidth, 1 - y / innerHeight, a, r])
  let px = null
  addEventListener('pointermove', e => { if (px) { const d = Math.hypot(e.clientX - px[0], e.clientY - px[1]); if (d > 3) { poke(e.clientX, e.clientY, Math.min(.034, d * .0011), .026); px = [e.clientX, e.clientY] } } else px = [e.clientX, e.clientY] }, { passive: true })
  addEventListener('pointerdown', e => { px = [e.clientX, e.clientY]; if (!e.target.closest('a')) poke(e.clientX, e.clientY, -.16, .034) }, { passive: true })
  addEventListener('touchmove', e => { const t = e.touches[0]; if (t) poke(t.clientX, t.clientY, .014, .034) }, { passive: true })

  const stage = window.__stage = new Stage({
    canvas, stack: 820, maxDpr: 1.5, startScale: .95,
    resize(w, h) { C?.free(); C = target(gl, Math.round(w * .8), Math.round(h * .8)); const sw = small ? 128 : 224, sh = Math.max(64, Math.round(sw * h / w)); A?.free(); B?.free(); A = target(gl, sw, sh, { format: 'rgba16f' }); B = target(gl, sw, sh, { format: 'rgba16f' }) },
    render(st) {
      const asp = st.aspect, H = innerHeight, scroll = st.y / H, t = st.t
      // Ripples: fixed-step wave equation, carried along as the page scrolls.
      gl.bindVertexArray(empty); gl.disable(gl.BLEND)
      if (!st.still && !st.filming && t > nextDrop) { nextDrop = t + 6.5; const r = pics[0].getBoundingClientRect(); if (r.bottom > H * .3) poke(r.left + r.width * (.3 + .4 * ((k * .618) % 1)), r.top + r.height * (.35 + .3 * ((k * .377) % 1)), -.10, .03); k++ }
      acc = st.still ? 0 : Math.min(acc + st.dt * 60, 4); let sh = (scrollY - lastY) / H; lastY = scrollY
      const steps = st.filming ? Math.round(st.dt * 60) : Math.floor(acc); acc -= Math.floor(acc)
      for (let i = 0; i < Math.max(steps, sh ? 1 : 0); i++) {
        const d = drops.splice(0, 3).flat(); while (d.length < 12) d.push(0, 0, 0, 1)
        into(gl, B); use(gl, sim, { a: A, e: [1 / A.w, 1 / A.h], shift: i ? 0 : -sh, asp, dr: d }); tri(gl);[A, B] = [B, A]
      }
      // Pictures near the middle of the window are in focus; they arrive over-bent and leave slack.
      const P = pics.map(e => { const r = e.getBoundingClientRect(); return { e, r, cy: (r.top + r.bottom) / 2 / H } }).filter(o => o.r.bottom > -H * .4 && o.r.top < H * 1.4).sort((a, b) => Math.abs(a.cy - .5) - Math.abs(b.cy - .5)).slice(0, 2)
      const pack = o => {
        if (!o) return { v: [0, 0, 0, 1], m: maps[names[0]], f: 0, g: 0 }
        const { r, e, cy } = o, W = r.width / H, hh = r.height / H, name = e.dataset.fit === 'name', u = (cy - .5) * 2, hero = name ? 0 : .12
        const w = name ? Math.min(W * 1.02, hh * 2.05, 1.62) : Math.min(hh * 2.35, W * 2.1), f = 1 + 1.5 * smooth(.30 + hero, 1.15, u) - .92 * smooth(.34 + hero, 1.1, -u) + (st.still ? 0 : .035 * Math.sin(t * .7))
        return { v: [(r.left + r.right) / 2 / H, 1 - cy, w, f], m: maps[e.dataset.pic], f: e.dataset.flip ? 1 : 0, g: name ? .14 : -.01 }
      }
      let quiet = [0, -9, 1, 1]
      // Keep the water quiet behind the words.
      let sc = [.5, .5, .5, 0]
      const near = blocks.map(e => e.getBoundingClientRect()).filter(r => r.bottom > 0 && r.top < H).sort((x, y) => Math.abs((x.top + x.bottom) / 2 - H / 2) - Math.abs((y.top + y.bottom) / 2 - H / 2))[0]
      if (near) { const top = Math.max(0, near.top), bot = Math.min(H, near.bottom), hh = (bot - top) / H, ww = near.width / innerWidth; sc = [(near.left + near.right) / 2 / innerWidth, 1 - (top + bot) / 2 / H, .5, .46 * smooth(0, .35, hh)]; quiet = [sc[0] * asp, sc[1], near.width / H * .82 + .12, hh * .80 + .14]; st.kx = 1 / Math.max(.4, ww * 1.75); st.ky = 1 / Math.max(.34, hh * 1.75) }
      const a = pack(P[0]), b = pack(P[1]), amp = st.still ? .8 : 1
      const base = { uT: t, uAsp: asp, uScroll: scroll, uSim: A }
      gl.bindVertexArray(vao); into(gl, C); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
      use(gl, light, { ...base, uP0: a.v, uP1: b.v, uQ: quiet, uA: [a.f, b.f, a.g, b.g], m0: a.m, m1: b.m, uAmp: amp, uPx: asp / C.w / C.h, uDisp: 0 })
      const disp = light.u.uDisp.loc
      if (small) { gl.uniform1f(disp, 0); gl.drawElements(gl.TRIANGLES, ib.length, gl.UNSIGNED_INT, 0) }
      else for (let i = 0; i < 3; i++) { gl.colorMask(i === 0, i === 1, i === 2, true); gl.uniform1f(disp, (i - 1) * .045); gl.drawElements(gl.TRIANGLES, ib.length, gl.UNSIGNED_INT, 0) }
      gl.colorMask(true, true, true, true); gl.disable(gl.BLEND)

      const drop = 1 - (firstDeep.getBoundingClientRect().top - H * mix(.10, -.03, st.short)) / H
      gl.bindVertexArray(empty); into(gl, null, st.w, st.h)
      use(gl, floor, { ...base, uC: C, uRes: [C.w, C.h], uDrop: drop, uAmp: amp, uScrim: sc, uScrimK: [(st.kx || 1) * .5 * 2, (st.ky || 1) * .5 * 2] }); tri(gl)
      document.body.classList.toggle('away', st.s > .6); document.body.classList.toggle('sunk', drop > .9)
    },
  })
  stage.warm = n => { for (let i = 0; i < n; i++) stage.film(stage.t + 1 / 30, { dt: 1 / 30 }) }
  window.__poke = poke
  stage.start(); window.__ready = true
}
