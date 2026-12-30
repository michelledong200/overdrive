// Physically based sky: Rayleigh and Mie scattering through a round atmosphere, with
// ray-marched cloud. It is baked once per track and then feeds the sky, haze and reflections.
import * as THREE from 'three';
const BAKE = `
precision highp float;varying vec2 v;uniform vec3 sun,ground;uniform vec4 cl;uniform float haze,clouds,mie;
const float Re=6360e3,Ra=6420e3;const vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6);
float hs(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p,int o){float s=0.,a=.5;for(int i=0;i<6;i++){if(i>=o)break;s+=a*n3(p);p=p*2.13+vec3(3.1,1.7,5.3);a*=.5;}return s;}
float hit(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,q=b*b-c;return q<0.?-1.:-b+sqrt(q);}
vec3 scatter(vec3 d,out vec3 T){float bM=21e-6*mie;vec3 o=vec3(0.,Re+60.,0.);d.y=max(d.y,.004);d=normalize(d);float L=hit(o,d,Ra),ds=L/20.,mu=dot(d,sun),pR=.0597*(1.+mu*mu),g=.78,pM=.1194*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));vec3 sR=vec3(0.),sM=vec3(0.);float oR=0.,oM=0.,oz=0.;
for(int i=0;i<20;i++){vec3 p=o+d*(float(i)+.5)*ds;float h=length(p)-Re,hr=exp(-h/8000.)*ds,hm=exp(-h/1200.)*ds;oR+=hr;oM+=hm;oz+=max(0.,1.-abs(h-25000.)/15000.)*ds;float l=hit(p,sun,Ra)/7.,lR=0.,lM=0.,lO=0.;for(int j=0;j<7;j++){vec3 q=p+sun*(float(j)+.5)*l;float y=max(length(q)-Re,0.);lR+=exp(-y/8000.)*l;lM+=exp(-y/1200.)*l;lO+=max(0.,1.-abs(y-25000.)/15000.)*l;}vec3 a=exp(-(bR*(oR+lR)+vec3(bM*1.1)*(oM+lM)+vec3(.65e-6,1.881e-6,.085e-6)*(oz+lO)));sR+=a*hr;sM+=a*hm;}
T=exp(-(bR*oR+vec3(bM*1.1*oM)));return 9.*(sR*bR*pR+sM*bM*pM)+vec3(.012,.018,.03)*(.4+d.y);}
float dens(vec3 p,int o){float h=(p.y-cl.z)/cl.w;float b=f3(p*vec3(.00042,.0007,.00042)*cl.y+7.,o);return clamp((b-(1.-cl.x)*.62-.17)*5.,0.,1.)*smoothstep(0.,.18,h)*smoothstep(1.,.45,h);}
void main(){float az=(v.x-.5)*6.2831853,el=(v.y*v.y*1.06-.06)*1.5707963;vec3 d=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el)),T;vec3 c=scatter(d,T);
vec3 Ts;vec3 sk=scatter(normalize(sun+vec3(0.,.02,0.)),Ts);vec3 sc=9.*Ts*.34;
if(clouds>.5&&d.y>.015){float t0=cl.z/d.y,t1=(cl.z+cl.w)/d.y,st=(t1-t0)/26.,tr=1.;vec3 a=vec3(0.);float mu=dot(d,sun),ph=mix(.35/pow(1.36-1.2*mu,1.5),.12,.4);vec3 amb=scatter(vec3(-sun.x*.3,.9,-sun.z*.3),Ts)*2.2+vec3(.03);
if(t0<34000.)for(int i=0;i<26;i++){vec3 p=d*(t0+(float(i)+hs(vec3(v*913.,1.)))*st);float q=dens(p,5);if(q>.01){float s=0.;for(int j=1;j<5;j++)s+=dens(p+sun*float(j)*150.,3);float k=q*st*.0036;vec3 l=sc*ph*(exp(-s*1.15)+.22*exp(-s*.3))+amb*(.45+.55*clamp((p.y-cl.z)/cl.w,0.,1.));a+=tr*(1.-exp(-k))*l;tr*=exp(-k);if(tr<.02)break;}}
float fd=exp(-t0*.000045)*smoothstep(.015,.09,d.y);c=mix(c,c*tr+a,fd);}
if(el<0.)c=mix(c,ground,smoothstep(0.,-.05,el)*.8);c=mix(c,vec3(dot(c,vec3(.3,.5,.2))),haze*.3);c=c/(1.+max(max(c.r,max(c.g,c.b))-1.5,0.)*.16);gl_FragColor=vec4(c,1.);}`;
// Shared lookup, for any shader that wants the sky in a direction.
export const SKYFN = `vec2 skyUV(vec3 d){float el=asin(clamp(d.y,-1.,1.))/1.5707963;return vec2(atan(d.x,d.z)/6.2831853+.5,sqrt(clamp((el+.06)/1.06,0.,1.)));}\n`;
export class Sky {
  constructor(renderer, T, hq = true) {
    this.sun = new THREE.Vector3(...T.sun).normalize(); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), U = { sun: { value: this.sun }, ground: { value: new THREE.Color(T.gnd) }, cl: { value: new THREE.Vector4(...T.clouds) }, haze: { value: T.haze || 0 }, mie: { value: T.mie || 1 }, clouds: { value: 1 } };
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: BAKE, depthTest: false })); q.frustumCulled = false; sc.add(q);
    const mk = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), W = hq ? 2048 : 1024, H = W / 2;
    this.rt = mk(W, H); renderer.setRenderTarget(this.rt); for (let i = 0; i < 8; i++) { this.rt.scissor.set(0, i * H / 8, W, H / 8); this.rt.scissorTest = true; renderer.setRenderTarget(this.rt); renderer.render(sc, cam); } this.rt.scissorTest = false;
    U.clouds.value = 0; this.low = mk(128, 64); renderer.setRenderTarget(this.low); renderer.render(sc, cam); renderer.setRenderTarget(null); q.material.dispose();
    const disc = new THREE.Color(T.sunC).multiplyScalar(T.disc ?? 60); this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sky: { value: this.rt.texture }, sun: { value: this.sun }, dc: { value: disc }, k: { value: 1 } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKYFN + 'varying vec3 d;uniform sampler2D sky;uniform vec3 sun,dc;uniform float k;void main(){vec3 v=normalize(d);vec3 c=texture2D(sky,skyUV(v)).rgb;float m=dot(v,sun);float cover=smoothstep(14.,3.,dot(c,vec3(.33)));c+=dc*(smoothstep(.99982,.99994,m)+.05*pow(max(m,0.),1800.))*mix(.25,1.,cover)*k;gl_FragColor=vec4(c,1.);}' });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
  environment(renderer) { const s = new THREE.Scene(), m = this.mesh.clone(); s.add(m); this.mat.uniforms.k.value = .12; const p = new THREE.PMREMGenerator(renderer), r = p.fromScene(s, 0, .1, 100); p.dispose(); this.mat.uniforms.k.value = 1; return r; }
  dispose() { this.rt.dispose(); this.low.dispose(); this.mat.dispose(); }
}
