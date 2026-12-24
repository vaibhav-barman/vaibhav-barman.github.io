// Above the weather: a volumetric cloud deck at sunrise, then the Earth from orbit.
import { NOISE } from './surface.js'

const STARS = `uniform float uStarK,uStars;
float star(vec3 v,float S,float t){vec3 i=floor(v*S),h=h33(i+S),p=normalize(i+.2+.6*h),e=v-p;float w=h31(i+.5),m=smoothstep(.55,1.,w);return m*m*m*exp(-dot(e,e)*uStarK)*(.8+.2*sin(t*(1.+w*3.)+w*300.));}
float stars(vec3 d,float t){return (star(d,26.,t)*2.6+star(d.zxy,52.,t)*.9+star(d.yzx,90.,t)*.34)*uStars;}
float sunDisc(vec3 d,vec3 s){float a=acos(clamp(dot(d,s),-1.,1.));return 120.*smoothstep(.0102,.0084,a)+1.5*exp(-a*24.)+.11*exp(-a*5.5);}`

const SKY = `uniform vec3 uSunD;uniform float uBand,uGlowS,uSunOn,uDip,uFill;
float glow(vec3 d){float e0=asin(clamp(d.y,-1.,1.))+uDip,e=max(e0,0.),k=dot(normalize(d.xz+1e-5),normalize(uSunD.xz))*.5+.5,z=k*k*k;return (exp(-e/uBand)*(.06+.62*z)+exp(-e/(uBand*.2))*(.10+1.9*z*z))*uGlowS*mix(.05,1.,smoothstep(-.05,.0,e0));}`

export const AIR = `uniform mat4 uIVP;uniform vec3 uCam;uniform float uT;out vec4 o;${NOISE}${STARS}${SKY}
void main(){vec4 a=uIVP*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);float l=glow(d)+uSunOn*sunDisc(d,uSunD)*smoothstep(-.012,.004,asin(clamp(d.y,-1.,1.))+uDip);l+=stars(d,uT)*smoothstep(.5,.0,glow(d)*3.)*step(-uDip,asin(clamp(d.y,-1.,1.)));o=OUT(l);}`

export const DECK = `uniform vec2 uDeck,uOff;uniform sampler3D uN3;
float dens(vec3 p,float fine){float h=(p.y-uDeck.x)/(uDeck.y-uDeck.x);if(h<0.||h>1.)return 0.;
  float c=texture(uN3,vec3(p.xz*.00062+uOff,.37)).r*.62+texture(uN3,vec3(p.zx*.0019+uOff.yx*2.,.71)).r*.38;c=smoothstep(.24,.60,c);
  float top=mix(.26,1.,c),s=smoothstep(top,top-.5,h)*smoothstep(0.,.10,h);vec2 n=texture(uN3,p*.0034+vec3(uOff.x*3.,0.,uOff.y*3.)).rg;float e=1.-(n.g*.70+n.r*.30),d=s*1.06-e*.80;
  if(fine>.5&&d>-.1)d-=(1.-texture(uN3,p*.0135).g)*.26;return clamp(d*3.4,0.,1.);}`

