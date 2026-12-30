// Shader additions for three's physical material: detail from the baked surfaces,
// the road, terrain, building fronts and foliage.
import * as THREE from 'three';
export const G = { t: { value: 0 }, refl: { value: null }, reflM: { value: new THREE.Matrix4() }, reflK: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Color() }, eye: { value: new THREE.Vector3() } };
const TRI = `
void tri(sampler2D A,sampler2D N,vec3 p,vec3 n,float s,out vec3 c,out vec3 d,out vec3 g){vec3 w=pow(abs(n),vec3(5.));w/=dot(w,vec3(1.));vec4 ax=texture2D(A,p.zy*s),ay=texture2D(A,p.xz*s),az=texture2D(A,p.xy*s),nx=texture2D(N,p.zy*s),ny=texture2D(N,p.xz*s),nz=texture2D(N,p.xy*s);vec4 a=ax*w.x+ay*w.y+az*w.z;c=a.rgb*a.rgb;d=vec3(nx.zw*w.x+ny.zw*w.y+nz.zw*w.z,a.a);vec2 X=nx.xy*2.-1.,Y=ny.xy*2.-1.,Z=nz.xy*2.-1.;g=vec3(0.,X.y,X.x)*w.x+vec3(Y.x,0.,Y.y)*w.y+vec3(Z.x,Z.y,0.)*w.z;}
void top(sampler2D A,sampler2D N,vec2 p,out vec3 c,out vec3 d,out vec3 g){vec4 a=texture2D(A,p),n=texture2D(N,p);c=a.rgb*a.rgb;d=vec3(n.zw,a.a);vec2 q=n.xy*2.-1.;g=vec3(q.x,0.,q.y);}
float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
`;
// body() may change diffuseColor, roughnessFactor, metalnessFactor, totalEmissiveRadiance, nW (world-space bump) and sAO.
export function dress(m, key, { u = {}, pars = '', body = '', vert = '', lights = '' }) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uTime: G.t, uSun: G.sun, uSunC: G.sunC, uEye: G.eye });
    sh.vertexShader = 'uniform float uTime;varying vec3 vW,vL,vLn,vT;varying float vS;varying vec2 vU;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
mat4 iMx=mat4(1.);
#ifdef USE_INSTANCING
iMx=instanceMatrix;
#endif
vec3 isc=vec3(length(iMx[0].xyz),length(iMx[1].xyz),length(iMx[2].xyz));vL=position*isc;vLn=normal;vS=floor(fract(iMx[3].x*.137+iMx[3].z*.071)*90.)+.5;vT=normalize((modelMatrix*iMx*vec4(abs(normal.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.),0.)).xyz);
#ifdef HASUV
vU=uv;
#endif
` + vert).replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*iMx*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = 'uniform float uTime;uniform vec3 uSun,uSunC,uEye;varying vec3 vW,vL,vLn,vT;varying float vS;varying vec2 vU;\n' + TRI + pars + sh.fragmentShader.replace('#include <normal_fragment_maps>', `vec3 wn=inverseTransformDirection(normal,viewMatrix),nW=vec3(0.),tc,td,tg;float sAO=1.,vD=length(vViewPosition);vec3 vR=normalize(vW-cameraPosition);
${body}
normal=normalize(normal+(viewMatrix*vec4(nW,0.)).xyz);`).replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive;').replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + lights).replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=sAO;reflectedLight.indirectSpecular*=mix(1.,sAO,.8);');
  }; m.customProgramCacheKey = () => key; return m;
}
const tx = (T, ...k) => Object.fromEntries(k.flatMap(n => [['t_' + n, { value: T[n] }], ['t_' + n + 'N', { value: T[n + 'N'] }]])), decl = (...k) => 'uniform sampler2D ' + k.flatMap(n => ['t_' + n, 't_' + n + 'N']).join(',') + ',tM;\n';

// Adds real-surface detail to a plain or vertex-coloured material.
export function detail(m, T, tex, { scale = .3, k = 1, bump = 1, rough = 1, wet = 0 } = {}) {
  return dress(m, 'det' + tex + [scale, k, bump, rough, wet].join(), { u: { ...tx(T, tex), tM: { value: T.macro } }, pars: decl(tex), body: `tri(t_${tex},t_${tex}N,vW,wn,${scale.toFixed(3)},tc,td,tg);vec4 mq=texture2D(tM,vW.xz*.021+vW.y*.013);float lum=dot(tc,vec3(.33));vec3 rel=tc/max(.02,dot(texture2D(t_${tex},vec2(.5),9.).rgb,vec3(.33))*dot(texture2D(t_${tex},vec2(.5),9.).rgb,vec3(.33)));diffuseColor.rgb*=mix(vec3(1.),clamp(rel,0.,2.4),${k.toFixed(2)})*(.78+.44*mq.r);nW=tg*${bump.toFixed(2)};roughnessFactor=clamp(roughnessFactor*mix(1.,td.x*1.18,${rough.toFixed(2)}),.04,1.);sAO=mix(1.,td.y*1.25,.7);
