// The launch site at night: sky and lamps (also what the chrome reflects), wet concrete, engine plumes.
import { NOISE, SHADOW } from './surface.js'

// Lamp banks on four masts; positions are shared with the light beams and the glare.
export const BANKS = [[-29, 20.3, -21], [29, 20.3, -21], [-36, 20.3, 34], [36, 20.3, 34]]

export const PADSKY = `
uniform vec4 uBank[4];uniform float uLamps,uStarK;
float star(vec3 v,float S,float t){vec3 i=floor(v*S),h=h33(i+S),p=normalize(i+.2+.6*h),e=v-p;float w=h31(i+.5),m=smoothstep(.55,1.,w);return m*m*m*exp(-dot(e,e)*uStarK)*(.8+.2*sin(t*(1.+w*3.)+w*300.));}
float haze(vec3 d){float h=max(d.y,0.);return (.0018+.021*exp(-h*4.6)+.050*exp(-h*17.))*(.55-.45*d.z)*uLamps;}
float bank(vec3 d,vec3 c){vec3 n=normalize(-c*vec3(1,.35,1));float k=dot(d,n);if(k>-1e-3)return 0.;vec3 p=d*dot(c,n)/k-c,x=normalize(cross(vec3(0,1,0),n)),y=cross(n,x);vec2 q=vec2(dot(p,x),dot(p,y)),g=vec2(q.x+1.76,q.y+1.29)/.88;if(g.x<0.||g.y<0.||g.x>4.||g.y>3.)return 0.;return smoothstep(.40,.30,length(fract(g)-.5));}`

// What polished metal sees from the middle of the rocket.
export const PADENV = `uniform mat3 uFace;uniform vec3 uFrom;uniform float uFire;out vec4 o;${NOISE}${PADSKY}
float strip(vec3 d,float az,float w,float lo,float hi){float a=atan(d.x,d.z),e=asin(clamp(d.y,-1.,1.)),x=abs(mod(a-az+PI,2.*PI)-PI);return smoothstep(w,w*.35,x)*smoothstep(lo-.08,lo+.08,e)*smoothstep(hi+.25,hi-.15,e);}
float up(vec3 d){float l=haze(d)*1.6;for(int i=0;i<4;i++)l+=bank(d,uBank[i].xyz-uFrom)*uBank[i].w*22.;
  // tall lit walls of the service buildings left and right of the camera
  l+=(strip(d,.86,.20,-.30,1.15)*1.5+strip(d,-.92,.13,-.30,1.1)*1.9)*uLamps+strip(d,2.45,.16,-.25,.7)*2.6*uLamps+strip(d,-2.5,.18,-.25,.7)*2.3*uLamps+strip(d,.0,.55,-.12,.34)*.12*uLamps;
  l+=.05*smoothstep(.50,.98,d.y)*uLamps; // lit haze overhead, so the nose cone has something to reflect
  l+=(strip(d,1.56,.42,-.62,-.40)+strip(d,-1.56,.42,-.62,-.40))*.5*uLamps;return l;}
void main(){vec2 q=uv*2.-1.;vec3 d=normalize(uFace*vec3(q,1.));float l;
  if(d.y>=0.)l=up(d);else{float t=uFrom.y/-d.y;vec2 p=uFrom.xz+d.xz*t;float r=length(p);float pool=.20*exp(-r*r*.0011)+.05*exp(-r*r*.00012);vec3 m=reflect(d,vec3(0,1,0));l=pool*uLamps*(.8+.4*h21(floor(p*.5)))+up(m)*(.10+.5*pow(1.-m.y,4.));l=mix(l,haze(vec3(d.x,0.,d.z)),1.-exp(-t*.006));l+=uFire*9.*exp(-r*r*.02);}
  l+=uFire*(1.6*exp(-max(0.,d.y+.25)*3.5)+5.*smoothstep(-.55,-.98,d.y));o=vec4(l,0,0,1);}`

export const PADBACK = `uniform mat4 uIVP;uniform vec3 uCam;uniform float uT,uFire,uStars,uGain;out vec4 o;${NOISE}${PADSKY}
void main(){vec4 a=uIVP*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);float l=haze(d)+(star(d,26.,uT)*1.9+star(d.zxy,52.,uT)*.6+star(d.yzx,90.,uT)*.22)*uStars*smoothstep(.02,.45,d.y);
  l+=uFire*(.022*exp(-max(d.y,0.)*3.));
  float g=0.;if(abs(d.y)<.05){float az=atan(d.x,-d.z)*90.;vec2 i=vec2(floor(az),3.);vec4 h=h42(i);vec2 f=vec2(fract(az)-.5+(h.x-.5)*.6,(d.y-.004-h.y*.010)*90.);g=step(.62,h.z)*exp(-dot(f,f)*60.)*(.5+h.w*2.2);}l+=g*uLamps;l*=uGain;o=OUT(l);}`

