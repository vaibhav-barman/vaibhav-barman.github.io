// Shading for everything solid: one shader, one palette, detail layers painted on the GPU at start-up.
import { BENDFN } from './bend.js'

export const NOISE = `
#define PI 3.14159265
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec4 h42(vec2 p){vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float grid16(vec2 p){ivec2 q=ivec2(p)&3;int x=q.x^q.y;return (float(((x&1)<<3)|((q.y&1)<<2)|(x&2)|((q.y&2)>>1))+.5)/16.;} // sixteen even steps in every 4 x 4 block
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
// Light is stored as l / (1 + l) while edges are averaged, so one very bright sample can't make an edge jagged.
#define OUT(l) vec4((l)/(1.+(l)),1.,0.,1.)
`

// ---- detail layers, 512 x 512, tiling. rg = slope, b = grey (x2), a = roughness shift
export const DETAIL = `uniform int uLayer;out vec4 o;${NOISE}
vec2 W(vec2 i,float n){return mod(i,n);}
float vn(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(W(i,n)),h21(W(i+vec2(1,0),n)),f.x),mix(h21(W(i+vec2(0,1),n)),h21(W(i+vec2(1,1),n)),f.x),f.y);}
float fb(vec2 p,float n){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p*n,n);n*=2.;a*=.5;p+=.0;}return s;}
float line(float x,float w){return smoothstep(w,0.,abs(x));}
vec3 facet(vec2 p,float n){ // crumpled film: every cell a small plane with its own tilt
  vec2 i=floor(p*n),f=fract(p*n);float d=9.;vec2 id;vec2 off;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=W(i+g,n),r=g+h22(c+3.7)-f;float e=dot(r,r);if(e<d){d=e;id=c;off=r;}}
  vec2 t=h22(id+17.3)*2.-1.;return vec3(t,dot(off,t));}
float height(vec2 p){
  if(uLayer==1)return .5*fb(p,3.)+.5*vn(p*vec2(2.,5.),1.)*0.+line(fract(p.y*2.+.5)-.5,.012)*-.10+line(fract(p.x*2.+floor(p.y*2.)*.5+.5)-.5,.006)*-.06;
  if(uLayer==3){vec2 q=p*vec2(6.,6.9282*1.);q.y=p.y*8.;q.x=p.x*7.;vec2 r=vec2(1.,1.),a=mod(q,vec2(1.,2.)),b=mod(q+vec2(.5,1.),vec2(1.,2.));a-=vec2(.5,1.);b-=vec2(.5,1.);vec2 g=dot(a,a)<dot(b,b)?a:b;g=abs(g*vec2(1.,.8660254*1.));float e=max(g.x,dot(g,vec2(.5,.8660254)));return smoothstep(.5,.465,e);}
  if(uLayer==5){float x=fract(p.x*8.);return smoothstep(0.,.18,x)*smoothstep(.62,.44,x);}
  if(uLayer==6){float e=min(min(fract(p.x),1.-fract(p.x)),min(fract(p.y),1.-fract(p.y)));vec2 g=abs(p-.5);float s=line(e-.004,.006)*-.5;s+=line(p.y-.38,.004)*-.4*step(p.x,.62);s+=line(p.x-.62,.004)*-.4;
    vec2 rv=vec2(fract(p.x*18.)-.5,min(abs(p.y-.03),min(abs(p.y-.97),abs(p.y-.41)))*18.);s+=smoothstep(.17,.08,length(rv))*.35;return s;}
  if(uLayer==7){vec2 q=p*8.,f=fract(q);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y));return smoothstep(.0,.06,e);}
  return .5*fb(p,4.);}
void main(){
  vec2 p=uv,e=vec2(1./512.,0.);float h=height(p);vec2 s=vec2(height(fract(p+e.xy))-h,height(fract(p+e.yx))-h);
  float g=.5,r=.5;float n1=fb(p,4.),n2=fb(p+.37,8.);
  if(uLayer==0){s*=6.;g=.5+(n1-.5)*.16;r=.5+(n2-.5)*.35;float sc=smoothstep(.985,1.,vn(p*vec2(3.,200.),200.));r+=sc*.12;}
  if(uLayer==1){ // rolled steel: welds, faint waves, brushing across the plate
    vec2 pl=vec2(floor(p.x*2.+floor(p.y*2.)*.5),floor(p.y*2.));float t=h21(mod(pl,2.)+5.);
    s=s*5.+(vec2(vn(p*vec2(5.,4.),5.*1.)-.5,vn(p*vec2(4.,6.)+.5,12.)-.5))*.035;
    g=.5+(t-.5)*.09+(vn(p*vec2(2.,256.),256.)-.5)*.05-line(fract(p.y*2.+.5)-.5,.010)*.16;r=.5+(t-.5)*.16+(n2-.5)*.30+line(fract(p.y*2.+.5)-.5,.03)*.18;}
  if(uLayer==2){vec3 a=facet(p,5.),b=facet(p+.31,11.),c=facet(p+.73,23.);s=a.xy*.34+b.xy*.24+c.xy*.13+s*1.5;g=.5+(h21(a.xy)-.5)*.10;r=.5+(h21(b.xy)-.5)*.22;}
  if(uLayer==3){vec2 q=vec2(p.x*7.,p.y*8.);vec2 a=mod(q,vec2(1.,2.))-vec2(.5,1.),b=mod(q+vec2(.5,1.),vec2(1.,2.))-vec2(.5,1.);bool k=dot(a,a)<dot(b,b);vec2 id=k?floor(q/vec2(1.,2.))*vec2(1.,2.):floor((q+vec2(.5,1.))/vec2(1.,2.))*vec2(1.,2.)+.5;id=mod(id,vec2(7.,8.));
    vec4 t=h42(id+2.);s=s*2.2+(t.xy-.5)*.07;g=(.34+t.z*.34)*mix(.35,1.,h)+smoothstep(.62,.9,vn(p*vec2(20.,3.),20.))*.10*n1;r=.5+(t.w-.5)*.45+(1.-h)*.2;}
  if(uLayer==4){ // solar cells, 6 x 6 with rounded corners, fingers and two busbars
    vec2 q=p*6.,f=fract(q)-.5,id=floor(q);vec2 a=abs(f);float c=max(max(a.x,a.y)-.468,(a.x+a.y)-.84);float cell=smoothstep(.012,-.004,c);
    float bus=max(line(f.x-.17,.012),line(f.x+.17,.012)),fin=line(fract(f.y*22.)-.5,.12)*.16;s=vec2(0);g=mix(.46,.028+h21(id+9.)*.022,cell);g=max(g,cell*bus*.42);g+=cell*fin*.05;r=.5+(1.-cell)*.5-cell*.12;}
  if(uLayer==5){s*=1.6;g=.42+h*.16;}
  if(uLayer==6){s*=1.3;g=.5+(n1-.5)*.18-line(min(min(fract(p.x),1.-fract(p.x)),min(fract(p.y),1.-fract(p.y)))-.004,.008)*.28;float dirt=smoothstep(.45,.75,fb(p*vec2(1.,1.)+.2,6.));g-=dirt*.05;r=.5+(n2-.5)*.4;}
  if(uLayer==7){vec2 id=mod(floor(p*8.),8.);vec4 t=h42(id+4.);s=s*1.1+(t.xy-.5)*.085;g=mix(.12,.42+t.z*.16,h);r=.5+(t.w-.5)*.36;}
  o=vec4(clamp(s*.5+.5,0.,1.),clamp(g,0.,1.),clamp(r,0.,1.));}`

