import { GERMS,WORLD } from './config.js';
import { distance,unit } from './geometry.js';
import { TILE } from './maze.js';
const interval=(game,colony=false)=>Math.max(.5,(colony?game.rules.colonyDivision:game.rules.division)+(game.random()*2-1)*game.rules.divisionJitter);
export function spawnGerm(game,type,x,y,placed=false) {
  if(!GERMS[type]||type!=='boss'&&game.germs.length>=game.rules.bacteriaLimit) return null;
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
function chaseState(game,germ) {
  if(game.phase==='fight'||game.red.dead) return null;
  const {nav,rules}=game;
  if(germ.type==='tracker') {
    if(!(germ.retargetAt>game.time)||germ.targetRed?.dead||germ.targetRed?.rescued) {
      germ.retargetAt=game.time+.45;
      const node=nav.node(germ,true);
      let best=Infinity;
      germ.targetRed=null;
      for(const cell of game.redCells) {
        if(cell.dead||cell.rescued) continue;
        const steps=nav.routeField(nav.node(cell,true))[node];
        if(steps>=0&&steps<best) {germ.targetRed=cell;best=steps;}
      }
    }
    return germ.targetRed?'route':null;
  }
  if(germ.behavior!=='pursue'||germ.type==='runner') return null;
  let red=null,range=rules.chaseRange;
  for(const cell of game.redCells) {
    if(cell.dead||cell.rescued) continue;
    const d=distance(germ,cell);
    if(d<range&&nav.visible(germ,cell,germ.navR)) {red=cell;range=d;}
  }
  if(red) {
    germ.targetRed=red;
    germ.sighting={x:red.x,y:red.y};
    germ.trailPoint=null;
    germ.alertUntil=0;
    return 'direct';
  }
  if(germ.sighting) {
    // Red cells can hug walls slightly more closely than bacteria.
    germ.trailPoint??=nav.clear(germ.sighting.x,germ.sighting.y,germ.navR)
      ?germ.sighting:nav.open(germ.sighting);
    if(distance(germ,germ.trailPoint)>1.5) return 'trail';
    germ.sighting=null;
    germ.trailPoint=null;
    germ.alertUntil=game.time+rules.chaseMemory;
  }
  return germ.alertUntil>game.time?'search':null;
}

function destination(game,germ) {
  if(germ.type==='runner'&&germ.colony&&!germ.settled) return game.nav.toward(germ,germ.colony,germ.navR);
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
    if(germ.dead||germ.caught||germ.type==='boss') continue;
    if(germ.type==='runner'&&germ.colony&&!germ.settled&&distance(germ,germ.colony)<10) {
      game.metrics.totals.coloniesFormed++;
      germ.settled=true;germ.behavior='wound';germ.home={x:germ.x,y:germ.y};
      germ.split=game.time+interval(game,true);
    }
    const chase=chaseState(game,germ),changed=chase!==germ.chaseState;
    germ.chaseState=chase;
    germ.sprinting=chase==='direct'||chase==='trail';
    const routed=chase==='trail'||chase==='route';
    if(chase!=='direct'&&(changed||game.time>=germ.planAt||
        (routed||germ.type==='runner')&&germ.goal&&distance(germ,germ.goal)<=1.5)) {
      const destinationPoint=chase==='trail'?germ.trailPoint:chase==='route'?germ.targetRed:null;
      germ.goal=destinationPoint?nav.toward(germ,destinationPoint,germ.navR):destination(game,germ);
      germ.planAt=game.time+(routed ? .12 : rules.chaseTurn)+(germ.id%9)*.015;
    }
    const target=chase==='direct'?germ.targetRed:germ.goal;
    const targetDistance=target?distance(germ,target):0;
    const stopDistance=chase==='direct'?8:0;
    if(targetDistance>stopDistance+1.5) {
      const dir=unit(target.x-germ.x,target.y-germ.y);
      const speed=germ.sprinting?rules.chaseSpeed:chase==='route'?rules.trackerSpeed:chase==='search'?rules.chaseSearchSpeed:
        germ.type==='runner'?rules.runnerSpeed:
        germ.behavior==='seed'||germ.behavior==='spread'?rules.spreadSpeed:rules.bacteriaSpeed;
      const previous={x:germ.x,y:germ.y};
      const tile=game.stage.maze.tiles[nav.tileAt(germ.x,germ.y)];
      const pace=tile===TILE.slow?speed*rules.slowGermSpeed:speed;
      nav.move(germ,dir.x,dir.y,Math.min(pace,(targetDistance-stopDistance)/dt),dt);
      game.metrics.totals.distanceBacteria+=distance(previous,germ);
      game.metrics.totals.secondsBacteria+=dt;
    }
    if(game.time+1e-8<germ.split) continue;
    if(germ.type==='runner'&&!germ.settled) continue;
    germ.split=game.time+interval(game,germ.settled);
    if(game.germs.length>=rules.bacteriaLimit) continue;
    let neighbors=0;
    for(const other of germSpace.near(germ.x,germ.y,rules.densityRadius)) {
      if(!other.caught&&!other.dead&&distance(other,germ)<=rules.densityRadius&&nav.visible(germ,other)) neighbors++;
    }
    if(neighbors>=rules.localCap+(germ.settled?2:0)||neighbors>2&&game.random()<(neighbors-2)*rules.localCompetition) continue;
    const angle=game.random()*Math.PI*2;
    for(let i=0;i<8;i++) {
      const heading=angle+i*Math.PI/4;
      const point={x:germ.x+Math.cos(heading)*18,y:germ.y+Math.sin(heading)*18};
      if(!nav.visible(germ,point,germ.navR)||nav.node(point)<0) continue;
      const child=spawnGerm(game,germ.type==='tracker'?'normal':germ.type,point.x,point.y,true);
      if(child) {
        if(germ.type==='tracker') child.behavior='pursue';
        if(germ.settled) {
          child.colony=germ.colony;child.settled=true;child.behavior='wound';child.split=game.time+interval(game,true);
        }
        game.metrics.totals.bacteriaBorn++;
        game.fx('split',germ,child);
      }
      break;
    }
  }
}