// ---- wet concrete. The mirrored scene is blurred by how dry the ground is.
export const GROUND_VS = 'uniform mat4 uVP;uniform float uY;out vec3 vP;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vP=vec3(q.x*3200.,uY,q.y*3200.);gl_Position=uVP*vec4(vP,1.);}'
export const GROUND = `in vec3 vP;out vec4 o;uniform vec3 uCam,uSunD;uniform float uSun,uT,uLamps,uGain,uRefOn,uFire;uniform vec4 uFl[2];uniform sampler2D uRef,uPud;uniform sampler2DArray uDet;uniform vec2 uRes;uniform vec4 uRow;uniform vec4 uBank[4];
${NOISE}
#define SOFT 3.4
${SHADOW}
float hz(vec3 d){return .0728*(.55-.45*d.z)*uLamps+.022*uFire;}
// Lamps of the launch complex, seen once the camera is high: a road, a perimeter ring, and scattered buildings.
float lampsFrom(vec2 p,float pw){vec2 a=dFdx(p),b=dFdy(p);float dt=a.x*b.y-a.y*b.x;if(abs(dt)<1e-9)return 0.;mat2 J=mat2(b.y,-a.y,-b.x,a.x)/dt;float R=max(1.05,.42/pw),k=min(1.,.42/pw);k*=k;float l=0.,r=length(p);vec2 q;
  q=J*vec2(abs(p.x)-6.,mod(p.y+8.,16.)-8.);l+=step(34.,abs(p.y))*step(r,900.)*exp(-dot(q,q)/(R*R))*5.;
  float n=54.,t=atan(p.y,p.x)*n/(2.*PI),c=(floor(t)+.5)*2.*PI/n;q=J*(p-74.*vec2(cos(c),sin(c)));l+=exp(-dot(q,q)/(R*R))*4.;
  for(int i=0;i<2;i++){float z=i==0?23.:57.;vec2 g=p/z+float(i)*.37,id=floor(g);vec4 h=h42(id+7.);q=J*((fract(g)-.5-(h.xy-.5)*.8)*z);l+=step(i==0?.80:.55,h.z)*smoothstep(84.,130.,r)*exp(-dot(q,q)/(R*R))*(1.+h.w*h.w*14.);}
  return l*k;}
void main(){
  vec3 V=uCam-vP;float dist=length(V);V/=dist;float pw=dist*length(dFdx(V));vec2 p=vP.xz;float r2=dot(p,p),near=exp(-dist*.012);
  vec4 A=texture(uPud,p*.013),B=texture(uPud,p*.061+.3),C=texture(uDet,vec3(p*.32,0.)),E=texture(uPud,p*.31);
  float wet=smoothstep(.44,.60,A.r*.72+B.r*.28+.05*exp(-r2*.002)),damp=smoothstep(.25,.6,A.r*.6+B.g*.4);
  vec2 j=abs(fract(p/7.+.5)-.5)*7.;float joint=smoothstep(.055,.02,min(j.x,j.y));joint*=near;wet=max(wet*(1.-joint*.4),joint*.55);
  vec2 rip=(E.rg-.5)*.05*(1.-wet)+(texture(uPud,p*.45+vec2(uT*.010,-uT*.007)).rg-.5)*.010*wet+(C.rg-.5)*.10*(1.-wet);
  vec3 N=normalize(vec3(rip.x,1.,rip.y));float nv=max(V.y,.004),F=.03+.97*pow(1.-nv,5.);F*=mix(.42,.95,wet);
  float al=mix(.13,.050,damp)*(C.b*1.6)*(1.-joint*.5)*(.8+.5*B.g);
  float E0=0.;for(int i=0;i<4;i++){vec3 d=uBank[i].xyz-vP;float q=dot(d,d);E0+=uBank[i].w*d.y/sqrt(q)/q*190.*exp(-r2*.0009);}
  float s=shade(vP,vec3(0,1,0),ign(gl_FragCoord.xy));float L=al*(E0*uLamps*mix(.35,1.,s)+uSun*uSunD.y*s*.3);
  if(uRow.z>0.){float dx=max(0.,abs(abs(p.x)-uRow.w)-10.4),dz=p.y-uRow.y-(uRow.w<1.&&p.y>19.?17.06:0.),m=mod(abs(p.x)-uRow.w+1.275,2.55)-1.275;L+=al*uRow.z*.10*(.6+.8*exp(-m*m*1.6))/(1.+dx*dx*.9+dz*dz*.5);}
  for(int i=0;i<2;i++)if(uFl[i].w>0.){vec3 d=uFl[i].xyz-vP;float q=dot(d,d);L+=uFl[i].w/(q+5.)*max(d.y,0.6)/sqrt(q)*al*.5;}
  if(uRefOn>.01){vec2 u=gl_FragCoord.xy/uRes;u.x+=rip.x*.9/(1.+dist*.02);u.y+=rip.y*1.6/(1.+dist*.02);float lod=max(mix(4.4,.35,wet)+(1.-wet)*A.g-.47,0.);float m=textureLod(uRef,u,lod).r;if(wet<.98){m=m*.4+.3*textureLod(uRef,u+vec2(0.,.018)*(1.-wet),lod).r+.3*textureLod(uRef,u-vec2(0.,.022)*(1.-wet),lod).r;}L+=min(m,14.)*F*uRefOn/uGain;}
  L+=lampsFrom(p,max(pw,1e-4))*uLamps*smoothstep(14.,46.,uCam.y);float H=uCam.y/24.;L=mix(hz(-V),L,exp(-max(0.,dist*(1.-exp(-H))/H-40.)*.010))*uGain;o=OUT(L);}`