export const CLOUDS = `uniform mat4 uIVP;uniform vec3 uCam;uniform sampler2D uDepth;uniform float uFrame,uT;uniform vec4 uFl[2];out vec4 o;${NOISE}${SKY}${DECK}
float hg(float c,float g){float k=1.+g*g-2.*g*c;return (1.-g*g)/(k*sqrt(k));}
void main(){vec4 f=uIVP*vec4(uv*2.-1.,1.,1.);vec3 v=normalize(f.xyz/f.w-uCam);float z=texture(uDepth,uv).r;vec4 w=uIVP*vec4(uv*2.-1.,z*2.-1.,1.);float far=z>=1.?1e6:length(w.xyz/w.w-uCam);
  float a=(uDeck.x-uCam.y)/v.y,b=(uDeck.y-uCam.y)/v.y,t0=max(min(a,b),0.),t1=min(max(a,b),far);if(abs(v.y)<1e-4){t0=0.;t1=uCam.y>uDeck.x&&uCam.y<uDeck.y?far:0.;}
  t1=min(t1,t0+7000.);float L=0.,T=1.,D=0.,W=0.;
  float far0=smoothstep(4200.,8200.,t0)*step(v.y,0.)*step(uDeck.y,uCam.y)*step(t0,far);
  if(t1>t0&&t0<9000.){float j=fract(ign(gl_FragCoord.xy)+uFrame*.61803),c=dot(v,uSunD),P=mix(hg(c,.72),hg(c,-.18),.42)*.62+.34,h0=max(4.,t0*.022),t=t0+h0*j;
    for(int i=0;i<STEPS;i++){if(t>t1||T<.015)break;vec3 p=uCam+v*t;float d=dens(p,1.),h=max(4.,t*.022)*(d>0.?1.:1.6);
      if(d>.004){float q=0.,s=9.;vec3 r=p;for(int k=0;k<5;k++){r+=uSunD*s;q+=dens(r,k<2?1.:0.)*s;s*=1.75;}
        float y=clamp((p.y-uDeck.x)/(uDeck.y-uDeck.x),0.,1.),I=(exp(-q*.034)*.86+exp(-q*.0060)*.14)*P*1.35*uSunOn+(.016+.060*y)*uGlowS+uFill;
        for(int k=0;k<2;k++)if(uFl[k].w>0.){vec3 e=uFl[k].xyz-p;I+=uFl[k].w/(dot(e,e)+60.);}
        float k=exp(-d*h*.085);L+=T*(1.-k)*I*(1.-.35*exp(-d*4.));T*=k;D+=t*T;W+=T;}t+=h;}
    float m=W>0.?D/W:t0,fog=1.-exp(-max(m-500.,0.)*.00030);vec3 hv=normalize(vec3(v.x,.004,v.z));L=mix(L,glow(hv)*.8*(1.-T),fog);}
  if(far0>0.){vec3 hv=normalize(vec3(v.x,.004,v.z));float g=glow(hv);L=mix(L,mix(.16+.10*uSunOn,g*.9,1.-exp(-(t0-500.)*.00030)),far0);T*=1.-far0;}
  o=vec4(L,T,0,1);}`

// The same sky and a bright floor of cloud, for reflections.
export const AIRENV = `uniform mat3 uFace;out vec4 o;${NOISE}${SKY}
void main(){vec2 q=uv*2.-1.;vec3 d=normalize(uFace*vec3(q,1.));float l=glow(d);if(d.y<0.){float k=dot(normalize(d.xz+1e-5),normalize(uSunD.xz))*.5+.5;l=mix(.10+.55*k*k,l/max(uGlowS,1e-3),exp(d.y*9.))*uGlowS*1.3;}
  float a=atan(d.x,d.z);l+=(smoothstep(.34,.10,abs(a+1.42))*1.15+smoothstep(.15,.05,abs(a-1.35))*.45+smoothstep(.10,.03,abs(a+.25))*.10)*smoothstep(1.,.3,abs(d.y));o=vec4(l,0,0,1);}`

