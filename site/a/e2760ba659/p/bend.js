// The last flight. The ship slides along one falling spiral, and the tide draws it out along that same line:
//   r(s) = R0 e^(-f s)     angle(s) = A0 + w (e^(f s) - 1) / (f R0)
// The end nearest the hole feels the strongest pull, so the nose is drawn out first and the tail last.
// uBend = path length so far, stretch, squeeze, model scale      uBend2 = R0, A0, f, w      uTilt = lift of the path out of the disc
export const BENDFN = `
uniform vec3 uAx,uAy,uAz,uBack;uniform float uTilt;
void bend(inout vec3 p,inout vec3 n){
  float k=clamp((p.y+6.)/16.,0.,1.),s=uBend.x+uBend.w*(p.y+(uBend.y-1.)*16.*(.12*k+.62*k*k*k)),R0=uBend2.x,f=uBend2.z,w=uBend2.w,e=exp(f*min(s,3.3/f)),r=max(R0/e,.55),a=uBend2.y+w*(e-1.)/(f*R0);
  float q=uBend.w*mix(1.,uBend.z,k)*smoothstep(.5,2.2,r);vec3 R=cos(a)*uAx+sin(a)*uAy,t=-sin(a)*uAx+cos(a)*uAy;
  vec3 y=normalize(t*w-R*f*r),z=uAz,x=normalize(cross(y,z));z=cross(x,y);
  p=uBack+R*r+uAz*uTilt*r+(x*p.x+z*p.z)*q;n=normalize(x*n.x+y*n.y+z*n.z);}
`
export const fall = { R0: 17, f: .12, w: 1 }
// Where the ship's middle is, in disc coordinates: [radius, angle]
export function onPath(s, A0, { R0, f, w } = fall) { const e = Math.exp(f * s); return [R0 / e, A0 + w * (e - 1) / (f * R0)] }
