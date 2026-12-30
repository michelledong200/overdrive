import {Track} from '../js/track.js'; import {TRACKS,CARS,stats,DIFFICULTY} from '../js/data.js'; import {Race} from '../js/race.js'; import {kmh} from '../js/util.js';
const N=+(process.argv[2]||3), dt=1/90;
for(const [ti,d] of TRACKS.entries()){const t=new Track(d);
 for(const di of [0,1,2]){let ranks=[],ev={},spread=[],times=[],wins={},ms=0,steps=0,tops=[],nan=0,ov=0;
  for(let s=0;s<N;s++){const ci=Math.min(5,ti+di);const r=new Race(t,{difficulty:di,seed:s*31+1,autopilot:true,autoSkill:[.5,.68,.88][di],player:{spec:stats(CARS[ci],{top:di,acc:di,grip:di,nitro:di}),model:ci}});
   r.on((e,c)=>{const k=(c.isPlayer?'P:':'')+e;ev[k]=(ev[k]||0)+1});r.running=true;const t0=performance.now();let pr=null;
   while(r.time<300&&r.finishers<8){r.update(dt);steps++;for(const c of r.cars)if(!isFinite(c.x+c.y+c.v+c.phi))nan++;const o=r.order.map(c=>c.id).join();if(pr&&o!==pr)ov++;pr=o}
   ms+=performance.now()-t0;ranks.push(r.player.finished?r.player.place_:'X');times.push(r.player.finished|0);tops.push(kmh(r.player.stat.top));const f=r.cars.map(c=>c.finished||999).sort((a,b)=>a-b);spread.push((f[7]-f[0])|0);const w=r.order[0].name;wins[w]=(wins[w]||0)+1}
  console.log(d.id,DIFFICULTY[di].name,'rank',ranks.join(),'time',times.join(),'spread',spread.join(),'top',tops.join(),'orderchanges',ov/N|0,'ms/step',(ms/steps).toFixed(3),'nan',nan,JSON.stringify(wins));
  const g=k=>((ev[k]||0)/N).toFixed(0);console.log('    all per race: ',['nitro','drift','wreck','ko','spin','cut','scrape','bump','smash','launch','can','respawn'].map(k=>k+' '+g(k)+'/'+g('P:'+k)).join(', '))
 }}