// ---- the Earth. The picture is an azimuthal map around India; see earth.webp.
export const EARTH_FN = `uniform vec3 uPl,uSunD;uniform float uPr;uniform mat3 uGeo;uniform sampler2D uEarth,uPud;uniform float uCity,uAir;
vec2 geo(vec3 n){vec3 g=vec3(dot(n,uGeo[0]),dot(n,uGeo[1]),dot(n,uGeo[2]));float c=acos(clamp(g.z,-1.,1.)),s=max(sin(c),1e-4);return g.xy/s*(c/.97738);}
float day(vec2 g,float b){vec2 u=clamp(g*.5+.5,.003,.997);return texture(uEarth,vec2(u.x,.4+u.y*.6),b).r;}
float city(vec2 g){vec2 u=clamp(g*.5+.5,.003,.997);return texture(uEarth,vec2(u.x*.66667,u.y*.4)).r;}
float sea(vec2 g){vec2 u=clamp(g*.5+.5,.01,.99);return texture(uEarth,vec2(.66667+u.x*.33333,.2+u.y*.2)).r;}
float earth(vec3 cam,vec3 v,out float hit){
  vec3 q=cam-uPl;float b=dot(q,v),c=dot(q,q)-uPr*uPr,D=b*b-c,H=uPr*.0105;hit=0.;
  float tg=-b-sqrt(max(D,0.));vec3 n=normalize(q+v*max(tg,0.));vec2 g=geo(n);
  if(D>0.&&b<0.){hit=1.;float nl=dot(n,uSunD),nv=clamp(-dot(n,v),0.,1.);
    // real clouds and land; fractal detail is grown on the cloud edges so they stay crisp from low orbit
    vec3 E=normalize(uGeo[0]-n*dot(uGeo[0],n)),N=cross(n,E);vec2 s=vec2(dot(uSunD,E),dot(uSunD,N));
    vec4 n1=texture(uPud,g*2.3),n2=texture(uPud,g*9.+n1.xy*.35),n3=texture(uPud,g*31.+n2.xy*.5),n4=texture(uPud,g*97.+n3.xy*.4);
    float f=(n1.r-.5)*.9+(n2.g-.5)*1.25+(n3.b-.5)*1.15+(n4.g-.5)*.8;vec2 gw=g+(n1.xy-.5)*.010+(n2.xy-.5)*.004;
    float A=day(gw,.35),B=day(gw+s*.011,.6),m=smoothstep(.09,.60,A),mb=smoothstep(.09,.60,B),k=.30+.85*m*(1.-m)*2.;float cl=smoothstep(.30,.92,m+f*k*smoothstep(.0,.16,m)),cb=smoothstep(.30,.92,mb+(f-(texture(uPud,g*31.+s*.06+n2.xy*.5).b-.5)*.9)*k*smoothstep(.0,.16,mb));
    float land=min(A,.22)*(.85+(n3.g-.5)*.9),T=mix(land,.10+.80*cl*(1.-.25*(1.-m)),cl);
    float sh=clamp(1.+(cl-cb)*1.5*smoothstep(1.,.05,nl),.16,1.9),lit=max(nl,0.)*sh+.035*smoothstep(-.12,.1,nl);float L=T*lit*1.55;
    float sm=sea(g)*(1.-cl);vec3 R=reflect(v,normalize(n+(n3.xyz-.5)*.06+(n4.xyz-.5)*.05));float z=max(dot(R,uSunD),0.);L+=sm*(pow(z,70.)*2.4+pow(z,12.)*.10)*smoothstep(-.05,.12,nl);
    float c0=city(g),sp=smoothstep(.42,.62,n4.r)*2.2+.25;L+=c0*c0*(1.6+1.4*c0)*sp*uCity*smoothstep(.04,-.12,nl)*(1.-cl*.8);
    float fr=pow(1.-nv,5.),air=smoothstep(-.16,.35,nl);return mix(L,.72*air,fr*.85*uAir)+.016*air*(1.-nv)*uAir;}
  float t=max(-b,0.);vec3 p=q+v*t;float h=length(p)-uPr;n=normalize(p);float nl=dot(n,uSunD),k=smoothstep(-.20,.22,nl),fw=pow(max(dot(v,uSunD),0.),8.);
  return b<0.?uAir*(exp(-max(h,0.)/(H*.62))*1.0+exp(-max(h,0.)/(H*2.4))*.075)*k*(.75+2.4*fw)+uAir*exp(-pow((h/H-6.3)/.7,2.))*.012:0.;}`

export const ORBIT = `uniform mat4 uIVP;uniform vec3 uCam;uniform float uT,uSunOn;out vec4 o;${NOISE}${STARS}${EARTH_FN}
void main(){vec4 a=uIVP*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);float hit,l=earth(uCam,d,hit);if(hit<.5)l+=stars(d,uT)*smoothstep(.12,.0,l)+uSunOn*sunDisc(d,uSunD);o=OUT(l);}`

// What the metal sees in orbit: the Earth, the dark, and a little light bounced off neighbours to give it shape.
export const ORBENV = `uniform mat3 uFace;uniform float uKick;out vec4 o;${NOISE}${EARTH_FN}
float strip(vec3 d,vec3 c,vec3 up,vec2 s){vec3 x=normalize(cross(up,c)),y=cross(c,x);float k=dot(d,c);if(k<=0.)return 0.;vec2 q=abs(vec2(dot(d,x),dot(d,y))/k)/s;return smoothstep(1.,.55,q.x)*smoothstep(1.,.7,q.y);}
void main(){vec2 q=uv*2.-1.;vec3 d=normalize(uFace*vec3(q,1.));float hit,l=min(earth(vec3(0),d,hit),6.);
  l+=uKick*(strip(d,normalize(vec3(-.9,.35,.5)),vec3(0,1,0),vec2(.18,1.1))*1.1+strip(d,normalize(vec3(.95,.2,.25)),vec3(0,1,0),vec2(.10,1.2))*.9+strip(d,normalize(vec3(.1,1.,.25)),vec3(0,0,1),vec2(.9,.22))*.7+.42*exp(-3.2*(1.-dot(d,normalize(vec3(-.75,.25,.6))))*2.)+.10*exp(-2.*(1.-dot(d,normalize(vec3(.5,.5,.8))))*2.));o=vec4(l,0,0,1);}`
