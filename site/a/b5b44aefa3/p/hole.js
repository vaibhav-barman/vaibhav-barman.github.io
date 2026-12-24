// The black hole. Each view ray is followed backwards through Schwarzschild spacetime with the orbit equation
// u'' = 3/2 u^2 - u (u = 1/r, lengths in Schwarzschild radii). It may cross the disc several times, pass the ship, or never come back.
import { NOISE } from './surface.js'

// Polar map of the disc: angle across, radius up. Streaks are long because the gas shears as it orbits.
export const DISCMAP = `out vec4 o;${NOISE}
float vn(vec2 p,float nx){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=mod(i.x,nx),b=mod(i.x+1.,nx);return mix(mix(h21(vec2(a,i.y)),h21(vec2(b,i.y)),f.x),mix(h21(vec2(a,i.y+1.)),h21(vec2(b,i.y+1.)),f.x),f.y);}
void main(){vec2 p=uv;p.y+=.012*sin(p.x*12.566+1.3)+.007*sin(p.x*31.416+p.y*20.);float s=0.,a=.5,fx=3.,fy=17.;for(int i=0;i<6;i++){s+=a*vn(vec2(p.x*fx,p.y*fy+float(i)*7.7),fx);fx=floor(fx*1.7);fy*=2.05;a*=.62;}s/=1.22;
  float c=vn(vec2(p.x*5.,p.y*7.+3.),5.)*.6+vn(vec2(p.x*11.,p.y*15.+9.),11.)*.4,k=vn(vec2(p.x*64.,p.y*150.),64.)*.5+vn(vec2(p.x*128.,p.y*330.),128.)*.5;o=vec4(s,c,k,1.);}`

