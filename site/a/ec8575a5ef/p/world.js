// Sky, ground, cloud deck and Earth in one background shader: from the pad to orbit.
import * as T from '../shared/three.module.min.js'
const C = h => new T.Color(h)

export const NOISE = `
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.5+vn(p*2.03+7.)*.25+vn(p*4.1+3.)*.125+vn(p*8.3+11.)*.0625+vn(p*16.7+5.)*.031;}`

export function makeBackground(day, night) {
  const u = {
    t: { value: 0 }, orbit: { value: 0 }, dip: { value: 0 }, band: { value: 1 }, dim: { value: 1 }, sun: { value: new T.Vector3(-1, -.05, -.6).normalize() },
    ground: { value: 1 }, camH: { value: 4 }, deck: { value: 0 }, deckH: { value: 30 }, starsOn: { value: 0 }, sunOn: { value: 0 }, rot: { value: new T.Matrix3() }, H: { value: .01 },
    day: { value: day }, night: { value: night }, flame: { value: 0 }, drift: { value: 0 },
    c: { value: ['#ffb48c', '#dc7a7c', '#60508f', '#1e2c69', '#060a22', '#8b7ba3', '#66609c', '#36417f'].map(C) },
  }
  const m = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: false, uniforms: u,
    vertexShader: 'varying vec3 d;void main(){d=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);d=position;}',
    fragmentShader: `varying vec3 d;uniform float t,orbit,dip,band,dim,ground,camH,deck,deckH,starsOn,sunOn,H,flame,drift;uniform vec3 sun,c[8];uniform mat3 rot;uniform sampler2D day,night;
    ${NOISE}
    vec4 h42(vec2 p){vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
    float st(vec3 v,float S){vec3 a=abs(v);vec2 q=v.xz/(a.x+a.y+a.z);if(v.y<0.)q=(1.-abs(q.yx))*vec2(q.x<0.?-1.:1.,q.y<0.?-1.:1.);q=(q*.5+.5)*S;vec2 i=floor(q),f=fract(q)-.5;vec4 h=h42(i+S);f-=(h.xy-.5)*.7;float r=.055;return smoothstep(.86,1.,h.z)*exp(-dot(f,f)/(r*r))*(.7+.3*sin(t*(1.+h.w*3.)+h.w*30.));}
    vec3 ramp(float x,float m){vec3 k=mix(c[5],c[0],m);k=mix(k,mix(c[6],c[1],m),smoothstep(0.,.13,x));k=mix(k,mix(c[7],c[2],m),smoothstep(.07,.36,x));k=mix(k,c[3],smoothstep(.24,.8,x));return mix(k,c[4],smoothstep(.6,1.5,x));}
    vec3 limb(float x){vec3 k=mix(vec3(1.,.22,.05),vec3(1.,.56,.2),smoothstep(0.,.16,x));k=mix(k,vec3(.95,.9,.85),smoothstep(.12,.3,x));k=mix(k,vec3(.22,.5,1.),smoothstep(.26,.52,x));k=mix(k,vec3(.03,.10,.42),smoothstep(.5,.95,x));return k*exp(-max(0.,x-.25)*2.1);}
    vec2 ll(vec3 p){return vec2(atan(-p.z,p.x)/6.2831853+.5,asin(clamp(p.y,-1.,1.))/3.14159265+.5);}
    void main(){
      vec3 v=normalize(d);float e=asin(clamp(v.y,-1.,1.))+dip;
      float m=dot(normalize(v.xz+1e-5),normalize(sun.xz))*.5+.5;m=pow(m,1.7);
      vec3 col=vec3(0);
      vec3 S=vec3(.85,.92,1.)*(st(v,170.)*2.4+st(v+.13,330.)*1.2)*starsOn*step(0.,e);
      float mu=dot(v,sun);
      if(orbit<1.){
        // Low sky: dusk colours spread over the whole dome.
        vec3 lo=ramp(max(0.,e)/band,m)*dim;
        lo+=c[0]*pow(max(0.,mu),30.)*.55*dim*smoothstep(-.02,.05,e);
        if(e<0.&&ground>.001){
          float q=max(-v.y,1e-3),dist=camH/q;vec2 p=v.xz*dist;
          float land=fbm(vec3(p*.012,1.)),wet=smoothstep(.46,.5,land+.10*sin(p.x*.01));
          vec3 g=mix(vec3(.010,.010,.022),ramp(.02+q*1.2,m)*.5,wet*(1.-smoothstep(0.,.4,q)));
          g+=vec3(1.,.55,.25)*flame*.5*exp(-dot(p,p)*.0012);
          vec2 cell=floor(p*.05);float hh=h3(vec3(cell,4.));vec2 f=fract(p*.05)-.5;
          g+=vec3(1.,.72,.42)*step(.975,hh)*exp(-dot(f,f)*260.)*(1.-wet)*2.*smoothstep(60.,160.,dist);
          lo=mix(lo,mix(g,lo,1.-exp(-dist*.0016)),ground);
        }
        if(deck>.001&&v.y<-.004){
          float dist=deckH/-v.y;vec2 p=v.xz*dist+vec2(drift*3.,drift);
          vec3 q=vec3(p*.018,.3);float a=fbm(q),b=fbm(q+vec3(normalize(sun.xz)*.16,0.)),h=fbm(q*3.1);
          float cov=smoothstep(.36,.62,a+h*.12);
          vec3 cl=mix(vec3(.10,.085,.24),mix(vec3(.62,.34,.46),vec3(1.,.60,.42),m),clamp(.45+(a-b)*4.2+(h-.45)*.7,0.,1.));
          vec3 gap=vec3(.022,.024,.075);
          vec3 k=mix(gap,cl,cov);k=mix(k,ramp(0.,m)*dim,1.-exp(-dist*.0021));
          lo=mix(lo,k,deck);
        }
        col=lo+S*(1.-smoothstep(.0,.35,lo.b*2.));
      }
      if(orbit>0.){
        vec3 hi=S;float D=1.+H,b=-dot(v,vec3(0,1,0))*D,disc=1.-(D*D-b*b);
        float sw=pow(clamp(dot(normalize(v.xz+1e-5),normalize(sun.xz))*.5+.5,0.,1.),5.);
        if(disc>0.&&b>0.){
          float s=b-sqrt(disc);vec3 n=normalize(vec3(0,D,0)+v*s),p=rot*n;
          float nl=dot(n,sun),dy=smoothstep(-.10,.22,nl),fr=1.-max(0.,dot(n,-v));
          vec2 w=ll(p);vec3 A=textureLod(day,w,0.).rgb;A*=A;vec3 N=textureLod(night,w,0.).rgb;
          float L=max(0.,dot(N,vec3(.5,.35,.15))-.055);L=L*L*7.+L*.55;
          float sp=vn(p*900.)*vn(p*2300.);L*=.35+3.2*sp;
          float cf=fbm(p*7.+vec3(0.,t*.002,0.))+.35*fbm(p*31.),cl=smoothstep(.60,.86,cf);
          vec3 lit=mix(A*1.25,vec3(.82),cl)*max(0.,nl+.06)*2.2*mix(vec3(1.,.45,.22),vec3(1.),smoothstep(.0,.3,nl));
          vec3 ni=vec3(1.,.63,.30)*L*2.7*(1.-cl*.72)+A*vec3(.016,.026,.06)+vec3(.010,.016,.034)*cl;
          vec3 g=mix(ni,lit,dy);
          g+=mix(vec3(.02,.05,.13),vec3(.25,.48,1.),dy)*pow(fr,3.2)*(.35+dy);
          g=mix(g,mix(limb(.05),limb(.22),.45)*sw*.9+vec3(.010,.02,.05),pow(fr,16.)*.85);
          hi=g;
        }else{
          float x=max(0.,e)/band;
          hi+=limb(x)*sw*1.7*exp(-x*.35);
          hi+=vec3(.14,.34,.24)*.11*exp(-pow((x-.92)/.045,2.))+vec3(.03,.06,.16)*exp(-x*1.7);
        }
        col=mix(col,hi,orbit);
      }
      float a=acos(clamp(mu,-1.,1.));
      float vis=smoothstep(-.012,.010,asin(clamp(v.y,-1.,1.))+dip);
      col+=sunOn*vis*(vec3(1.,.86,.66)*(60.*smoothstep(.0125,.0095,a)+.8*exp(-a*19.)+.05*exp(-a*5.))+vec3(1.,.55,.25)*.018*exp(-a*2.));
      gl_FragColor=vec4(max(col,0.),1.);
    }`,
  })
  const mesh = new T.Mesh(new T.SphereGeometry(50, 48, 32), m)
  mesh.frustumCulled = false; mesh.renderOrder = -100
  return { mesh, u }
}

