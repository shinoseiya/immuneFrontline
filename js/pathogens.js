import { GERMS,WORLD } from './config.js';
import { distance,unit } from './geometry.js';
import { TILE } from './maze.js';
const interval=game=>Math.max(.5,game.rules.division+(game.random()*2-1)*game.rules.divisionJitter);
export function spawnGerm(game,type,x,y,placed=false) {
  if(!GERMS[type]||game.germs.length>=game.rules.bacteriaLimit) return null;
  const pos=placed?{x,y}:game.nav.open({x,y}), roll=game.random(), rules=game.rules;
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
  germ.sprinting=false;
  if(game.phase!=='fight'&&germ.behavior==='pursue') {
    const red=game.red;
    if(distance(germ,red)<rules.chaseRange&&game.nav.visible(germ,red,germ.navR)) {
      germ.sighting={x:red.x,y:red.y};germ.alertUntil=game.time+rules.chaseMemory;
      germ.sprinting=true;
      return germ.sighting;
    }
    if(germ.alertUntil>game.time&&distance(germ,germ.sighting)>8) {
      return game.nav.toward(germ,germ.sighting,germ.navR);
    }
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
      const turning=germ.behavior==='pursue'&&game.phase!=='fight'?.12:rules.chaseTurn;
      germ.planAt=game.time+turning+(germ.id%9)*.015;
    }
    if(germ.sprinting&&!nav.visible(germ,game.red,germ.navR)) {
      germ.sprinting=false;germ.planAt=game.time;
    }
    const target=germ.sprinting?game.red:germ.goal;
    const targetDistance=target?distance(germ,target):0;
    const stopDistance=germ.sprinting?8:0;
    if(targetDistance>stopDistance+1.5) {
      const dir=unit(target.x-germ.x,target.y-germ.y);
      const speed=germ.sprinting?rules.chaseSpeed:germ.alertUntil>game.time&&game.phase!=='fight'?rules.chaseSearchSpeed:
        germ.behavior==='seed'||germ.behavior==='spread'?rules.spreadSpeed:rules.bacteriaSpeed;
      const previous={x:germ.x,y:germ.y};
      const tile=game.stage.maze.tiles[nav.tileAt(germ.x,germ.y)];
      const pace=tile===TILE.slow?speed*rules.slowGermSpeed:speed;
      nav.move(germ,dir.x,dir.y,Math.min(pace,(targetDistance-stopDistance)/dt),dt);
      game.metrics.totals.distanceBacteria+=distance(previous,germ);
      game.metrics.totals.secondsBacteria+=dt;
    }
    if(game.time+1e-8<germ.split) continue;
    germ.split=game.time+interval(game);
    if(game.germs.length>=rules.bacteriaLimit) continue;
    let neighbors=0;
    for(const other of germSpace.near(germ.x,germ.y,rules.densityRadius)) {
      if(!other.caught&&!other.dead&&distance(other,germ)<=rules.densityRadius&&nav.visible(germ,other)) neighbors++;
    }
    if(neighbors>=rules.localCap||neighbors>2&&game.random()<(neighbors-2)*rules.localCompetition) continue;
    const angle=game.random()*Math.PI*2;
    for(let i=0;i<8;i++) {
      const heading=angle+i*Math.PI/4;
      const point={x:germ.x+Math.cos(heading)*18,y:germ.y+Math.sin(heading)*18};
      if(!nav.visible(germ,point,germ.navR)||nav.node(point)<0) continue;
      const child=spawnGerm(game,germ.type,point.x,point.y,true);
      if(child) {
        game.metrics.totals.bacteriaBorn++;
        game.fx('split',germ,child);
      }
      break;
    }
  }
}