export const HOLE_FN = `uniform vec3 uCam,uAx,uAy,uAz;uniform float uT,uDisc,uFlare,uStarK,uStars,uChartOn,uShipOn,uMilky;uniform sampler2D uMap,uChart,uShip,uPud;uniform vec3 uShipP,uChF,uChR,uChU;uniform mat4 uVP;uniform vec2 uChS;uniform vec3 uHi;
const float RIN=2.75,ROUT=12.5;
float star(vec3 v,float S,float t){vec3 i=floor(v*S),h=h33(i+S),p=normalize(i+.2+.6*h),e=v-p;float w=h31(i+.5),m=smoothstep(.55,1.,w);return m*m*m*exp(-dot(e,e)*uStarK)*(.8+.2*sin(t*(1.+w*3.)+w*300.));}
float cosmos(vec3 d){float l=(star(d,26.,uT)*3.+star(d.zxy,52.,uT)*1.2+star(d.yzx,96.,uT)*.5)*uStars;
  // the Milky Way, as a band of unresolved light cut by dust
  float b=dot(d,normalize(vec3(.34,.80,-.49)));vec2 g=vec2(atan(dot(d,normalize(vec3(.92,-.39,0.))),dot(d,normalize(cross(vec3(.34,.80,-.49),vec3(.92,-.39,0.))))),b);
  float n=texture(uPud,g*vec2(.35,.6)).r,m=texture(uPud,g*vec2(1.1,2.1)+.3).g,k=texture(uPud,g*vec2(3.7,7.)+n).b,dust=smoothstep(.42,.62,n*.5+m*.5+.10*exp(-b*b*90.)-abs(b)*.35);
  l+=uMilky*exp(-b*b*11.)*(.35+1.1*n*m)*(1.-.92*dust)*(.5+k)*.085;
  if(uChartOn>.003){float z=dot(d,uChF);if(z>.15){vec2 q=vec2(dot(d,uChR),dot(d,uChU))/z/uChS;if(max(abs(q.x),abs(q.y))<1.){q=q*.5+.5;vec2 c=texture(uChart,q).rg;float w=max(1.-uHi.y,step(abs(floor((1.-q.y)*3.)*2.+floor(q.x*2.)-uHi.x),.5));l+=(c.r*1.2+c.g*.55)*uChartOn*mix(.25,1.,w);}}}
  return l;}
float gas(float r,float a,out float den){float x=log(r/RIN)/log(ROUT/RIN);den=0.;if(x<0.||x>1.)return 0.;float s=0.,c=0.,e=0.;
  for(int i=0;i<2;i++){float P=22.,f=fract(uT/P+float(i)*.5),w=1.-abs(2.*f-1.),q=(a-3.4*pow(r,-1.5)*P*(f-.5))/6.2831853;vec3 t=textureLod(uMap,vec2(q,x*.86+.07),0.).rgb,t2=textureLod(uMap,vec2(q*2.+.3,x*.5+.4*float(i)),0.).rgb;s+=w*(t.r*.62+t2.r*.38);c+=w*t.g;e+=w*(t.b*.6+t2.b*.4);}
  float edge=smoothstep(0.,.045,x)*smoothstep(1.,.45,x),arms=.75+.5*sin(2.*a+5.5*log(r)-uT*.12);
  s=smoothstep(.22,.80,s*.78+c*.30)*(.72+.56*e);den=edge*(.10+2.3*s*s)*arms*mix(1.,.55,x);
  return 1.9*pow(r/RIN,-1.9)*(.35+1.25*s);}
float hermite(float a,float b,float va,float vb,float h,float f){float g=1.-f;return a*(1.+2.*f)*g*g+va*h*f*g*g+b*f*f*(3.-2.*f)-vb*h*f*f*g;}
float hole(vec3 d){
  float rc=length(uCam);vec3 e1=uCam/rc;float cd=dot(d,e1);vec3 e2=d-e1*cd;float sd=max(length(e2),1e-4);e2/=sd;
  float u=1./rc,v=-u*sqrt(1.-u)*cd/sd,uc=u,ph=0.,L=0.,T=1.,A=dot(e1,uAz),B=dot(e2,uAz),g0=A;vec3 P=uCam,nS=normalize(uCam-uShipP);float s0=dot(P-uShipP,nS);bool out_=false;
  // First disc crossing is known in closed form; the rest follow every half turn.
  float next=atan(-A,B);if(next<=1e-4)next+=PI;
  for(int i=0;i<STEPS;i++){
    float h=clamp(.055+.10*(1.-u*1.2),.045,.15);if(abs(v)>.5)h*=.5;h=min(h,.10/max(abs(v),1e-3)+.02);
    float a=1.5*u*u-u,v1=v+.5*h*a,u1=u+h*v1;v1+=.5*h*(1.5*u1*u1-u1);
    float hn=h,fe=1.;if(u1<=0.){fe=clamp(u/(u-u1),0.,1.);out_=true;}
    if(next<ph+h*fe){float f=(next-ph)/h,uu=hermite(u,u1,v,v1,h,f),vv=mix(v,v1,f),r=1./max(uu,1e-4);
      if(r>1.05){float c=cos(next),s=sin(next);vec3 n=c*e1+s*e2,tn=-s*e1+c*e2;float az=atan(dot(n,uAy),dot(n,uAx)),den,I=gas(r,az,den);
        if(den>0.){vec3 k=normalize(n*(-vv/uu)/sqrt(max(1.-uu,.02))+tn);float be=min(sqrt(.5/max(r-1.,.6)),.72),cs=dot(cross(uAz,n),-k),D=sqrt(1.-be*be)/(1.-be*cs)*sqrt(max(1.-uu,.0))/sqrt(1.-uc);
          float inc=max(abs(dot(k,uAz)),.07),al=1.-exp(-den*.85/inc*.42);L+=T*al*I*pow(D,3.1)*uDisc*(1.+uFlare*exp(-(r-RIN)*.9)*3.);T*=1.-al*.93;}}
      next+=PI;}
    if(uShipOn>.5){vec3 P1=(cos(ph+h*fe)*e1+sin(ph+h*fe)*e2)/max(out_?1e-3:u1,1e-3);float s1=dot(P1-uShipP,nS);
      if(s0*s1<0.){vec3 q=mix(P,P1,s0/(s0-s1));vec4 c=uVP*vec4(q,1.);vec2 w=c.xy/c.w*.5+.5;if(c.w>0.&&all(greaterThan(w,vec2(0)))&&all(lessThan(w,vec2(1)))){vec2 m=texture(uShip,w).rg;L+=T*m.r;T*=1.-m.g;}}s0=s1;P=P1;}
    ph+=h*fe;u=u1;v=v1;if(out_||u>1.||T<.01)break;}
  if(out_)L+=T*cosmos(normalize(cos(ph)*e1+sin(ph)*e2));
  return L;}`

export const HOLE = `uniform mat4 uIVP;out vec4 o;${NOISE}${HOLE_FN}
// The ring of light around the shadow is thinner than a pixel, so rays that graze it are split into eight.
void main(){vec4 a=uIVP*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam),e=uCam/length(uCam);float R=length(uCam),c=dot(d,e),b=R*sqrt(max(1.-c*c,0.))/sqrt(1.-1./R)/2.598076,w=max(fwidth(b),1e-5);
  int n=c<0.&&abs(b-1.)<w*3.+.0035?8:1;vec2 g=vec2(dFdx(b),dFdy(b));g/=max(dot(g,g),1e-12);float l=0.;vec2 px=vec2(dFdx(uv.x),dFdy(uv.y));
  for(int i=0;i<n;i++){float f=n>1?(float(i)+.5)/8.-.5:0.;vec4 q=uIVP*vec4((uv+g*w*f*px)*2.-1.,1.,1.);l+=min(hole(normalize(q.xyz/q.w-uCam)),60.);}
  o=vec4(l/float(n),0,0,1);}`
export const HOLEENV = `uniform mat3 uFace;uniform vec3 uKeyD;out vec4 o;${NOISE}${HOLE_FN}
void main(){vec3 d=normalize(uFace*vec3(uv*2.-1.,1.));float k=1.-dot(d,uKeyD),e=1.-dot(d,normalize(uKeyD*vec3(-1.,.6,1.)));o=vec4(min(hole(d),14.)+1.5*exp(-k*9.)+.7*exp(-e*26.)+.05*exp(-k*1.5),0,0,1);}`
