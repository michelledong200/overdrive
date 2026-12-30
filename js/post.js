// Frame pipeline: HDR scene -> bloom -> composite with radial speed blur,
// colour split, grade, vignette and tone mapping, all in one final pass.
import * as THREE from 'three';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad); this.k = { blur: 0, split: 0, bloom: .5, exposure: 1, flash: 0, sat: 1, dark: 0, tint: new THREE.Color(1, 1, 1), center: new THREE.Vector2(.5, .5) };
    const M = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 v;' + f, uniforms: u, depthTest: false, depthWrite: false }), t = { value: null }, p = { value: new THREE.Vector2() };
    this.down = M('uniform sampler2D t;uniform vec2 p;uniform float th;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v+vec2(-p.x,p.y)).rgb;c/=8.;c=min(c,vec3(24.));if(th>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(th*.8,th*2.2,l);}gl_FragColor=vec4(c,1.);}', { t, p, th: { value: 0 } });
    this.up = M('uniform sampler2D t,b;uniform vec2 p;void main(){vec3 c=vec3(0.);c+=texture2D(t,v+p*vec2(-1,0)*2.).rgb+texture2D(t,v+p*vec2(1,0)*2.).rgb+texture2D(t,v+p*vec2(0,1)*2.).rgb+texture2D(t,v+p*vec2(0,-1)*2.).rgb;c+=2.*(texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+p*vec2(1,-1)).rgb+texture2D(t,v+p*vec2(-1,1)).rgb);gl_FragColor=vec4(c/12.+texture2D(b,v).rgb,1.);}', { t: { value: null }, b: { value: null }, p: { value: new THREE.Vector2() } });
    this.fin = M(`uniform sampler2D t,b;uniform float blur,split,bloom,ex,time,flash,sat,dark,asp;uniform vec2 c;uniform vec3 tint;uniform int N;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 d=v-c;float r=length(d*vec2(asp,1.));float m=smoothstep(.16,.95,r);vec3 col=vec3(0.);
if(blur>.002){float j=h(v*917.+time);float s=blur*m;for(int i=0;i<16;i++){if(i>=N)break;float k=(float(i)+j)/float(N)*s;vec2 q=v-d*k;float e=(float(i)+.5)/float(N)*2.-1.;col+=texture2D(t,q).rgb*vec3(1.+split*e,1.,1.-split*e);}col/=float(N);}else col=texture2D(t,v).rgb;
col+=texture2D(b,v).rgb*bloom*.22;col*=ex;col=mix(vec3(dot(col,vec3(.25,.65,.1))),col,sat)*tint;col=aces(col);col=mix(col,col*col*(3.-2.*col),.22);col*=1.-.34*smoothstep(.45,1.15,r);col=mix(col,vec3(1.),flash);col*=1.-dark;
col=mix(col*12.92,1.055*pow(max(col,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,col));col+=(h(v*731.+time)-.5)*.014;gl_FragColor=vec4(col,1.);}`, { t: { value: null }, b: { value: null }, blur: { value: 0 }, split: { value: 0 }, bloom: { value: .5 }, ex: { value: 1 }, time: { value: 0 }, flash: { value: 0 }, sat: { value: 1 }, dark: { value: 0 }, asp: { value: 1 }, c: { value: this.k.center }, tint: { value: this.k.tint }, N: { value: 10 } });
  }
  size(w, h, samples) {
    this.dispose(); const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; this.main = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples }); this.mips = []; this.ups = []; let a = w, b = h;
    for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, o)); if (i < 4) this.ups.push(new THREE.WebGLRenderTarget(a, b, o)); } this.fin.uniforms.asp.value = w / h; this.w = w; this.h = h;
  }
  dispose() { this.main?.dispose(); this.mips?.forEach(m => m.dispose()); this.ups?.forEach(m => m.dispose()); }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, camera, t, low) {
    const r = this.r, k = this.k; r.setRenderTarget(this.main); r.render(scene, camera); const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; let src = this.main; const D = this.down.uniforms, U = this.up.uniforms;
    this.mips.forEach((m, i) => { D.t.value = src.texture; D.p.value.set(1 / src.width, 1 / src.height); D.th.value = i ? 0 : 1.05; this.pass(this.down, m); src = m; });
    for (let i = 3; i >= 0; i--) { U.t.value = src.texture; U.b.value = this.mips[i].texture; U.p.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.ups[i]); src = this.ups[i]; }
    const F = this.fin.uniforms; F.t.value = this.main.texture; F.b.value = src.texture; F.blur.value = k.blur; F.split.value = k.split; F.bloom.value = k.bloom; F.ex.value = k.exposure; F.time.value = t % 7; F.flash.value = k.flash; F.sat.value = k.sat; F.dark.value = k.dark; F.N.value = low ? 6 : 12; this.pass(this.fin, null); r.shadowMap.autoUpdate = sh;
  }
}
