// Tileable PBR surfaces, computed once on the GPU. Each has a colour map (stored as
// square root for precision, height in alpha) and a data map: normal xy, roughness, occlusion.
import * as THREE from 'three';
const NOISE = `
float hs(vec2 p){p=fract(p*vec2(123.34,456.21)+.137);p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){return vec2(hs(p),hs(p+17.3));}
float pn(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec2 a=mod(i,per),b=mod(i+1.,per);return mix(mix(hs(a),hs(vec2(b.x,a.y)),f.x),mix(hs(vec2(a.x,b.y)),hs(b),f.x),f.y);}
float pf(vec2 u,float per,int o){float s=0.,a=.5,n=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*pn(u*per,per);n+=a;a*=.5;per*=2.;u+=.0;}return s/n;}
vec3 wo(vec2 u,float per){vec2 p=u*per,i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per),o=h2(c)*.86+.07;float d=length(g+o-f);if(d<a){b=a;a=d;id=hs(c+5.);}else if(d<b)b=d;}return vec3(a,b,id);}
`;
const SURF = {
  asphalt: `float H(vec2 u){vec3 a=wo(u,88.),b=wo(u+.31,47.);float s=smoothstep(.62,.1,a.x)*(.55+.45*a.z),t=smoothstep(.5,.12,b.x)*step(.45,b.z);float cr=smoothstep(.03,.0,abs(pf(u,4.,5)-.5))*smoothstep(.5,.62,pf(u+.4,3.,3));return s*.5+t*.55+pf(u,120.,2)*.18-cr*.9;}
void S(vec2 u,out vec3 c,out float r){vec3 a=wo(u,88.),b=wo(u+.31,47.);float m=pf(u,5.,5),t=smoothstep(.5,.12,b.x)*step(.45,b.z);vec3 st=mix(vec3(.072,.071,.072),vec3(.155,.148,.14),a.z*a.z);c=mix(vec3(.034,.034,.036),st,smoothstep(.62,.2,a.x));c=mix(c,mix(vec3(.12,.12,.125),vec3(.25,.235,.215),b.z),t*.75);c*=.72+.6*m;float cr=smoothstep(.03,.0,abs(pf(u,4.,5)-.5))*smoothstep(.5,.62,pf(u+.4,3.,3));c*=1.-.65*cr;r=.86-.12*t+.1*(m-.5);}`,
  concrete: `float H(vec2 u){vec3 a=wo(u,34.);float p=smoothstep(.2,.05,a.x)*step(.72,a.z);return pf(u,6.,7)*.7+pf(u,90.,3)*.16-p*.75;}
void S(vec2 u,out vec3 c,out float r){float m=pf(u,3.,6),n=pf(u+.5,14.,4),k=pf(vec2(u.x,u.y*.25)*1.,8.,4);vec3 a=wo(u,34.);float p=smoothstep(.2,.05,a.x)*step(.72,a.z);c=mix(vec3(.27,.262,.25),vec3(.5,.485,.46),m);c*=.8+.34*n;c=mix(c,vec3(.2,.17,.14),smoothstep(.56,.8,k)*.45);c*=1.-.6*p;r=.84+.1*(n-.5);}`,
  rock: `float rg(vec2 u,float p){float s=0.,a=.5;for(int i=0;i<6;i++){float n=1.-abs(2.*pn(u*p,p)-1.);s+=a*n*n;a*=.52;p*=2.;}return s;}
vec2 wr(vec2 u){return u+vec2(pf(u,5.,4),pf(u+.37,5.,4))*.16;}
float H(vec2 u){vec2 w=wr(u);vec3 a=wo(w,6.);return rg(w,3.)*.85+smoothstep(.0,.1,a.y-a.x)*.16*a.z+pf(w,18.,5)*.35+rg(u+.3,11.)*.22;}
void S(vec2 u,out vec3 c,out float r){float h=H(u),m=pf(u,4.,5),n=pf(u+.2,22.,4);c=mix(vec3(.09,.08,.072),vec3(.4,.365,.32),smoothstep(.45,1.45,h));c*=.7+.6*n;c=mix(c,vec3(.27,.2,.13),smoothstep(.5,.75,m)*.4);c=mix(c,vec3(.14,.15,.08),smoothstep(.62,.8,pf(u+.7,9.,4))*.4);r=.9;}`,
  grass: `float bl(vec2 u,float p){float s=0.;for(int i=0;i<4;i++){float k=float(i);vec2 q=u*vec2(p*2.,p*.5)+vec2(k*3.,k*5.);q.x+=floor(mod(k,2.))*u.y*p*2.*(mod(k,4.)>1.?-1.:1.);s=max(s,pn(q,p*2.)*(1.-k*.12));}return s;}
float H(vec2 u){return bl(u,48.)*.8+pf(u,24.,4)*.5+pf(u,5.,3)*.3;}
void S(vec2 u,out vec3 c,out float r){float b=bl(u,48.),m=pf(u,4.,5),n=pf(u+.3,16.,3);c=mix(vec3(.045,.055,.016),vec3(.17,.2,.06),b*b*1.25);c=mix(c,vec3(.3,.25,.11)*(.45+b*.8),smoothstep(.44,.72,m)*.7);c=mix(c,vec3(.12,.085,.05),smoothstep(.62,.76,n)*.7);r=.92;}`,
  sand: `float H(vec2 u){vec3 a=wo(u,52.),b=wo(u+.4,17.);return smoothstep(.55,.1,a.x)*a.z*.5+smoothstep(.45,.08,b.x)*step(.62,b.z)*.95+pf(u,10.,6)*.5;}
void S(vec2 u,out vec3 c,out float r){vec3 a=wo(u,52.),b=wo(u+.4,17.);float m=pf(u,4.,6);c=mix(vec3(.3,.235,.16),vec3(.5,.41,.29),m);c=mix(c,mix(vec3(.26,.23,.2),vec3(.56,.5,.42),a.z),smoothstep(.5,.2,a.x)*.6);c=mix(c,mix(vec3(.24,.22,.2),vec3(.5,.46,.4),fract(b.z*7.)),smoothstep(.45,.3,b.x)*step(.62,b.z));r=.9;}`,
  snow: `float H(vec2 u){return pf(u,4.,7)*.9+pf(u,64.,2)*.08;}
void S(vec2 u,out vec3 c,out float r){float m=pf(u,5.,5);c=mix(vec3(.74,.79,.88),vec3(.93,.95,.98),m);r=.62+.2*pf(u,70.,2);}`
};
let done;
export function bake(renderer, size = 1024) {
  if (done) return done; const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; sc.add(q); const out = {}, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const rt = n => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); t.texture.anisotropy = aniso; return t; };
  const run = (fs, n) => { const t = rt(n); q.material = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;\n' + NOISE + fs, depthTest: false }); renderer.setRenderTarget(t); renderer.render(sc, cam); q.material.dispose(); return t.texture; };
  for (const [k, f] of Object.entries(SURF)) { const amp = { asphalt: 1.5, concrete: 2.2, rock: 5.5, grass: 3, sand: 2.6, snow: 3 }[k];
    out[k] = run(f + 'void main(){vec3 c;float r;S(v,c,r);gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),clamp(H(v)*.6,0.,1.));}', size);
    out[k + 'N'] = run(f + `void main(){float e=1./${size}.;float h=H(v),x=H(v+vec2(e,0.)),y=H(v+vec2(0.,e));vec2 n=vec2(h-x,h-y)*${amp.toFixed(2)}*${(size / 512).toFixed(2)}*1.6;n/=sqrt(1.+dot(n,n));vec3 c;float r;S(v,c,r);float ao=clamp(.45+h*.75,0.,1.);gl_FragColor=vec4(n*.5+.5,r,ao);}`, size); }
  // Smooth noise used to break up repetition and to place puddles.
  out.macro = run('void main(){gl_FragColor=vec4(pf(v,4.,6),pf(v+.33,8.,5),pf(v+.71,3.,7),pf(v+.13,32.,3));}', 512); renderer.setRenderTarget(null); return done = out;
}
// Foliage cards: alpha-tested sprays of needles and leaves.
export function leafCard(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; x.lineCap = 'round';
  const tone = (h, a, l) => `hsl(${h + R() * 14 - 7},${a}%,${l + R() * 9 - 4}%)`;
  if (kind === 'pine') { x.strokeStyle = '#3a2a1c'; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 254); x.quadraticCurveTo(134, 130, 128, 14); x.stroke(); for (let b = 0; b < 15; b++) { const y = 240 - b * 15.5, len = 112 * (1 - b / 17); for (const d of [-1, 1]) { const ex = 128 + d * len, ey = y - len * .42; x.strokeStyle = '#3a2a1c'; x.lineWidth = 2; x.beginPath(); x.moveTo(128, y); x.lineTo(ex, ey); x.stroke(); for (let i = 0; i < 34; i++) { const t = i / 34, px = 128 + d * len * t, py = y - len * .42 * t; for (const u of [-1, 1]) { const a = Math.atan2(-.42, d) + u * (.7 + R() * .3), l = 9 + R() * 8; x.strokeStyle = tone(112, 32, 17 + t * 9); x.lineWidth = 1.7; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } } } } }
  else if (kind === 'palm') { x.strokeStyle = '#8c8a4a'; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 256); x.lineTo(128, 6); x.stroke(); for (let i = 0; i < 74; i++) { const y = 250 - i * 3.3, w = 118 * Math.sin(Math.PI * Math.min(1, .16 + (i / 74) * .84)); for (const d of [-1, 1]) { x.strokeStyle = tone(82, 42, 25 + (i % 3) * 3); x.lineWidth = 2.7; x.beginPath(); x.moveTo(128, y); x.quadraticCurveTo(128 + d * w * .6, y - 13, 128 + d * w, y - 30 + R() * 8); x.stroke(); } } }
  else if (kind === 'grass') { for (let i = 0; i < 120; i++) { const b = 20 + R() * 216, h = 90 + R() * 150, l = (R() - .5) * 90; x.fillStyle = tone(R() < .35 ? 48 : 74, 36, 24 + R() * 14); x.beginPath(); x.moveTo(b - 3, 256); x.quadraticCurveTo(b + l * .3 - 2, 256 - h * .6, b + l, 256 - h); x.quadraticCurveTo(b + l * .3 + 3, 256 - h * .55, b + 4, 256); x.fill(); } }
  else { for (let i = 0; i < 420; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 112, px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r, q = R() * 6.28, l = 9 + R() * 8, sh = 15 + (1 - r / 112) * -4 + R() * 14; x.fillStyle = `hsl(${(kind === 'olive' ? 74 : 92) + R() * 18 - 9},${kind === 'olive' ? 24 : 36}%,${sh + 5}%)`; x.save(); x.translate(px, py); x.rotate(q); x.beginPath(); x.ellipse(0, 0, l, l * .4, 0, 0, 6.3); x.fill(); x.restore(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
