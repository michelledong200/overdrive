// Frame pipeline.
//   mirrored scene -> scene (HDR, MSAA, depth) -> occlusion + sun shafts at half size
//   -> haze and scattering -> bloom -> velocity blur, heat haze, ACES grade
import * as THREE from 'three';
import { SKYFN } from './sky.js';
import { G as SG } from './surface.js';
import { liveEnv } from './cars.js';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', V = THREE.Vector3;
export const QUALITY = {
  low: { px: 1, msaa: 0, shadow: 1024, half: 60, ao: 0, shaft: 0, refl: 0, cube: 0, blur: 5, lod: .55, hqCars: false },
  medium: { px: 1.25, msaa: 2, shadow: 2048, half: 70, ao: 6, shaft: 0, refl: 0, cube: 0, blur: 7, lod: .8, hqCars: false },
  high: { px: 1.5, msaa: 4, shadow: 3072, half: 85, ao: 9, shaft: 14, refl: .5, cube: 128, blur: 10, lod: 1, hqCars: true },
  ultra: { px: 2, msaa: 4, shadow: 4096, half: 100, ao: 14, shaft: 26, refl: .75, cube: 256, blur: 16, lod: 1.6, hqCars: true }
};
const DEPTH = 'uniform sampler2D dT;uniform mat4 iP,iV;uniform vec2 nf;vec3 vpos(vec2 u,float d){vec4 p=iP*vec4(vec3(u,d)*2.-1.,1.);return p.xyz/p.w;}\n';
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad); this.Q = QUALITY.high;
    this.k = { blur: 0, split: 0, bloom: .5, exposure: 1, flash: 0, sat: 1, dark: 0, motion: 1, heat: 0 }; this.boxes = Array.from({ length: 4 }, () => ({ m: new THREE.Matrix4(), v: new V(), on: 0 })); this.heat = [new THREE.Vector4(), new THREE.Vector4()]; this.prev = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.first = true;
    const M = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v;' + f, uniforms: u, depthTest: false, depthWrite: false }), n = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() }), m4 = () => ({ value: new THREE.Matrix4() }); this.iP = m4(); this.iV = m4();
    const D = { dT: n(), iP: this.iP, iV: this.iV, nf: v2() };
    this.ao = M(DEPTH + `uniform sampler2D sT;uniform mat4 sM,P;uniform vec2 px;uniform vec3 sun,eye;uniform float t,shR,shB;uniform int AO,SH;
float h(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float up(vec4 c){return dot(c,vec4(255./256.)/vec4(16777216.,65536.,256.,1.));}
void main(){float d=texture2D(dT,v).r;vec3 p=vpos(v,d);float n0=h(gl_FragCoord.xy+mod(t*61.,17.)*5.588),occ=0.;
if(AO>0&&d<.99999){vec3 a=vpos(v+vec2(px.x,0.),texture2D(dT,v+vec2(px.x,0.)).r)-p,a2=p-vpos(v-vec2(px.x,0.),texture2D(dT,v-vec2(px.x,0.)).r),b=vpos(v+vec2(0.,px.y),texture2D(dT,v+vec2(0.,px.y)).r)-p,b2=p-vpos(v-vec2(0.,px.y),texture2D(dT,v-vec2(0.,px.y)).r);a=abs(a.z)<abs(a2.z)?a:a2;b=abs(b.z)<abs(b2.z)?b:b2;vec3 N=normalize(cross(a,b));float R=-p.z<30.?1.1:1.1+(-p.z-30.)*.03,w=0.;
for(int i=0;i<16;i++){if(i>=AO)break;float f=(float(i)+n0)/float(AO),an=float(i)*2.39996+n0*6.283;float z=1.-f*.92,r=sqrt(1.-z*z);vec3 s=vec3(cos(an)*r,sin(an)*r,z);vec3 T=normalize(abs(N.y)<.9?cross(N,vec3(0.,1.,0.)):cross(N,vec3(1.,0.,0.))),B=cross(N,T);vec3 q=p+(T*s.x+B*s.y+N*s.z)*R*mix(.12,1.,f*f)+N*.03;vec4 c=P*vec4(q,1.);vec2 u=c.xy/c.w*.5+.5;float z2=vpos(u,texture2D(dT,u).r).z,dz=z2-q.z;occ+=step(.02+.0015*-p.z,dz)*smoothstep(R*2.2,R*.4,dz);}
occ=1.-occ/float(AO)*1.25;occ=mix(clamp(occ,0.,1.),1.,smoothstep(90.,240.,-p.z));}else occ=1.;
float sh=0.;if(SH>0){vec3 w=(iV*vec4(p,1.)).xyz,rd=w-eye;float L=length(rd),mx=min(L,shR);rd/=L;float st=mx/float(SH);for(int i=0;i<28;i++){if(i>=SH)break;vec3 q=eye+rd*(float(i)+n0)*st;vec4 c=sM*vec4(q,1.);c.xyz/=c.w;float l=1.;if(c.x>0.&&c.x<1.&&c.y>0.&&c.y<1.)l=step(c.z-shB,up(texture2D(sT,c.xy)));sh+=l;}sh=sh/float(SH);}else sh=.75;gl_FragColor=vec4(occ,sh,clamp(-p.z/400.,0.,1.),1.);}`, { ...D, P: m4(), sT: n(), sM: m4(), px: v2(), sun: { value: new V() }, eye: { value: new V() }, t: { value: 0 }, shR: { value: 80 }, shB: { value: .0006 }, AO: { value: 9 }, SH: { value: 14 } });
    this.bl = M('uniform sampler2D t;uniform vec2 p;void main(){vec4 c=texture2D(t,v);vec3 a=vec3(0.);float w=0.;for(int i=-3;i<=3;i++){vec4 s=texture2D(t,v+p*float(i));float g=exp(-float(i*i)*.16),k=g*exp(-abs(s.b-c.b)*400./(1.+c.b*30.));a.r+=s.r*k;w+=k;a.g+=s.g*g;a.b+=g;}gl_FragColor=vec4(a.r/w,a.g/a.b,c.b,1.);}', { t: n(), p: v2() });
    // Haze takes its colour from the sky behind it, so distance and light always agree.
    this.air = M(DEPTH + SKYFN + `uniform sampler2D cT,aT,low;uniform vec3 eye,sun,sunC;uniform vec4 fog;uniform float useA,shR,occK;void main(){vec4 s=texture2D(cT,v);float d=texture2D(dT,v).r;vec3 p=vpos(v,d);vec3 w=(iV*vec4(p,1.)).xyz,rd=w-eye;float L=length(rd);rd/=L;vec3 c=s.rgb;vec3 a=useA>.5?texture2D(aT,v).rgb:vec3(1.,.72,0.);
if(d<.99999){c*=mix(1.,a.r,occK*smoothstep(3.5,.4,max(c.r,max(c.g,c.b))));float k=fog.y,hy=eye.y-fog.z,ry=rd.y*L*k,den=fog.x*exp(-max(hy,-30.)*k)*L*(abs(ry)>1e-3?(1.-exp(-ry))/ry:1.);den=min(den,6.)+fog.x*.14*L;float T=exp(-den);vec3 hz=texture2D(low,skyUV(normalize(vec3(rd.x,max(rd.y*.6,0.)+.045,rd.z)))).rgb;hz=mix(hz,vec3(dot(hz,vec3(.3,.5,.2))),.12);c=mix(hz*.92,c,T);}
float mu=dot(rd,sun),g=.76,ph=.0796*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)+.012;float ln=min(L,shR*1.5);c+=sunC*ph*fog.w*a.g*(1.-exp(-ln*.0065))*.55;gl_FragColor=vec4(c,1.);}`, { ...D, cT: n(), aT: n(), low: n(), eye: { value: new V() }, sun: SG.sun, sunC: SG.sunC, fog: { value: new THREE.Vector4() }, useA: { value: 1 }, shR: { value: 80 }, occK: { value: 1 } });
    this.down = M('uniform sampler2D t;uniform vec2 p;uniform float th;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v+vec2(-p.x,p.y)).rgb;c/=8.;c=min(c,vec3(30.));if(th>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(th,th*3.,l);}gl_FragColor=vec4(c,1.);}', { t: n(), p: v2(), th: { value: 0 } });
    this.up = M('uniform sampler2D t,b;uniform vec2 p;uniform float k;void main(){vec3 c=vec3(0.);c+=texture2D(t,v+p*vec2(-2,0)).rgb+texture2D(t,v+p*vec2(2,0)).rgb+texture2D(t,v+p*vec2(0,2)).rgb+texture2D(t,v+p*vec2(0,-2)).rgb;c+=2.*(texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+p*vec2(1,-1)).rgb+texture2D(t,v+p*vec2(-1,1)).rgb);gl_FragColor=vec4(c/12.*k+texture2D(b,v).rgb,1.);}', { t: n(), b: n(), p: v2(), k: { value: 1 } });
    this.fin = M(DEPTH + `uniform sampler2D t,b;uniform float blur,split,bloom,ex,time,flash,sat,dark,asp,mo;uniform mat4 pVP,bM[4];uniform vec4 bV[4],ht[2];uniform vec3 gS,gH;uniform vec2 gK;uniform int N;
float h(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=h(i*7.13),b=h((i+vec2(1,0))*7.13),c=h((i+vec2(0,1))*7.13),e=h((i+vec2(1,1))*7.13);return mix(mix(a,b,f.x),mix(c,e,f.x),f.y);}
bool inside(int i,vec3 w){vec3 q;if(i==0)q=(bM[0]*vec4(w,1.)).xyz;else if(i==1)q=(bM[1]*vec4(w,1.)).xyz;else if(i==2)q=(bM[2]*vec4(w,1.)).xyz;else q=(bM[3]*vec4(w,1.)).xyz;return all(lessThan(abs(q),vec3(1.)));}
vec3 aces(vec3 x){mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(o*x,0.,1.);}
void main(){vec2 u=v;for(int i=0;i<2;i++){vec4 q=ht[i];if(q.w>.01){vec2 d=(v-q.xy)*vec2(asp,1.);float f=exp(-dot(d,d)/(q.z*q.z))*q.w;u+=(vec2(n2(vec2(v.x*90.,v.y*70.-time*9.)),n2(vec2(v.x*80.+9.,v.y*90.-time*11.)))-.5)*f*.0065*(1.-smoothstep(-.012,.02,v.y-q.y));}}
float d=texture2D(dT,u).r;vec3 w=(iV*vec4(vpos(u,d),1.)).xyz,wp=w;bool me=bV[0].w>.5&&inside(0,w);vec2 vel=vec2(0.);
if(mo>0.&&!me){for(int i=1;i<4;i++){vec4 q=i==1?bV[1]:i==2?bV[2]:bV[3];if(q.w>.5&&inside(i,w)){wp=w-q.xyz;break;}}vec4 pp=pVP*vec4(wp,1.);vec2 pu=pp.xy/pp.w*.5+.5;vel=(u-pu)*mo;float l=length(vel*vec2(asp,1.));vel*=min(1.,.075/max(l,1e-5));}
vec2 e=u-vec2(.5,.47);float r=length(e*vec2(asp,1.)),m=smoothstep(.22,.98,r);vec2 rv=me?vec2(0.):e*blur*m;vec2 st=vel+rv;vec3 col=vec3(0.);float ws=0.,j=h(gl_FragCoord.xy+mod(time*60.,31.)*3.7);
if(dot(st,st)>1e-7){for(int i=0;i<16;i++){if(i>=N)break;float k=(float(i)+j)/float(N)-.5;vec2 q=u-st*k;float dq=texture2D(dT,q).r;float ok=1.;if(bV[0].w>.5){vec3 wq=(iV*vec4(vpos(q,dq),1.)).xyz;if(inside(0,wq))ok=0.;}float s=k*2.;vec3 cs=texture2D(t,q).rgb;col+=cs*vec3(1.+split*s*m,1.,1.-split*s*m)*ok;ws+=ok;}if(ws>0.)col/=ws;else col=texture2D(t,u).rgb;}else col=texture2D(t,u).rgb;
vec3 bb=texture2D(b,u).rgb;col+=bb*bloom*.075;col*=ex*(1.-.3*smoothstep(.35,1.2,r));col=aces(col*1.32);
float L=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(L),col,sat*gK.x);col=pow(max(col,0.),vec3(1.)/vec3(1.02));col=mix(col+gS*.16*pow(1.-L,3.)*(1.-col),col*gH,smoothstep(.0,.9,L));col=mix(col,col*col*(3.-2.*col),.3*gK.y);
col=mix(col,vec3(1.),flash);col*=1.-dark;col=mix(col*12.92,1.055*pow(max(col,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,col));col+=(h(gl_FragCoord.xy+time*37.)-.5)*.018*(1.-L*.6);gl_FragColor=vec4(col,1.);}`, { ...D, t: n(), b: n(), pVP: { value: this.prev }, bM: { value: this.boxes.map(b => b.m) }, bV: { value: this.boxes.map(() => new THREE.Vector4()) }, ht: { value: this.heat }, blur: { value: 0 }, split: { value: 0 }, bloom: { value: .5 }, ex: { value: 1 }, time: { value: 0 }, flash: { value: 0 }, sat: { value: 1 }, dark: { value: 0 }, asp: { value: 1 }, mo: { value: 1 }, gS: { value: new THREE.Color('#0b1a26') }, gH: { value: new THREE.Color('#fff3e2') }, gK: { value: new THREE.Vector2(1.08, 1) }, N: { value: 10 } });
    this.mirror = new THREE.PerspectiveCamera(); this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true; this.cubeCam = null; this.face = 0; this.plane = new THREE.Plane(new V(0, 1, 0)); this.normal = new V(0, 1, 0);
  }
  set(q) { this.Q = q; }
  size(w, h) {
    this.free(); const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, Q = this.Q; this.main = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: Q.msaa }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.lit = new THREE.WebGLRenderTarget(w, h, o); this.mips = []; this.ups = []; let a = w, b = h;
    for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, o)); if (i < 5) this.ups.push(new THREE.WebGLRenderTarget(a, b, o)); } const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1); this.a0 = new THREE.WebGLRenderTarget(hw, hh, o); this.a1 = new THREE.WebGLRenderTarget(hw, hh, o);
    if (Q.refl) { this.ref = new THREE.WebGLRenderTarget(Math.max(4, Math.round(w * Q.refl)), Math.max(4, Math.round(h * Q.refl)), { ...o, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); SG.refl.value = this.ref.texture; } else { SG.refl.value = this.white; SG.reflK.value = 0; }
    if (Q.cube && (!this.cube || this.cube.width !== Q.cube)) { this.cube?.dispose(); this.cube = new THREE.WebGLCubeRenderTarget(Q.cube, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cubeCam = new THREE.CubeCamera(.6, 900, this.cube); this.cubeCam.coordinateSystem = null; this.face = 0; this.cubeN = 0; } liveEnv.map.value = this.cube?.texture || (this.blank ||= new THREE.CubeTexture()); if (!Q.cube) liveEnv.k.value = 0;
    this.fin.uniforms.asp.value = w / h; this.w = w; this.h = h; this.first = true;
  }
  free() { for (const t of [this.main, this.lit, this.a0, this.a1, this.ref, ...(this.mips || []), ...(this.ups || [])]) { t?.depthTexture?.dispose(); t?.dispose(); } this.ref = null; }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  // Planar mirror through the road under the car, clipped at the road surface.
  reflect(scene, camera, point, normal, hide) {
    const vc = this.mirror, n = this.normal.lerp(normal, .25).normalize(), cp = new V().setFromMatrixPosition(camera.matrixWorld), view = point.clone().sub(cp); if (view.dot(n) > 0) { SG.reflK.value = 0; return; } view.reflect(n).negate().add(point); const rm = new THREE.Matrix4().extractRotation(camera.matrixWorld), look = new V(0, 0, -1).applyMatrix4(rm).add(cp), tg = point.clone().sub(look).reflect(n).negate().add(point);
    vc.position.copy(view); vc.up.set(0, 1, 0).applyMatrix4(rm).reflect(n); vc.lookAt(tg); vc.near = camera.near; vc.far = 1500; vc.updateMatrixWorld(); vc.projectionMatrix.copy(camera.projectionMatrix);
    SG.reflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    const pl = this.plane.setFromNormalAndCoplanarPoint(n, point).applyMatrix4(vc.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = vc.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); c.multiplyScalar(2 / c.dot(q)); P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w; vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
    const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); this.r.setRenderTarget(this.ref); this.r.render(scene, vc); hide.forEach((o, i) => o.visible = vis[i]); SG.reflK.value = 1;
  }
  // One face of the car's own reflection cube per frame.
  env(scene, pos, hide) {
    const c = this.cubeCam, r = this.r; if (c.coordinateSystem !== r.coordinateSystem) { c.coordinateSystem = r.coordinateSystem; c.updateCoordinateSystem(); } c.position.copy(pos); c.updateMatrixWorld(true); const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const n = this.cubeN < 6 ? 6 : 1; for (let i = 0; i < n; i++) { r.setRenderTarget(this.cube, this.face); r.render(scene, c.children[this.face]); this.face = (this.face + 1) % 6; this.cubeN++; } hide.forEach((o, i) => o.visible = vis[i]); liveEnv.k.value = this.cubeN >= 6 ? 1 : 0;
  }
  // o: { world, car, hideRefl, hideEnv, road:{point,normal} } - all optional, for the garage.
  render(scene, camera, t, o = {}) {
    const r = this.r, k = this.k, Q = this.Q, W = o.world; camera.updateMatrixWorld(); const sm = r.shadowMap; let done = false; const once = () => { if (!done) { done = true; sm.autoUpdate = false; } }; sm.autoUpdate = true;
    if (Q.cube && o.car && W) { this.env(scene, o.car, o.hideEnv); once(); } else liveEnv.k.value = 0;
    if (Q.refl && o.road && W?.T.wet) { this.reflect(scene, camera, o.road.point, o.road.normal, o.hideRefl); once(); } else SG.reflK.value = 0;
    r.setRenderTarget(this.main); r.render(scene, camera); sm.autoUpdate = false;
    this.iP.value.copy(camera.projectionMatrixInverse); this.iV.value.copy(camera.matrixWorld); const dT = this.main.depthTexture, eye = camera.position, sun = W?.sun, useA = Q.ao > 0 || Q.shaft > 0; let src = this.main;
    if (useA) { const u = this.ao.uniforms, sh = Q.shaft && sun?.castShadow && sun.shadow.map; u.dT.value = dT; u.P.value.copy(camera.projectionMatrix); u.px.value.set(1 / this.w, 1 / this.h); u.eye.value.copy(eye); u.t.value = t % 10; u.AO.value = Q.ao; u.SH.value = sh ? Q.shaft : 0; if (sh) { u.sT.value = sun.shadow.map.texture; u.sM.value.copy(sun.shadow.matrix); u.shR.value = W.shadowHalf * 1.25; } this.pass(this.ao, this.a0); const b = this.bl.uniforms; b.t.value = this.a0.texture; b.p.value.set(1 / this.a0.width, 0); this.pass(this.bl, this.a1); b.t.value = this.a1.texture; b.p.value.set(0, 1 / this.a0.height); this.pass(this.bl, this.a0); }
    if (W) { const u = this.air.uniforms; u.dT.value = dT; u.cT.value = this.main.texture; u.aT.value = this.a0.texture; u.low.value = W.skyObj.low.texture; u.eye.value.copy(eye); u.fog.value.set(...W.T.fog); u.useA.value = useA ? 1 : 0; u.shR.value = W.shadowHalf; this.pass(this.air, this.lit); src = this.lit; }
    const lit = src, D = this.down.uniforms, U = this.up.uniforms; this.mips.forEach((m, i) => { D.t.value = src.texture; D.p.value.set(1 / src.width, 1 / src.height); D.th.value = i ? 0 : 1.5 / k.exposure; this.pass(this.down, m); src = m; }); for (let i = 4; i >= 0; i--) { U.t.value = src.texture; U.b.value = this.mips[i].texture; U.p.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.ups[i]); src = this.ups[i]; }
    const F = this.fin.uniforms, g = W?.T.grade; this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (this.first) this.prev.copy(this.vp); F.dT.value = dT; F.t.value = lit.texture; F.b.value = src.texture; F.blur.value = k.blur; F.split.value = k.split; F.bloom.value = k.bloom; F.ex.value = k.exposure; F.time.value = t % 100; F.flash.value = k.flash; F.sat.value = k.sat; F.dark.value = k.dark; F.N.value = Q.blur; F.mo.value = this.first || !W ? 0 : k.motion; this.first = false; if (g) { F.gS.value.set(g[0]); F.gH.value.set(g[1]); F.gK.value.set(g[2], g[3]); } this.boxes.forEach((b, i) => F.bV.value[i].set(b.v.x, b.v.y, b.v.z, b.on)); this.pass(this.fin, null); this.prev.copy(this.vp); sm.autoUpdate = true;
  }
}