float gy=smoothstep(.0,.9,wn.y);${wet ? `roughnessFactor=mix(roughnessFactor,.12,gy*${wet.toFixed(2)}*smoothstep(.35,.6,mq.g));diffuseColor.rgb*=1.-.35*${wet.toFixed(2)};` : ''}` });
}

// Tarmac: aggregate, repairs, worn paint, polished wheel tracks, damp and standing water.
export function roadMaterial(T, o) {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, envMapIntensity: 1 }); m.defines = { ...m.defines, HASUV: '' }; const line = new THREE.Color(o.line), edge = new THREE.Color(o.edge);
  return dress(m, 'road', { u: { ...tx(T, 'asphalt'), tM: { value: T.macro }, uRefl: G.refl, uReflM: G.reflM, uReflK: G.reflK, uR: { value: new THREE.Vector4(o.half, o.metres, o.wet, o.puddle) }, uLine: { value: line }, uEdge: { value: edge }, uTint: { value: new THREE.Color(o.tint) }, uCut: { value: o.cut ? 1 : 0 }, uKind: { value: o.kind || 0 } },
    pars: decl('asphalt') + 'uniform sampler2D uRefl;uniform mat4 uReflM;uniform float uReflK,uCut,uKind;uniform vec4 uR;uniform vec3 uLine,uEdge,uTint;float pudd,dampR;\nfloat ln(float x,float w,float f){return smoothstep(w+f,w-f,abs(x));}\n',
    body: `vec2 rm=vec2((vU.x-.5)*2.*uR.x,vU.y*uR.y);vec2 wp=vW.xz;top(t_asphalt,t_asphaltN,wp*.52,tc,td,tg);tg*=.42*smoothstep(90.,12.,vD);vec3 c2,d2,g2;top(t_asphalt,t_asphaltN,mat2(.8,-.6,.6,.8)*wp*.117,c2,d2,g2);vec4 a=texture2D(tM,wp*.0163),b=texture2D(tM,wp*.061+.3);float fx=fwidth(rm.x),fy=fwidth(rm.y);