// ---- the surface shader
const VARY = 'vec3 vP,vN,vL;centroid IO vec2 vU;centroid IO float vA;flat IO vec4 vX,vY;flat IO int vM;'
export const SURF_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=2) in vec2 aU;layout(location=3) in uvec2 aM;
uniform mat4 uVP,uM;uniform vec4 uPal[44];centroid out ${VARY.replaceAll('IO', 'out')}
#ifdef BEND
uniform vec4 uBend,uBend2; // the ship as a ribbon along its fall, see hole.js
${BENDFN}
#endif
void main(){
  vec4 w=uM*vec4(aP,1.);vN=mat3(uM)*aN.xyz;vA=aN.w;vU=aU;vM=int(aM.x);vX=uPal[vM*2];vY=uPal[vM*2+1];vL=aP;
#ifdef BEND
  bend(w.xyz,vN);
#endif
  vP=w.xyz;gl_Position=uVP*w;
}`

export const ENV = `uniform samplerCube uEnvA,uEnvB;uniform float uEnvK;uniform vec2 uEnvG;
float env(vec3 d,float l){float a=textureLod(uEnvA,d,l).r*uEnvG.x;return uEnvK<.002?a:mix(a,textureLod(uEnvB,d,l).r*uEnvG.y,uEnvK);}`
export const SHADOW = `uniform sampler2DShadow uSh;uniform mat4 uShM;uniform float uShOn,uShT,uShN;
float shade(vec3 P,vec3 N,float j){if(uShOn<.5)return 1.;vec4 q=uShM*vec4(P+N*uShN,1.);vec3 c=q.xyz*.5+.5;if(any(lessThan(c,vec3(0)))||any(greaterThan(c,vec3(1))))return 1.;
  float s=0.,a=j*6.2831853;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));const vec2 K[8]=vec2[8](vec2(-.33,.94),vec2(-.94,-.35),vec2(.35,-.93),vec2(.92,.38),vec2(-.45,.26),vec2(.10,-.42),vec2(.48,.12),vec2(-.12,.05));
  for(int i=0;i<8;i++)s+=texture(uSh,vec3(c.xy+R*K[i]*uShT*SOFT,c.z-.0006));return s*.125;}`

export const SURF_FS = `centroid in ${VARY.replaceAll('IO', 'in')}
out vec4 o;uniform vec3 uCam,uSunD;uniform float uSun,uGlow,uHot,uAo,uT,uGain,uRaw,uFade;uniform vec4 uFl[2];uniform vec2 uHemi;uniform vec4 uRow;
uniform sampler2DArray uDet;uniform mat4 uToR;uniform vec4 uCyl[3];uniform float uCylOn;
#ifdef DECAL
uniform sampler2D uAtlas;uniform vec3 uInk;
#endif
${NOISE}${ENV}
#define SOFT 2.6
${SHADOW}
float ggx(float a,float nh){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
float vis(float a,float nl,float nv){float k=a*.5+.0001;return .25/((nl*(1.-k)+k)*(nv*(1.-k)+k));}
vec3 bump(vec3 N,vec3 P,vec2 u,vec2 s){vec3 a=dFdx(P),b=dFdy(P);vec2 c=dFdx(u),d=dFdy(u);vec3 p=cross(b,N),q=cross(N,a),T=p*c.x+q*d.x,B=p*c.y+q*d.y;float k=inversesqrt(max(dot(T,T),dot(B,B))+1e-24);return normalize(N-(T*s.x+B*s.y)*k);}
// Polished tubes see each other: one extra bounce between the core and the boosters.
float tubes(vec3 P,vec3 d,float r,float direct){
  if(uCylOn<.5)return direct;vec3 p=(uToR*vec4(P,1.)).xyz,q=mat3(uToR)*d;float best=1e9;vec3 n;
  for(int i=0;i<3;i++){vec4 C=uCyl[i];vec2 e=p.xz-C.xy;float c=dot(e,e)-C.z*C.z;if(c<.06)continue;float a=dot(q.xz,q.xz),b=dot(e,q.xz),D=b*b-a*c;if(D<0.||b>0.)continue;float t=(-b-sqrt(D))/a,y=p.y+q.y*t;if(t<best&&y>.8&&y<C.w){best=t;n=vec3((e.x+q.x*t)/C.z,0.,(e.y+q.z*t)/C.z);}}
  if(best>1e8)return direct;vec3 w=transpose(mat3(uToR))*reflect(q,n);float y=p.y+q.y*best;float dark=smoothstep(11.05,11.15,y)*.9;
  return env(w,r*6.+1.2)*.66*(1.-dark)*smoothstep(-.1,.9,best);}
void main(){
  vec4 X=vX,Y=vY;vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(uCam-vP);
  float j=ign(gl_FragCoord.xy);
  vec4 D=texture(uDet,vec3(vU*Y.y,X.w));vec3 G=N;if(Y.x>.001)N=bump(N,vP,vU,(D.rg*2.-1.)*Y.x*1.4);
  float nv=max(dot(N,V),.02);if(dot(N,V)<0.)N=normalize(N-V*dot(N,V)*1.02);
  float al=X.x*clamp(D.b*2.,0.,2.),me=X.z,ao=mix(1.,vA,uAo),r=clamp(X.y+(D.a-.5)*(.18+X.y*.7),.03,1.);
  // widen highlights where the normal changes faster than a pixel
  vec3 dn=fwidth(N);r=clamp(sqrt(r*r+min(dot(dn,dn)*.22,.16)),.03,1.);
  if(vM==9){me=D.b>.3?.6:.15;al=D.b;}
#ifdef DECAL
  float ink=texture(uAtlas,vU).r;if(ink<.004)discard;al=uInk.x;me=0.;r=.5;
#endif
  float a=r*r,F0=mix(.045,al,me),df=al*(1.-me);vec3 R=reflect(-V,N);
  vec2 K;{vec4 k=r*vec4(-1,-.0275,-.572,.022)+vec4(1,.0425,1.04,-.04);float q=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y;K=vec2(-1.04,1.04)*q+k.zw;}
  float so=clamp(pow(nv+ao,exp2(-12.*r-1.))-1.+ao,0.,1.);so*=mix(1.,smoothstep(-.35,.25,dot(R,G)),.8);
  float L=0.,lod=r*(1.7-.7*r)*6.5;
  float e=env(R,lod);e=tubes(vP,R,r,e);L+=e*(F0*K.x+K.y)*so;
  L+=df*ao*(env(N,6.)*.9+mix(uHemi.y,uHemi.x,N.y*.5+.5));
  // sun or key light
  float nl=dot(N,uSunD);if(uSun>0.&&nl>0.){float s=shade(vP,G,j)*smoothstep(-.02,.06,dot(G,uSunD));vec3 H=normalize(V+uSunD);float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.),F=F0+(1.-F0)*pow(1.-vh,5.);L+=uSun*nl*s*(df/PI+min(ggx(max(a,.012),nh),220.)*vis(a,nl,nv)*F);}
  // engine light
  for(int i=0;i<2;i++)if(uFl[i].w>0.){vec3 d=uFl[i].xyz-vP;float q=dot(d,d);vec3 l=d/sqrt(q);float n=max(dot(N,l),0.);if(n>0.){vec3 H=normalize(V+l);float w=max(a,.09);L+=uFl[i].w/(q+6.)*n*(df/PI+ggx(w,max(dot(N,H),0.))*vis(w,n,nv)*F0*.5)*mix(1.,ao,.6);}}
  // Uplights at the feet of the letters: each lamp throws its own fan of light up the steel. (lamp height, z, strength, word centre)
  if(uRow.z>0.){float bx=abs(vP.x)-uRow.w,x0=(floor(bx/2.55)+.5)*2.55*0.+round(bx/2.55)*2.55;for(int i=-1;i<2;i++){float lx=clamp(x0+float(i)*2.55,-10.2,10.2);if(i!=0&&abs(lx-x0)<.1)continue;vec3 d=vec3(lx-bx,uRow.x-vP.y,uRow.y+(uRow.w<1.&&vP.z>17.?17.06:0.)-vP.z);if(vP.x<0.)d.x=-d.x;float q=dot(d,d);vec3 l=d/sqrt(q);float n=max(dot(N,l),0.);if(n<=0.)continue;vec3 H=normalize(V+l);float cone=smoothstep(.12,.75,-l.y);L+=uRow.z*cone/(q+.35)*n*(df/PI+F0*.30+ggx(max(a,.12),max(dot(N,H),0.))*vis(max(a,.12),n,nv)*F0*.35)*mix(1.,ao,.7);}}
  // things that make their own light
  if(vM==11||vM==20)L+=Y.z*uGlow;
  if(vM==19){float g=.5+.5*sin(vU.x*21.+vL.y*9.);L+=Y.z*uGlow*(.55+.45*g);}
  if(vM==12)L+=uHot*(1.2+smoothstep(-1.,0.,vL.y));
#ifdef DECAL
  L=min(L*uGain+uInk.y,60.);o=vec4(L/(1.+L),1.,0.,ink*uInk.z);
#else
  L=min(L*uGain,60.);if(uRaw>.5)o=vec4(L*uFade,uFade,0.,1.);else o=OUT(L);
#endif
}`

export const DEPTH_VS = 'layout(location=0) in vec3 aP;uniform mat4 uVP,uM;void main(){gl_Position=uVP*uM*vec4(aP,1.);}'
export const DEPTH_FS = 'void main(){}'
