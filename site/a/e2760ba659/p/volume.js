// Smoke and steam as a real volume: a coarse 3D density field, a coarse 3D light field,
// and a ray march that carves cauliflower detail out of both with tiling 3D noise.
import { NOISE } from './surface.js'

export const DIM = [96, 40, 48]

export const NOISE3 = `uniform float uZ;out vec4 o;${NOISE}
vec3 wr(vec3 p,float n){return mod(p,n);}
float pn(vec3 p,float n){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);float r=0.;vec4 c[2];
  #define G(a) dot(normalize(h33(wr(i+a,n)+n)*2.-1.),fract(p)-a)
  return mix(mix(mix(G(vec3(0)),G(vec3(1,0,0)),f.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),f.x),f.y),mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),f.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),f.x),f.y),f.z);}
float wo(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p);float d=1.;for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 g=vec3(x,y,z),r=g+h33(wr(i+g,n)+n*3.1)-f;d=min(d,dot(r,r));}return 1.-sqrt(d);}
void main(){vec3 p=vec3(uv,uZ);float P=0.,a=.5;for(float n=4.;n<33.;n*=2.){P+=a*pn(p*n,n);a*=.5;}P=clamp(P*.95+.5,0.,1.);
  float w1=wo(p,4.)*.6+wo(p,8.)*.28+wo(p,16.)*.12,w2=wo(p,8.)*.55+wo(p,16.)*.3+wo(p,32.)*.15;
  o=vec4(clamp((P-(1.-w1)*.55)/(1.-(1.-w1)*.55)*1.25,0.,1.),w2,0,1);}`

const BOX = 'uniform vec3 uBoxC,uBoxH;uniform float uAge,uRise,uT,uVent;'
// Where the smoke is, coarse. Each puff follows its own path in time, so scrolling back plays it backwards.
export const SHAPE = `uniform float uZ,uDz;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;${BOX}${NOISE}
vec4 slab(float z){vec3 p=uBoxC+(vec3(uv,z)*2.-1.)*uBoxH;float d=0.,hot=0.;
  for(int i=0;i<44;i++){float f=float(i),a=uAge-f*.13;if(a<=0.)break;vec4 h=h42(vec2(f,3.7)),g=h42(vec2(f,9.1));float s=i%2==0?1.:-1.,g1=1.-exp(-a*.40),L=(3.+31.*g1*(.30+.85*h.x));
    float r=1.5+6.4*(1.-exp(-a*.36))*(.55+.6*h.y);vec3 c=vec3(s*L,r*.42+3.6*g1*g1*h.z,(h.w-.5)*(3.+L*.55)-2.);if(i%6==5)c=vec3((h.x-.5)*9.,r*.4,(h.w-.7)*16.*g1);
    vec3 q=(p-c)/vec3(1.18,1.,1.05);float k=1.-dot(q,q)/(r*r);if(k>0.){k*=(1.5-.5*k);k*=mix(1.,.55,smoothstep(7.,16.,a));d=1.-(1.-d)*(1.-k);}}
  // column left behind the climbing rocket
  if(uRise>.3){float y=uRise+1.2-p.y;if(y>0.){float w=1.0+min(y,60.)*.105;vec2 m=p.xz+vec2(sin(p.y*.31),cos(p.y*.27))*.10*min(y,12.);float k=1.-dot(m,m)/(w*w);if(k>0.){k*=.95*smoothstep(0.,3.,y)*exp(-y*.012);d=1.-(1.-d)*(1.-k);}}}
  // cold vapour rolling off the tanks before launch, and ground mist
  if(uVent>.001){for(int i=0;i<10;i++){float f=float(i);vec4 h=h42(vec2(f,21.));float a=fract(uT*.045+h.x),s=h.y<.5?-1.:1.;vec3 c=vec3(s*(1.3+a*9.*(.5+h.z)),(h.w>.6?9.*(1.-a*1.25):2.2)*(1.-a*.55)+.3,(h.w-.5)*5.+1.2);float r=.8+a*3.6;vec3 q=(p-c)/vec3(1.35,.75,1.);float k=1.-dot(q,q)/(r*r);if(k>0.){k*=k*.42*uVent*smoothstep(0.,.12,a)*smoothstep(1.,.5,a);d=1.-(1.-d)*(1.-k);}}
    d=max(d,uVent*.20*exp(-max(p.y,0.)*1.05)*smoothstep(46.,14.,length(p.xz)));}
  vec3 e=abs((p-uBoxC)/uBoxH);d*=smoothstep(1.,.93,max(e.x,e.z))*smoothstep(1.,.96,e.y>0.&&p.y>uBoxC.y?e.y:0.);return vec4(d,0,0,1);}
void main(){o0=slab(uZ);o1=slab(uZ+uDz);o2=slab(uZ+uDz*2.);o3=slab(uZ+uDz*3.);}`

// How much of each light reaches a point: r = fire, g = the two lamp banks behind, b = open sky above.
export const LIGHT = `uniform float uZ,uDz;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;uniform sampler3D uShape;uniform vec4 uFl[2];${BOX}
float D(vec3 p){return texture(uShape,(p-uBoxC)/uBoxH*.5+.5).r;}
vec4 slab(float z){vec3 p=uBoxC+(vec3(uv,z)*2.-1.)*uBoxH;float f=0.;for(int k=0;k<2;k++)if(uFl[k].w>0.){vec3 d=uFl[k].xyz-p;float l=length(d),t=0.;vec3 s=d/9.;for(int i=1;i<9;i++)t+=D(p+s*(float(i)-.5));f+=uFl[k].w*(exp(-t*l/9.*.52)/(l*l+9.)+.22*exp(-l*.018)/(l*l+70.));}
  float g=0.;for(int k=0;k<2;k++){vec3 d=normalize(vec3(k==0?-.72:.72,.50,-.55));float t=0.;for(int i=1;i<7;i++)t+=D(p+d*float(i)*1.5);g+=.5*exp(-t*1.5*.62);}
  float t=0.;for(int i=1;i<6;i++)t+=D(p+vec3(0,1.6,0)*float(i));return vec4(f,g,exp(-t*1.6*.45),1);}
void main(){o0=slab(uZ);o1=slab(uZ+uDz);o2=slab(uZ+uDz*2.);o3=slab(uZ+uDz*3.);}`

