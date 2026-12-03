import {Game} from '../js/game.js';
import {CELLS,RULES} from '../js/config.js';
import {compatible,phagoCost,phagoRange} from '../js/combat.js';
import {clear,distance,unit,visible} from '../js/geometry.js';

const policies=['idle','allAI','simple','tactical'];
const dt=1/60;
function randomFrom(seed) {
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
}
function targetPath(game,cell,target,range) {
  if(distance(cell,target)<=range) return [];
  const bearing=Math.atan2(cell.y-target.y,cell.x-target.x);
  for(let i=0;i<12;i++) {
    const theta=bearing+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/6;
    const p={x:target.x+Math.cos(theta)*(range-1),y:target.y+Math.sin(theta)*(range-1)};
    if(!clear(game.tissue,p.x,p.y,cell.r)) continue;
    const path=game.nav.route(cell,p,cell.r);
    if(path.length) return path;
  }
  return null;
}
function choose(game,mode) {
  const tactical=mode==='tactical';
  let cell=game.player;
  const switchTo=c=>{
    if(!c||c.dead||c===cell) return false;
    if(c.exhaustedUntil!==null) return false;
    if(cell.hp<27&&c.hp>45) return true;
    if(game.index===1&&cell.type==='neut'&&CELLS[c.type].damage&&cell.capacity<=1&&
      (!tactical||game.infected>0)) return true;
    return cell.capacity<=(tactical?3:0)&&c.capacity>cell.capacity;
  };
  if(switchTo(game.nearest)&&game.swap()) cell=game.player;
  if(cell.exhaustedUntil!==null||cell.hp<27||tactical&&cell.capacity<=(game.index===1?1:3)&&game.time>5) {
    const ally=game.allies.filter(switchTo).sort((a,b)=>distance(a,cell)-distance(b,cell))[0];
    if(ally) {
      const path=targetPath(game,cell,ally,24);
      if(path) return path;
    }
    if(cell.exhaustedUntil!==null||tactical&&cell.capacity<=3&&game.time<19&&game.index===0) {
      return game.nav.route(cell,{x:162,y:313},cell.r);
    }
  }
  const def=CELLS[cell.type];
  let candidates,range;
  if(def.damage) {
    candidates=game.tissue.filter(t=>compatible(cell,t));range=()=>def.range;
  } else if(cell.capacity>0) {
    candidates=game.germs.filter(g=>phagoCost(game,cell,g)<=cell.capacity);
    range=t=>phagoRange(cell,t);
  } else return [];
  const cost=t=>{
    if(!tactical) return distance(cell,t);
    const allies=game.allies.filter(a=>a!==cell&&!a.dead&&a.exhaustedUntil===null&&a.focus===t).length;
    const occupied=game.allies.filter(a=>a!==cell&&!a.dead&&a.exhaustedUntil===null&&distance(a,t)<57).length;
    const priority=t.infected?Math.max(0,24-(t.produce-game.time)):
      t.type==='virus'?Math.min(12,(game.time-t.born)*3):Math.max(0,RULES.splitMax-(t.split-game.time));
    return distance(cell,t)+allies*65+occupied*23-priority*2;
  };
  const options=candidates.map(t=>({t,weight:cost(t)})).sort((a,b)=>a.weight-b.weight);
  for(const {t} of options.slice(0,12)) {
    const path=targetPath(game,cell,t,range(t));
    if(path) return path;
  }
  if(tactical&&game.index===1&&!def.damage&&game.infected) {
    const ally=game.allies.filter(switchTo).sort((a,b)=>distance(a,cell)-distance(b,cell))[0];
    if(ally) return targetPath(game,cell,ally,23)??[];
  }
  return [];
}
function run(index,seed,policy) {
  const game=new Game(index,{random:randomFrom(seed),allAI:policy==='allAI'});
  let path=[], nextPlan=0, minHealth=game.health, maxDeep=0;
  const active=policy==='simple'||policy==='tactical';
  while(game.time<240&&!game.result) {
    if(active&&game.time+1e-8>=nextPlan) {
      path=choose(game,policy);nextPlan+=policy==='simple'?.45:.25;
    }
    const cell=game.player;
    while(path.length&&distance(path[0],cell)<1.5) path.shift();
    if(policy==='tactical') {
      for(let i=Math.min(path.length-1,4);i>0;i--) {
        if(visible(game.tissue,cell,path[i],cell.r)) {path.splice(0,i);break;}
      }
    }
    game.tick(dt,path.length?unit(path[0].x-cell.x,path[0].y-cell.y):undefined);
    minHealth=Math.min(minHealth,game.health);maxDeep=Math.max(maxDeep,game.objective.deep??0);
  }
  const round=x=>Number(x.toFixed(2));
  const metrics=game.metrics;
  const end=metrics.current(game), totals=metrics.totals, duration=game.time;
  return {stage:game.stage.id,seed,policy,result:game.result??'timeout',time:round(duration),health:round(game.health),
    maxPathogens:metrics.peak.pathogens,maxBacteria:metrics.peak.bacteria,maxInfected:metrics.peak.infected,
    maxAreaPct:round(metrics.peak.areaPct),maxAllies:metrics.peak.allies,
    minHealth:round(minHealth),maxDeep,objective:{...game.objective},
    turnAt:metrics.turnAt===null?null:round(metrics.turnAt),swaps:game.swaps,
    effectiveElimination:round(game.kills/duration),effectiveCapacitySupply:round(totals.capacitySupplied/duration),
    meanBacteriaSpeed:totals.secondsBacteria?round(totals.distanceBacteria/totals.secondsBacteria):null,
    ...totals,byType:end.byType};
}
const options=process.argv.slice(2);
const seeds=options.filter(x=>/^\d+$/.test(x)).map(Number);
const output=[];
for(const index of [0,1]) for(const seed of seeds.length?seeds:[1,2,3,11,23]) {
  for(const policy of policies) output.push(run(index,seed,policy));
}
if(options.includes('--json')) console.log(JSON.stringify(output,null,2));
else for(const r of output) console.log(r.stage,r.seed,r.policy,r.result,r.time,r.maxPathogens,r.maxAreaPct,r.health,r.bacteriaBorn+r.virusProduced,r.aiCleared,r.playerCleared,r.supplied,r.died,r.turnAt);