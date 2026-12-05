import {distance,unit} from './geometry.js';
import {cellSpeed,supplyActive} from './cells.js';
import {phagoCost} from './combat.js';

function targetFor(game,cell) {
  const {rules,germSpace,nav}=game;
  let best,weight=Infinity;
  if(cell.capacity>0) {
    for(const g of germSpace.near(cell.x,cell.y,rules.encounter)) {
      const d=distance(cell,g);
      if(d>rules.encounter||phagoCost(game,cell,g)>cell.capacity) continue;
      const next=d+(game.claims.get(g.id)??0)*22+(nav.visible(cell,g,0)?0:19);
      if(next<weight) {best=g;weight=next;}
    }
  }
  if(!best&&cell.type==='macro'&&game.time>=cell.cleanupAt) {
    for(const c of game.corpseSpace.near(cell.x,cell.y,rules.encounter)) {
      const d=distance(cell,c);
      if(!c.dead&&!c.caught&&d<weight&&nav.visible(cell,c,0)) {best=c;weight=d;}
    }
  }
  if(best&&!best.corpse) game.claims.set(best.id,(game.claims.get(best.id)??0)+1);
  return best;
}
function gradientGoal(game,cell) {
  const {nav,front}=game;
  const node=nav.node(cell);
  let best=node,score=node<0?0:front.signal[node]+.025;
  for(const i of nav.links[node]??[]) {
    if(front.signal[i]>score) {best=i;score=front.signal[i];}
  }
  if(best>=0&&best!==node) return nav.points[best];
  return null;
}
function patrol(game,cell) {
  const step=210;
  if(cell.patrolY===undefined) cell.patrolY=Math.max(62,cell.y-step);
  if(Math.abs(cell.y-cell.patrolY)<33) {
    cell.patrolY+=cell.patrolDirection??-step;
    if(cell.patrolY<62) {cell.patrolY=62;cell.patrolDirection=step;}
    if(cell.patrolY>game.stage.rescue.y-120) {cell.patrolY=game.stage.rescue.y-120;cell.patrolDirection=-step;}
  }
  return {x:[68,153,202,284][cell.id%4],y:cell.patrolY};
}
function guideGoal(game,cell,leader) {
  const slot=cell.id%5;
  if(!leader.moving) {
    const angle=slot*Math.PI*2/5+cell.id*.17;
    return game.nav.open({x:leader.x+Math.cos(angle)*game.rules.regroup,y:leader.y+Math.sin(angle)*game.rules.regroup});
  }
  const back=game.trail[Math.max(0,game.trail.length-(3+slot%3))]??leader;
  const direction=game.direction;
  const side=(slot-2)*8;
  return game.nav.open({x:back.x-direction.y*side,y:back.y+direction.x*side});
}
function plan(game,cell) {
  const local=targetFor(game,cell);
  cell.focus=local;
  if(local) {
    cell.mode='combat';
    return local;
  }
  if(game.boss&&!game.boss.dead&&cell.capacity>0&&(!cell.guided||distance(cell,game.boss)<100)) {
    cell.focus=game.boss;cell.mode='combat';return game.boss;
  }
  if(cell.guided) {
    cell.mode=cell.mode==='combat'?'regroup':'follow';
    return guideGoal(game,cell,game.player);
  }
  cell.mode='autonomous';
  const signal=gradientGoal(game,cell);
  return signal??patrol(game,cell);
}
export function tickAI(game,dt) {
  if(game.phase!=='fight') return;
  const {nav,rules,player}=game;
  game.claims.clear();
  for(const c of game.allies) {
    if(c.focus&&!c.focus.dead&&!c.focus.caught&&!c.focus.corpse) {
      game.claims.set(c.focus.id,(game.claims.get(c.focus.id)??0)+1);
    }
  }
  for(const cell of game.allies) {
    if(cell.dead||cell===player&&!game.allAI) continue;
    const d=distance(cell,player);
    const eligible=supplyActive(cell)&&(cell.capacity===undefined||cell.capacity>0);
    if(cell.guided&&(!eligible||d>rules.guideOut||player.dead||!game.guidance)) {
      cell.guided=false;cell.planAt=0;
    }
    if(!cell.guided&&eligible&&game.guidance&&cell!==player&&d<=rules.guideIn&&!player.dead&&nav.visible(cell,player,0)) {
      cell.guided=true;cell.planAt=0;
    }
    if(cell.meal||cell.exhaustedUntil!==null) {
      cell.mode=cell.meal?'feeding':'exhausted';cell.moving=false;
      continue;
    }
    if(game.time+1e-8>=cell.planAt||cell.focus?.dead||cell.focus?.caught) {
      cell.goal=plan(game,cell);
      cell.planAt=game.time+(cell.guided?.26:rules.aiInterval)+(cell.id%9)*.017;
      cell.nextPath=0;
    }
    const target=cell.goal;
    if(!target) continue;
    const stopping=cell.focus?.type==='boss'?rules.bossReach-4:cell.focus?cell.r+cell.focus.r+rules.contact-1:cell.guided?8:12;
    if(distance(cell,target)<=stopping&&nav.visible(cell,target,0)) {cell.moving=false;continue;}
    if(game.time>=cell.nextPath||!cell.waypoint||distance(cell,cell.waypoint)<3) {
      cell.waypoint=nav.toward(cell,target,cell.r);cell.nextPath=game.time+.48;
    }
    const p=cell.waypoint;
    let x=p.x-cell.x,y=p.y-cell.y;
    const separation=rules.allySpacing;
    for(const ally of game.allySpace.near(cell.x,cell.y,separation)) {
      if(ally===cell||ally.dead) continue;
      const gap=distance(ally,cell);
      if(gap<separation) {
        const factor=(separation-gap)*.52;
        x+=(gap?(cell.x-ally.x)/gap:(cell.id>ally.id?1:-1))*factor;
        y+=gap?(cell.y-ally.y)/gap*factor:0;
      }
    }
    const direction=unit(x,y);
    const speed=cellSpeed(game,cell);
    nav.move(cell,direction.x,direction.y,Math.min(speed,Math.hypot(x,y)/dt),dt);
    // Separation helps in plazas and yields to the route in tight passages.
    if(!cell.moving&&distance(cell,p)>1) {
      const direct=unit(p.x-cell.x,p.y-cell.y);
      nav.move(cell,direct.x,direct.y,Math.min(speed,distance(cell,p)/dt),dt);
      cell.nextPath=0;
    }
  }
  game.guided=game.allies.filter(c=>!c.dead&&c!==player&&c.guided&&supplyActive(c)).length;
}