// ---- engine plumes: closest approach between the view ray and each plume's axis, so the glow is soft from any side
export const PLUME = `uniform mat4 uIVP;uniform vec3 uCam;uniform float uT,uNoFloor,uFloor;uniform sampler2D uDepth;uniform vec4 uA[8],uB[8],uC[8];uniform int uN;out vec4 o;${NOISE}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){vec4 n=uIVP*vec4(uv*2.-1.,-1.,1.),f=uIVP*vec4(uv*2.-1.,1.,1.);vec3 v=normalize(f.xyz/f.w-uCam);float z=texture(uDepth,uv).r;vec4 w=uIVP*vec4(uv*2.-1.,z*2.-1.,1.);float far=z>=1.?1e9:length(w.xyz/w.w-uCam),L=0.;
  for(int i=0;i<uN;i++){ // A: origin, length  B: direction, gain  C: radius at exit, radius at end, shock spacing, core
    vec3 q=uCam-uA[i].xyz,D=uB[i].xyz;float b=dot(v,D),d=dot(v,q),e=dot(D,q),k=max(1.-b*b,.02),s=(e-b*d)/k,t=(b*e-d)/k,len=uA[i].w;if(t<0.)continue;
    if(uNoFloor<.5&&D.y<-.5)len=min(len,max(.2,(uA[i].y-uFloor)*1.02));
    s=clamp(s,0.,len);t=max(0.,dot(v,uA[i].xyz+D*s-uCam));vec3 c=uCam+v*t-uA[i].xyz-D*s;float r=length(c),x=s/uA[i].w,side=sign(dot(c,cross(v,D)))*r;if(t>far+.4)continue;
    float R=mix(uC[i].x,uC[i].y,pow(x,.72)),u=side/R;float n1=vn(vec2(u*2.6+float(i)*7.,s*.9-uT*19.)),n2=vn(vec2(u*6.+float(i)*3.,s*2.6-uT*34.)),tb=mix(1.,.45+n1*.75+n2*.35,smoothstep(.02,.4,x));
    float g=exp(-u*u*2.6*(1.+n2*.5*smoothstep(.1,.6,x)))*tb,core=exp(-pow(side/(uC[i].x*mix(1.,.35,smoothstep(0.,.5,x))),2.)*2.2)*exp(-x*uC[i].w),dia=0.;
    if(uC[i].z>0.){float m=s/uC[i].z,ph=fract(m)-.5;dia=exp(-ph*ph*42.)*exp(-m*.42)*exp(-pow(side/uC[i].x,2.)*7.)*step(.4,m)*3.2;}
    float fall=pow(1.-x,1.35)*smoothstep(-.02,.012,x);L+=uB[i].w*(g*fall*1.15+core*3.6*fall+dia)/sqrt(k)*smoothstep(0.,1.2,far-t+.6);}
  o=vec4(L,0,0,1);}`
