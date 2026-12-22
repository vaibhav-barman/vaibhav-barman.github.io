// Light is integrated backwards from the eye through a Dneg/Ellis wormhole:
//   ds² = -dt² + dl² + r(l)² (dθ² + sin²θ dφ²)
// l > 0 is our side (the black hole), l < 0 the far side (the white hole).
export const TRACE = `
#define PI 3.14159265
uniform vec2 uRes; uniform float uT,uL,uFov,uVeil,uGain,uNameOn,uR1,uInk; uniform vec3 uE,uN; uniform mat3 uSky; uniform vec4 uBox; uniform float uGrid;
uniform sampler2D uName; out vec4 o;

float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
vec4 h42(vec2 p){vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}

const float A=.12,M=.62;
float rad(float l,out float dr){float x=max(0.,abs(l)-A)*2./(PI*M),t=atan(x);dr=.63662*t*sign(l);return 1.+M*(x*t-.5*log(1.+x*x));}

float starLayer(vec2 q,float S,float fw,float cut){
  vec2 g=q*S,id=floor(g),f=fract(g)-.5;vec4 h=h42(id+S);
  float m=smoothstep(cut,1.,h.z);m*=m;
  float r0=.045,r=max(r0,fw*S*.55);vec2 d=f-(h.xy-.5)*.7;
  return m*exp(-dot(d,d)/(r*r))*min(1.,r0*r0/(r*r)*2.2)*(.75+.25*sin(uT*(.6+h.w*2.)+h.w*40.));
}
vec2 oct(vec3 d){d/=abs(d.x)+abs(d.y)+abs(d.z);vec2 q=d.z>=0.?d.xy:(1.-abs(d.yx))*vec2(d.x<0.?-1.:1.,d.y<0.?-1.:1.);return q*.5+.5;}
float stars(vec3 d,float fw){vec2 q=oct(d);fw*=.42;return starLayer(q,46.,fw,.80)*3.2+starLayer(q+.31,110.,fw,.72)*1.5+starLayer(q+.77,240.,fw,.70)*.8;}
float haze(vec3 d){float b=exp(-pow(dot(d,normalize(vec3(.35,.86,-.36)))*2.6,2.));
  float n=vn(d*3.1)*.5+vn(d*7.3)*.3+vn(d*16.)*.2;float dust=smoothstep(.35,.72,vn(d*5.+3.)*.6+vn(d*12.)*.4);return b*n*n*(1.-.75*dust);}

float ring(float r,float a,float dir){
  // Differential rotation, cross-faded between two phases so it never winds up.
  float P=16.,f0=fract(uT/P),f1=fract(uT/P+.5),w=abs(f0*2.-1.),om=2.6*pow(r,-1.5)*dir,s=0.;
  for(int k=0;k<2;k++){
    float f=k==0?f0:f1,b=a-om*P*(f-.5);vec3 c=vec3(cos(b),sin(b),0.)*1.5;float z=r+dir*uT*.05+float(k)*7.3;
    float n=vn(vec3(c.xy*1.1,z*3.2))*.42+vn(vec3(c.xy*2.6,z*9.5+4.))*.32+vn(vec3(c.xy*5.5,z*26.+9.))*.26;
    s+=n*(k==0?1.-w:w);
  }
  return s;
}

struct Ray{vec3 em;float T,b;vec3 dir;float side,grid;};
Ray trace(vec2 q){
  Ray R;vec3 d=normalize(vec3(q,-1.));
  float p=dot(d,uE);vec3 tv=d-uE*p;float st=length(tv);
  vec3 e1=uE,e2=st>1e-5?tv/st:normalize(cross(uE,vec3(0,1,.1)));
  float dr,r=rad(uL,dr),b=r*st,b2=b*b,l=uL,ph=0.;
  float a0=dot(e1,uN),b0=dot(e2,uN),h0=a0;
  vec3 U=normalize(cross(uN,abs(uN.y)<.9?vec3(0,1,0):vec3(1,0,0))),V=cross(uN,U);
  vec3 em=vec3(0);float T=1.,gr=0.;
  for(int i=0;i<STEPS;i++){
    float h=.135*r;
    p+=.5*h*b2*dr/(r*r*r);
    float ln=l+h*p,dn,rn=rad(ln,dn),rm=.5*(r+rn),dph=h*b/(rm*rm);
    p+=.5*h*b2*dn/(rn*rn*rn);
    float p1=ph+dph,h1=a0*cos(p1)+b0*sin(p1);
    if(uGrid>.001&&l*ln<0.){
      float k=l/(l-ln),pc=ph+dph*k;vec3 n=cos(pc)*e1+sin(pc)*e2;
      float th=acos(clamp(dot(n,uN),-1.,1.))*5.7296,az=atan(dot(n,V),dot(n,U))*5.7296;
      vec2 g=abs(fract(vec2(th,az)+.5)-.5)/vec2(1.,max(.12,sqrt(1.-pow(dot(n,uN),2.))));
      gr=max(gr,smoothstep(.022,.006,min(g.x,g.y)));
    }
    if(h0*h1<0.){
      float k=h0/(h0-h1),lc=mix(l,ln,k),rc=mix(r,rn,k),pc=ph+dph*k,side=lc>0.?1.:-1.;
      float x=(rc-1.32)/(uR1-1.32);
      if(x>0.&&x<1.){
        float c=cos(pc),s=sin(pc);vec3 n=c*e1+s*e2,t=-s*e1+c*e2,dir=normalize(side*p*n+b/rc*t);
        float a=atan(dot(n,V),dot(n,U)),g=ring(rc,a,side);
        float body=smoothstep(0.,.035,x)*pow(1.-x,1.55),den=body*(.16+1.5*smoothstep(.3,.78,g));
        float be=.5/sqrt(rc),cs=dot(-dir,cross(uN,n)),D=sqrt(1.-be*be)/(1.-be*cs);
        if(side>0.){
          float I=den*pow(D,3.4)*uGain*(.5+1.7*exp(-x*3.2)),see=uL<0.?1.-uVeil:1.;
          em+=T*I*see*mix(vec3(1.,.66,.47),mix(vec3(1.),vec3(.70,.83,1.),smoothstep(1.02,1.42,D)),smoothstep(.62,1.,D));
          T*=1.-min(.94,den*1.05)*see;
        }else T*=1.-min(.97,den*1.55*uInk);
      }
    }
    l=ln;r=rn;dr=dn;ph=p1;h0=h1;
    if((abs(l)>26.&&l*p>0.)||T<.015)break;
  }
  float c=cos(ph),s=sin(ph),sd=l>0.?1.:-1.;
  R.dir=normalize(sd*p*(c*e1+s*e2)+b/r*(-s*e1+c*e2));
  R.em=em;R.T=T;R.b=b;R.side=sd;R.grid=gr;
  if(abs(l)<3.&&uL>0.)R.side=0.;
  return R;
}
vec3 shade(Ray R,float f2,float fw){
  vec3 sky;
  if(R.side>0.){
    vec3 v=uSky*R.dir;
    sky=vec3(.86,.93,1.)*stars(v,f2)+vec3(.055,.06,.068)*haze(v);
    if(uNameOn>.001&&v.z<-.05){
      vec2 t=(v.xy/-v.z-uBox.xy)/uBox.zw*.5+.5;
      if(t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.){
        float lod=clamp(log2(max(1.,f2*float(textureSize(uName,0).x)/(uBox.z*2.)*.62)),0.,6.);
        sky=mix(sky,vec3(1.),textureLod(uName,t,lod).a*uNameOn);
      }
    }
    if(uL<0.)sky=mix(sky,vec3(1.),uVeil);
  }else if(R.side<0.){
    float ink=clamp(starLayer(oct(R.dir.yzx),40.,f2*.42,.88)*2.6+starLayer(oct(R.dir.yzx)+.31,96.,f2*.42,.8)*1.2,0.,1.);
    sky=vec3(.945)-ink*.88-.07*haze(R.dir.yxz);
    if(uL>0.)sky*=smoothstep(uVeil+.02,uVeil*.5,R.b);
    sky=mix(sky,vec3(uL>0.?.0:.0),R.grid*uGrid);
  }else sky=vec3(0);
  return 1.-exp(-R.em*1.35)+R.T*sky;
}

void main(){
  vec2 q=(uv*2.-1.)*vec2(uRes.x/uRes.y,1.)*uFov;
  Ray R=trace(q);
  float fw=2.*uFov/uRes.y,f2=clamp(length(fwidth(R.dir)),fw*.5,.6);
  vec3 c=shade(R,f2,fw);
  // The photon ring is thinner than a pixel, so sample it harder.
  if(R.b>.97&&R.b<1.13){
    float e=fw*.33;
    c+=shade(trace(q+vec2(e,e*.4)),f2,fw)+shade(trace(q+vec2(-e*.4,e)),f2,fw)+shade(trace(q+vec2(-e,-e*.4)),f2,fw)+shade(trace(q+vec2(e*.4,-e)),f2,fw);
    c/=5.;
  }
  o=vec4(c,1.);
}`

export const FINAL = `
uniform sampler2D a,b;uniform vec2 uRes;uniform float uBloom,uT,uWhite,uPaper,uBar,uBarK;uniform vec4 uScrim;uniform vec2 uScrimK;out vec4 o;
float h(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  vec3 c=texture(a,uv).rgb,g=texture(b,uv).rgb*uBloom;
  c=c+g*(1.-clamp(c,0.,1.)*uWhite);
  // Quiet the picture where the words sit: x and y centre, width, strength.
  vec2 e=(uv-uScrim.xy)*uScrimK;float m=uScrim.w*smoothstep(uScrim.z,uScrim.z*.42,length(e));
  c=mix(c,vec3(.965)*uPaper,m);
  c=mix(c,vec3(.965)*uPaper,.80*uBarK*smoothstep(1.-uBar*1.9,1.-uBar*.75,uv.y)); // and under the menu
  c+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)/170.;
  o=vec4(c,1);
}`