export const MARCH = `uniform mat4 uIVP;uniform vec3 uCam;uniform sampler2D uDepth;uniform sampler3D uShape,uLight,uN3;uniform float uFrame,uLamps,uKey,uGain,uDens,uSmoke;uniform vec4 uBank[4];out vec4 o;${BOX}${NOISE}
void main(){vec4 f=uIVP*vec4(uv*2.-1.,1.,1.);vec3 v=normalize(f.xyz/f.w-uCam);float z=texture(uDepth,uv).r;vec4 w=uIVP*vec4(uv*2.-1.,z*2.-1.,1.);float far=z>=1.?1e4:length(w.xyz/w.w-uCam);
  float L=0.,T=1.,j=fract(grid16(gl_FragCoord.xy)+uFrame*.61803);
  if(uSmoke>.5){vec3 a=(uBoxC-uBoxH-uCam)/v,b=(uBoxC+uBoxH-uCam)/v,m=min(a,b),M=max(a,b);float t0=max(max(max(m.x,m.y),m.z),0.),t1=min(min(min(M.x,M.y),M.z),far);
    if(t1>t0){float h=(t1-t0)/float(STEPS);h=max(h,.35);float t=t0+h*j,ph=dot(v,normalize(vec3(-.72,.5,-.55))),ph2=dot(v,normalize(vec3(.72,.5,-.55)));
      float P=.55+1.5*(pow(max(ph,0.),6.)+pow(max(ph2,0.),6.));vec3 flow=vec3(0.,-uT*.55,uT*.10);
      for(int i=0;i<STEPS;i++){if(t>t1||T<.012)break;vec3 p=uCam+v*t,c=(p-uBoxC)/uBoxH*.5+.5;float s=texture(uShape,c).r;
        if(s>.012){vec3 q=p*vec3(.046,.052,.046);q.x-=sign(p.x)*uT*.014;vec2 n=texture(uN3,q+flow*.016).rg,n2=texture(uN3,p*.135+flow*.04).rg;float e=1.-(n.g*.52+n.r*.16+n2.g*.32);
          float d=clamp((s*1.12-e*1.02+.10)/.16,0.,1.);
          if(d>.004){vec4 l=texture(uLight,c);vec3 up=vec3(0.,.9,-.5);float n3=texture(uN3,(p+up*1.0)*.135+flow*.04).g,n4=texture(uN3,(p+up*2.6)*vec3(.046,.052,.046)-vec3(sign(p.x)*uT*.014,0.,0.)+flow*.016).g,edge=clamp(.62+(n2.g-n3)*1.5+(n.g-n4)*2.2,.10,2.),pow_=1.-exp(-(s-.05)*5.);
            float S=l.r*(.35+.75*edge)+uKey*(l.g*P*.36*edge+l.b*.050*edge+.006);
            float k=exp(-d*uDens*h);L+=T*(1.-k)*S*mix(.7,1.,pow_);T*=k;}
          t+=h;}else t+=h*1.35;}}}
  // beams from the lamp banks, seen in the haze
  if(uLamps>.01)for(int i=0;i<4;i++){vec3 O=uBank[i].xyz,D=normalize(vec3(O.x*.06,11.5,O.z*.05)-O),q=uCam-O;float b=dot(v,D),d=dot(v,q),e=dot(D,q),k=max(1.-b*b,.01),s=(e-b*d)/k,t=(b*e-d)/k;if(t<0.||s<0.)continue;t=min(t,far);vec3 p=uCam+v*t;s=max(dot(p-O,D),0.);float r=length(p-O-D*s),R=.9+s*.17,x=exp(-r*r/(R*R)*1.7)/(R*.55+.4)*exp(-s*.022)*smoothstep(0.,2.,s);float n=texture(uN3,p*.03+vec3(uT*.006,0.,uT*.004)).r;L+=T*x*uBank[i].w*uLamps*(.035+.05*n)*1.05/sqrt(k);}
  o=vec4(L*uGain,T,0,1);}`

// Undo the edge encoding, lay smoke or cloud over the picture, add engine glow. One pass, no blending.
export const MERGE = `uniform sampler2D uX,uVol,uGlowT;uniform vec2 uPx,uOn;out vec4 o;void main(){float x=texture(uX,uv).r,l=x/max(1.-x,.012);
  // The smoke is drawn small, each point starting at one of sixteen depths. A box exactly four points wide always holds all sixteen, so no pattern is left.
  if(uOn.x>.5){vec2 a=uv/uPx-2.,m=floor(a),g=a-m,s=vec2(0);vec3 X=m.x+vec3(1./(2.-g.x),2.,3.+g.x/(1.+g.x)),Y=m.y+vec3(1./(2.-g.y),2.,3.+g.y/(1.+g.y)),U=vec3(2.-g.x,1.,1.+g.x)*.25,V=vec3(2.-g.y,1.,1.+g.y)*.25;
    for(int j=0;j<3;j++)for(int i=0;i<3;i++)s+=texture(uVol,(vec2(X[i],Y[j])+.5)*uPx).rg*U[i]*V[j];l=l*s.g+s.r;}
  if(uOn.y>.5)l+=texture(uGlowT,uv).r;o=vec4(l,0,0,1);}`
