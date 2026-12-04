import { GERMS,WORLD } from './config.js';
import { distance,unit } from './geometry.js';
const interval=game=>Math.max(.5,game.rules.division+(game.random()*2-1)*game.rules.divisionJitter);
export function spawnGerm(game,type,x,y) {
  if(!GERMS[type]||game.germs.length>=game.rules.bacteriaLimit) return null;
  const pos=game.nav.open({x,y}), roll=game.random(), rules=game.rules;
  const behavior=roll<rules.pursueShare?'pursue':roll<rules.pursueShare+rules.colonyShare?'seed':
    roll<rules.pursueShare+rules.colonyShare+rules.spreadShare?'spread':'wound';
  const germ={...pos,id:game.id++,type,r:GERMS[type].r,navR:WORLD.clearance,behavior,born:game.time,
    split:game.time+interval(game),angle:game.random()*Math.PI*2,planAt:0,shield:false,dead:false};
  germ.home={...pos};
  const available=game.stage.colonies.filter(p=>p.y>pos.y+130&&p.y<pos.y+990);
  germ.colony=available[germ.id%available.length];
  game.germs.push(germ);
  return germ;
}
export function killGerm(game,germ,byPlayer) {
  if(germ.dead) return;
  germ.dead=true;
  game.metrics.totals[byPlayer?'playerCleared':'aiCleared']++;
  game.fx('pop',germ);
}
function destination(game,germ) {
  const rules=game.rules;
  if(game.phase!=='fight'&&germ.behavior==='pursue'&&distance(germ,game.red)<rules.chaseRange) {
    return game.nav.toward(germ,{x:game.red.x+((germ.id%5)-2)*9,y:game.red.y-3},germ.navR);
  }
  if(germ.behavior==='seed'&&germ.colony) {
    if(distance(germ,germ.colony)>42) return game.nav.toward(germ,germ.colony,germ.navR);
    germ.home=germ.colony;germ.colony=null;
  }
  if(germ.behavior==='wound'||germ.behavior==='seed') {
    if(distance(germ,germ.home)>34) return game.nav.toward(germ,germ.home,germ.navR);
  }
  const heading=germ.behavior==='spread'?.55*Math.PI+(game.random()-.5)*2.6:germ.angle+(game.random()-.5)*4;
  germ.angle=heading;
  return {x:germ.x+Math.cos(heading)*26,y:germ.y+Math.sin(heading)*26};
}
export function tickPathogens(game,dt) {
  const {rules,nav,germSpace}=game;
  const count=game.germs.length;
  for(let i=0;i<count;i++) {
    const germ=game.germs[i];
    if(germ.dead||germ.caught) continue;
    if(game.time>=germ.planAt) {
      germ.goal=destination(game,germ);
      germ.planAt=game.time+rules.chaseTurn+(germ.id%9)*.022;
    }
    if(germ.goal&&distance(germ,germ.goal)>1.5) {
      const dir=unit(germ.goal.x-germ.x,germ.goal.y-germ.y);
      const speed=germ.behavior==='pursue'&&game.phase!=='fight'?rules.chaseSpeed:
        germ.behavior==='seed'||germ.behavior==='spread'?rules.spreadSpeed:rules.bacteriaSpeed;
      const previous={x:germ.x,y:germ.y};
      nav.move(germ,dir.x,dir.y,Math.min(speed,distance(germ,germ.goal)/dt),dt);
      game.metrics.totals.distanceBacteria+=distance(previous,germ);
      game.metrics.totals.secondsBacteria+=dt;
    }
    if(game.time+1e-8<germ.split) continue;
    germ.split=game.time+interval(game);
    if(game.germs.length>=rules.bacteriaLimit) continue;
    let neighbors=0;
    for(const other of germSpace.near(germ.x,germ.y,rules.densityRadius)) {
      if(!other.caught&&!other.dead&&distance(other,germ)<=rules.densityRadius) neighbors++;
    }
    if(neighbors>=rules.localCap||neighbors>2&&game.random()<(neighbors-2)*rules.localCompetition) continue;
    const angle=game.random()*Math.PI*2;
    const child=spawnGerm(game,germ.type,germ.x+Math.cos(angle)*18,germ.y+Math.sin(angle)*18);
    if(child) {
      const node=nav.node(child,true);
      if(node>=0) {
        game.metrics.totals.bacteriaBorn++;
        game.fx('split',germ,child);
      }
    }
  }
}