// Six-way lit smoke: every sprite was baked with light from five directions.
export function makeSmoke(tex, n) {
  const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1)
  g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv)
  const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = (Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1 * .5 + .5
  g.setAttribute('seed', new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n
  const u = { map: { value: tex }, t: { value: 0 }, mode: { value: 0 }, on: { value: 0 }, h: { value: 0 }, len: { value: 40 }, key: { value: C('#ffa06a') }, top: { value: C('#5a5fae') }, fill: { value: C('#3a2f5e') }, fire: { value: C('#ff8a35') }, fireK: { value: 1 }, keyDir: { value: -1 }, near: { value: 1 } }
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 seed;uniform float t,mode,on,h,len;varying vec2 w;varying vec3 k;varying float al,fk,rot,gy;
    void main(){
      vec3 p;float s,age;
      if(mode<.5){ // jets along the flame trench, then billowing up
        age=fract(seed.x+t*(.075+.05*seed.w));float side=seed.y<.5?-1.:1.,o=pow(age,.62);
        p=vec3(side*(2.+30.*o*(.55+.45*seed.z)),0.,(seed.w-.5)*(5.+26.*o)-3.);
        p.y=-h-2.6+(1.4+8.*pow(age,1.4))*(.35+seed.z)+sin(seed.w*20.+age*5.)*.6;
        s=3.2+13.*o*(.6+.5*seed.w);al=smoothstep(0.,.05,age)*(1.-smoothstep(.45,1.,age))*on;fk=exp(-length(p-vec3(0.,-h-1.,0.))*.10);
      }else if(mode<1.5){ // column behind the climbing vehicle
        age=fract(seed.x+t*.16);float L=min(h+1.,len);p=vec3((seed.y-.5),0.,(seed.z-.5))*(1.1+age*L*.13);p.y=-1.5-age*L;
        s=2.1+age*L*.24;al=smoothstep(.0,.05,age)*(1.-smoothstep(.62,1.,age))*on*.9;fk=exp(-age*L*.085)*1.2;
      }else{ // cloud bank drifting past
        age=fract(seed.x-t*.012);float an=seed.y*6.2831853,R=14.+120.*seed.z;p=vec3(cos(an)*R,-24.+seed.w*15.-age*7.,sin(an)*R);
        s=22.+22.*seed.w;al=on*smoothstep(0.,.12,age)*(1.-smoothstep(.85,1.,age))*.92;fk=0.;
      }
      rot=seed.z*6.28+(mode<1.5?age*(seed.y-.5)*2.:0.);if(mode>1.5)rot=(seed.z-.5)*.6;
      vec4 mv=modelViewMatrix*vec4(p,1.);float c=cos(rot),z=sin(rot);
      vec2 q=position.xy*s;if(mode>1.5)q.x*=1.5;vec2 bb=vec2(c*q.x-z*q.y,z*q.x+c*q.y);mv.xy+=bb;gy=mode<.5?p.y+bb.y+h+3.4:9.;
      al*=mode>1.5?smoothstep(46.,74.,-mv.z):smoothstep(1.,9.,-mv.z);gl_Position=projectionMatrix*mv;
      float f=floor(seed.w*3.999);w=uv*.5+vec2(mod(f,2.)*.5,floor(f*.5)*.5);k=p;
    }`,
    fragmentShader: `uniform sampler2D map;uniform vec3 key,top,fill,fire;uniform float fireK,keyDir,mode;varying vec2 w;varying vec3 k;varying float al,fk,rot,gy;
    void main(){
      vec3 A=texture2D(map,vec2(w.x*.5,w.y)).rgb,B=texture2D(map,vec2(w.x*.5+.5,w.y)).rgb;
      float a=smoothstep(.02,.75,B.b)*al*smoothstep(-.6,1.6,gy);if(a<.004)discard;
      float c=cos(rot),s=sin(rot); // turn the baked light with the sprite
      float r=mix(A.r,A.g,abs(s)*.5),l=mix(A.b,A.g,abs(s)*.5),up=mix(A.g,A.r,abs(s)*.4);
      vec3 col=key*(keyDir<0.?l:r)*1.15+top*up*.75+fill*B.g*.5+fire*fireK*fk*(B.r*1.6+B.g*.5);
      gl_FragColor=vec4(col*a,a);
    }`,
  })
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false
  return { mesh, u }
}

export function makePlume({ r0 = .5, r1 = 1.4, len = 14, a = '#ffd08a', b = '#ff7a2a', core = '#fff6e0', flow = 9, gain = 3, power = 1.6, diamonds = 0, spread = .7 }) {
  const u = { t: { value: 0 }, floorY: { value: -1e4 }, on: { value: 0 }, k: { value: 1 }, len: { value: len }, r0: { value: r0 }, r1: { value: r1 }, ca: { value: C(a) }, cb: { value: C(b) }, cc: { value: C(core) }, gain: { value: gain } }
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: `uniform float len,r0,r1,t,k;varying vec3 n,vv;varying vec2 q;varying float wy;void main(){float y=clamp(1.-uv.y,0.,1.);float r=mix(r0,r1,pow(y,${spread.toFixed(2)}));r*=1.+.05*sin(y*22.-t*24.)*y;
      vec3 p=vec3(position.x*r,-y*len*k,position.z*r);wy=(modelMatrix*vec4(p,1.)).y;vec4 mv=modelViewMatrix*vec4(p,1.);n=normalMatrix*normalize(vec3(position.x,0.,position.z));vv=-mv.xyz;q=vec2(uv.x,y);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform float t,on,gain,floorY;uniform vec3 ca,cb,cc;varying vec3 n,vv;varying vec2 q;varying float wy;${NOISE}
      void main(){if(wy<floorY||on<.002)discard;float f=abs(dot(normalize(n),normalize(vv)));float e=pow(f,${power.toFixed(2)});
      vec3 p=vec3(cos(q.x*6.2831853)*1.4,sin(q.x*6.2831853)*1.4,q.y*5.-t*${flow.toFixed(1)});
      float z=vn(p)*.6+vn(p*2.7)*.4,ax=pow(clamp(1.-q.y,0.,1.),1.35)*smoothstep(0.,.015,q.y);
      float dia=1.+${diamonds.toFixed(2)}*(cos(q.y*70.)*.5+.5)*exp(-q.y*7.);
      float I=e*ax*(.45+1.1*z)*dia;vec3 c=mix(cb,ca,smoothstep(.12,.55,I));c=mix(c,cc,smoothstep(.45,.95,I*(1.3-q.y)));
      gl_FragColor=vec4(c*I*gain*on,1.);}`,
  })
  const mesh = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 40, 36, true), m); mesh.frustumCulled = false; mesh.renderOrder = 5
  return { mesh, u }
}