vec3 col=tc*(.55+.9*sqrt(max(dot(c2,vec3(.33)),0.))*2.2)*uTint*1.75*(.72+.6*a.r);float rg=td.x;
float lw=uR.x*2./3.,lx=mod(rm.x+uR.x,lw)-lw*.5;float track=exp(-pow((abs(lx)-.82)/.3,2.));col*=1.-.26*track*(.5+b.r);rg-=.12*track;float oil=exp(-lx*lx*3.)*smoothstep(.45,.75,b.b);col*=1.-.3*oil;
vec2 pc=vec2(floor((rm.x+uR.x)/lw),floor(rm.y/21.));vec2 pf=vec2(lx/lw+.5,fract(rm.y/21.));float pr=step(.74,hh(pc+3.));vec2 pa=vec2(.12,.2+.3*hh(pc)),pb=vec2(.88,.6+.35*hh(pc+9.));vec2 e=max(vec2(fx/lw,fy/21.)*1.2,vec2(.003));vec2 q=smoothstep(pa-e,pa+e,pf)*(1.-smoothstep(pb-e,pb+e,pf));float pat=pr*q.x*q.y;col=mix(col,col*.62+.006,pat);vec2 sd=min(abs(pf-pa),abs(pf-pb))*vec2(lw,21.);float seam=pr*step(pa.x-.01,pf.x)*step(pf.x,pb.x+.01)*step(pa.y-.004,pf.y)*step(pf.y,pb.y+.004)*(1.-smoothstep(.03,.07+fx,min(sd.x,sd.y)));col*=1.-.55*seam;rg-=.3*seam;
if(uKind>.5){vec2 sl=vec2(abs(mod(rm.x+uR.x,uR.x)-uR.x*.5),abs(mod(rm.y,7.)-3.5));float j=max(smoothstep(uR.x*.5-.05-fx,uR.x*.5-.01,sl.x),smoothstep(3.45-fy,3.49,sl.y));col=mix(col,vec3(.02,.025,.03),j*.7);tg*=.6;}
float edgeD=uR.x-abs(rm.x);float grime=smoothstep(1.2,.0,edgeD);col=mix(col,vec3(.085,.075,.062),grime*.55*(.4+b.r));
float wear=.25+.75*smoothstep(.1,.34,td.z+.42*b.a+.2*a.g-.22);float fade=clamp(.09/max(fx,.001),0.,1.);float mk=0.;vec3 mc=uLine;
if(uCut>.5){float ed=ln(edgeD-.55,.1,fx);float ch=step(fract((rm.y+abs(rm.x)*.8)/18.),.075)*step(abs(rm.x),2.2);mk=max(ed,ch);mc=uEdge;}else{float ed=ln(edgeD-.72,.085,fx)+ln(edgeD-.98,.03,fx)*.0;float ds=smoothstep(0.,.012,fract(rm.y/12.)-.02)*(1.-smoothstep(.36,.372,fract(rm.y/12.)));float la=(ln(abs(rm.x)-uR.x/3.,.075,fx))*ds;mk=max(ed,la);mc=mix(uLine,uEdge,step(la,ed));}
mk*=wear*mix(1.,.8,fade);col=mix(col,mc*(.62+.3*td.z),mk);rg=mix(rg,.55,mk);
float rut=track*.05+.05*smoothstep(3.,.4,edgeD);pudd=uR.z*smoothstep(uR.w,uR.w+.055,a.b*.62+b.b*.38+rut-.02*td.z)*(1.-mk*.3);dampR=uR.z*(.62+.38*smoothstep(.3,.6,a.g));
col*=mix(1.,.5,dampR);rg=mix(rg,mix(.46,.27,smoothstep(.35,.65,b.g)),dampR);col*=mix(1.,.62,pudd);rg=mix(rg,.035,pudd);
vec2 rp=wp*1.7;vec2 rip=vec2(sin(rp.x*3.1+uTime*2.1+sin(rp.y*2.3)),cos(rp.y*2.9-uTime*1.8+sin(rp.x*2.7)))*.006;nW=mix(tg*mix(1.,.55,dampR)+g2*.16,vec3(rip.x,0.,rip.y),pudd);sAO=mix(td.y*1.3,1.,max(pudd,.3));sAO=min(sAO,1.);
diffuseColor.rgb=col;roughnessFactor=clamp(rg,.03,1.);`,
    lights: `vec4 rp4=uReflM*vec4(vW,1.);vec2 ru=rp4.xy/rp4.w;vec3 vn=inverseTransformDirection(normal,viewMatrix);ru+=(vn.xz-wn.xz)*.055;float rl=clamp((material.roughness-.03)*9.,0.,5.5);float rk=uReflK*smoothstep(.62,.2,material.roughness)*smoothstep(260.,90.,vD)*step(0.,ru.x)*step(ru.x,1.)*step(ru.y,1.);vec3 rf=textureLod(uRefl,ru,rl).rgb;if(rl>1.)rf=(rf+textureLod(uRefl,ru+vec2(0.,.012*rl),rl).rgb+textureLod(uRefl,ru-vec2(0.,.012*rl),rl).rgb)/3.;radiance=mix(radiance,rf,rk);` });
}

export function terrainMaterial(T, id) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 }), main = { veyra: 'sand', skarn: 'snow', halden: 'concrete' }[id];
  const rules = { veyra: 'float sn=0.,sa=1.-smoothstep(2.5,7.5,vW.y+mm.r*5.);sa=max(sa,smoothstep(.62,.78,mm.g)*.55);', skarn: 'float sa=smoothstep(105.,165.,vW.y+(mm.r-.5)*90.)*smoothstep(.5,.72,wn.y);sa=max(sa,.55*smoothstep(.6,.72,mm.b)*smoothstep(70.,110.,vW.y));', halden: 'float sa=1.;' }[id];
  return dress(m, 'ter' + id, { u: { ...tx(T, 'grass', 'rock', main), tM: { value: T.macro } }, pars: decl('grass', 'rock', main), body: `vec4 mm=texture2D(tM,vW.xz*.0041),m2=texture2D(tM,vW.xz*.027);${rules}
