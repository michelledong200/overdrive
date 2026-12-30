// A human-like tester: digital keys, 200 ms reactions, imperfect lane choice, mashes nitro.
import {Track} from '../js/track.js'; import {TRACKS,CARS,stats,DIFFICULTY} from '../js/data.js'; import {Race} from '../js/race.js'; import {wrapAngle,clamp,rng} from '../js/util.js';
const N=+(process.argv[2]||8),dt=1/90; const plan=[[0,0,0,0],[0,1,1,2],[0,2,3,3],[1,0,1,1],[1,1,2,3],[1,2,4,3],[2,0,2,1],[2,1,3,3],[2,2,5,3],[3,0,3,2],[3,1,4,3],[3,2,5,5]];
for(const [ti,di,ci,lv] of plan){const t=new Track(TRACKS[ti]);let out=[],ev={},tm=[],lead=[],react=+(process.argv[3]||.2);
 for(let s=0;s<N;s++){const R=rng(s*7+3),race=new Race(t,{difficulty:di,seed:s*31+1,assist:.5,player:{spec:stats(CARS[ci],{top:lv,acc:lv,grip:lv,nitro:lv}),model:ci}});race.running=true;race.on((e,c)=>{if(c.isPlayer)ev[e]=(ev[e]||0)+1});
  const P=race.player,q=[];let lane=0,lt=0,inp={steer:0,throttle:1,brake:0,drift:false};
  while(race.time<260&&!P.finished){lt-=dt;if(lt<0){lt=1.2+R();lane=(R()*2-1)*5;}
   const p=P.path,Ld=14+P.v*.5,A=p.at(Math.min(p.closed?1e9:p.n-2,P.u+Ld/p.step),p.closed?lane:0,{}),e=wrapAngle(Math.atan2(A.x-P.x,A.z-P.z)-P.phi);
   q.push([race.time,-e]);let seen=0;while(q.length&&q[0][0]<race.time-react)seen=q.shift()[1];
   if(q.length>1)seen=seen||q[0][1];const key=Math.abs(seen)>.045?Math.sign(seen):0;const hard=Math.abs(seen)>.2;const k=Math.abs(p.get(p.k,P.u+20));
   inp={steer:key,throttle:1,brake:hard&&Math.abs(seen)>.55&&P.v>55?1:0,drift:hard&&key!==0,nitro:!P.tier&&P.nitro>.45&&!hard&&R()<.02||P.tier===1&&P.zone&&P.nitro<P.zone[1]-.03&&R()<.03};race.update(dt,inp)}
  out.push(P.finished?P.place_:'X'+P.rank);tm.push(P.finished|0);const b=race.order[0]===P?race.order[1]:race.order[0];lead.push(((b.prog-P.prog)*t.main.step/70).toFixed(1))}
 console.log(TRACKS[ti].id,DIFFICULTY[di].name,CARS[ci].id+lv,'places',out.join(' '),'| t',tm[0],'| gap',lead.join(' '),'|',['wreck','scrape','ko','drift','cut','smash'].map(k=>k+' '+((ev[k]||0)/N).toFixed(1)).join(', '))}