top(t_grass,t_grassN,vW.xz*.31,tc,td,tg);float fd=smoothstep(18.,110.,vD);vec3 gm=textureLod(t_grass,vec2(.5),9.).rgb;tc=mix(tc,gm*gm*1.15,fd);vec3 cc=tc*mix(vec3(.72,.86,.55),vec3(1.6,1.3,.85),smoothstep(.3,.7,mm.g))*(.45+1.1*m2.r)*(.6+.8*texture2D(tM,vW.xz*.13).g),dd=td,gg=tg*(1.-fd);
top(t_${main},t_${main}N,vW.xz*.19,tc,td,tg);float bl=clamp((sa-.5)*3.+.5+(td.z-dd.z)*.6,0.,1.);cc=mix(cc,tc,bl);dd=mix(dd,td,bl);gg=mix(gg,tg,bl);
vec3 rc,rd,rg;tri(t_rock,t_rockN,vW,wn,.11,rc,rd,rg);vec3 r2,d2,g2;tri(t_rock,t_rockN,vW.yzx*.93+vW*.2,wn,.013,r2,d2,g2);float fr=smoothstep(30.,220.,vD);vec3 rm=textureLod(t_rock,vec2(.5),9.).rgb;rc=mix(rc,rm*rm,fr);rg*=1.-fr*.8;float rk=${id === 'halden' ? '0.' : `smoothstep(.86,.66,wn.y+(m2.b-.5)*.22-(rd.z-.4)*.12)`};rc*=${id === 'veyra' ? 'vec3(1.25,1.,.72)' : 'vec3(1.)'}*(.5+r2.g*2.6)*(.7+.6*m2.g);cc=mix(cc,rc,rk);dd=mix(dd,rd,rk);gg=mix(gg,rg+g2*1.3,rk);
diffuseColor.rgb=cc;roughnessFactor=clamp(dd.x,.3,1.);sAO=clamp(dd.y*1.3,.2,1.);nW=gg*(1.-.5*smoothstep(60.,400.,vD));` });
}

// Building fronts. Each lit window looks into a room traced in the shader.
export function facadeMaterial(T, o) {
  return dress(new THREE.MeshStandardMaterial({ roughness: .8 }), 'fac', { u: { ...tx(T, 'concrete'), tM: { value: T.macro }, uOn: { value: o.on }, uPow: { value: o.power } }, pars: decl('concrete') + 'uniform float uOn,uPow;\n', vert: 'vL=position*isc;',
    body: `vec2 fp=vec2(dot(vL,abs(vLn.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.)),vL.y);float wall=step(abs(vLn.y),.5);tri(t_concrete,t_concreteN,vW,wn,.16,tc,td,tg);float vq=floor(vS),st=hh(vec2(vq,3.));vec3 base=diffuseColor.rgb*tc*3.1;nW=tg*.8;float rr=td.x;sAO=min(1.,td.y*1.25);
if(st>.55&&wall>.5){vec2 bq=fp/vec2(.42,.14);bq.x+=.5*floor(mod(bq.y,2.));vec2 bf=abs(fract(bq)-.5),bw=fwidth(bq);float mo=max(smoothstep(.46-bw.x,.48,bf.x),smoothstep(.40-bw.y,.45,bf.y));float bk=1.-smoothstep(.35,1.,max(bw.x,bw.y));base*=mix(vec3(1.05,.72,.58)*(.75+.5*hh(floor(bq))),vec3(1.1),mo*bk+.12*(1.-bk));}
base*=mix(.62,1.,smoothstep(0.,14.,vL.y))*(1.-.35*smoothstep(.55,.8,texture2D(tM,vec2(fp.x*.05+vq*.13,fp.y*.006)).r));
vec2 cell=vec2(2.5+st*1.1,3.3);bool shop=vL.y<4.9;if(shop){cell=vec2(5.4,4.9);}vec2 g=fp/cell;vec2 id=floor(g),f=fract(g),fw=max(fwidth(g),vec2(1e-4));vec2 lo=shop?vec2(.06,.06):vec2(.17,.2),hi=shop?vec2(.94,.74):vec2(.83,.86);vec2 wa=smoothstep(lo-fw,lo+fw,f)*(1.-smoothstep(hi-fw,hi+fw,f));float win=wa.x*wa.y*wall;float farW=smoothstep(.3,.9,max(fw.x,fw.y));win=mix(win,.43*wall,farW);
vec2 fr=vec2(.045)/cell;float fram=win*(1.-smoothstep(fr.x-fw.x,fr.x+fw.x,min(f.x-lo.x,hi.x-f.x))*smoothstep(fr.y-fw.y,fr.y+fw.y,min(f.y-lo.y,hi.y-f.y)));fram=max(fram,win*(1.-smoothstep(fr.x*.6,fr.x*.6+fw.x,abs(f.x-.5))));fram*=1.-farW;
float h1=hh(id+vq*7.),h2=hh(id.yx+vq*3.+11.),on=step(1.-uOn*(shop?2.2:1.),h1);vec3 warm=mix(vec3(1.,.62,.3),vec3(1.,.86,.66),h2);if(h2>.86)warm=vec3(.62,.82,1.);
vec3 em=vec3(0.);if(win>.01){vec3 N=wn,rd=vec3(dot(vR,vT),vR.y,max(-dot(vR,N),.05));vec3 sz=vec3(cell,shop?7.:4.6),p=vec3(f*cell,0.);vec3 tt=(step(0.,rd)*sz-p)/(rd+vec3(1e-4)*sign(rd));float tm=min(tt.x,min(tt.y,tt.z));vec3 hp=p+rd*tm;vec3 rc=mix(vec3(.55,.5,.43),vec3(.4,.46,.5),h2)*(.6+.6*hh(id+31.));if(tm==tt.y)rc=rd.y>0.?vec3(.85):vec3(.2,.14,.1);else if(tm==tt.z){vec2 bx=hp.xy/sz.xy;float pic=step(.25,bx.x)*step(bx.x,.55+.3*h2)*step(.32,bx.y)*step(bx.y,.68);rc=mix(rc,vec3(hh(id+1.),hh(id+2.),hh(id+4.))*.7,pic*.8);if(shop)rc*=.5+1.3*hh(floor(hp.xy*vec2(1.6,2.2))+id*9.);}float lg=1.4/(1.+dot(hp-vec3(sz.xy*vec2(.5,.95),sz.z*.5),hp-vec3(sz.xy*vec2(.5,.95),sz.z*.5))*.14);float cur=step(fract(h1*13.),.42)*step(1.-fract(h1*29.)*.62,f.y);rc=mix(rc*lg,vec3(.5)*(.7+.3*sin(f.x*cell.x*26.)),cur);em=rc*warm*on*uPow*(shop?1.7:1.)*(.35+.9*fract(h1*7.));em=mix(em,warm*uOn*.42*uPow,farW);base=mix(base,mix(rc*.05*(1.-on),vec3(.07),fram),win);rr=mix(rr,mix(.05+.05*h2,.4,fram),win);nW*=1.-win;nW+=win*vec3(h2-.5,h1-.5,fract(h1*5.)-.5)*.012;sAO=mix(sAO,1.,win);em*=(1.-fram)*win;}
float sh=smoothstep(.12,.0,f.y-hi.y)*step(hi.y,f.y)*wall;base*=1.-.0*sh;if(shop&&f.y>.76&&wall>.5){float sg=step(.42,hh(vec2(id.x,vq)));vec3 sc=.5+.5*cos(6.28*(hh(vec2(id.x+4.,vq))+vec3(0.,.33,.6)));float lt=step(.35,hh(floor(vec2(f.x*26.,id.x))))*smoothstep(.82,.84,f.y)*(1.-smoothstep(.92,.94,f.y))*step(.18,f.x)*step(f.x,.82);em+=sc*sg*(.12+lt*2.4)*step(f.y,.97)*(1.-farW);}
diffuseColor.rgb=base;roughnessFactor=clamp(rr,.04,1.);totalEmissiveRadiance+=em;` });
}

// Leaf cards: soft normals, light through the leaf, and wind.
export function leafMaterial(map, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: o.cut ?? .42, side: THREE.DoubleSide, vertexColors: true, roughness: .78, envMapIntensity: .75 }); m.alphaToCoverage = !!o.a2c;
  return dress(m, 'leaf' + (o.wind ?? 1), { vert: `float wd=${(o.wind ?? 1).toFixed(2)};vec3 ip=(iMx*vec4(position,1.)).xyz;float sw=max(position.y,0.);transformed.x+=wd*(sin(uTime*1.7+ip.x*.13+ip.z*.17)*.012*sw+sin(uTime*5.3+ip.x*1.9+ip.y*2.3)*.022);transformed.z+=wd*cos(uTime*1.3+ip.z*.15)*.01*sw;`, body: `normal=normalize(vNormal);float tl=pow(clamp(dot(vR,uSun)*.5+.5,0.,1.),4.);totalEmissiveRadiance+=diffuseColor.rgb*uSunC*tl*.16;sAO=mix(.45,1.,smoothstep(-.2,.6,wn.y));` });
}
