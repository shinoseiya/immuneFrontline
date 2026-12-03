import { CELLS, RULES } from './config.js';
import { clear, distance, move, nearPoint, unit, visible } from './geometry.js';
import { compatible, phagoCost, phagoRange } from './combat.js';
import { cellSpeed, cellState } from './cells.js';

function ranked(game,cell,options,penalty=36) {
  return options.map(g=>({
    g, weight:distance(cell,g)+penalty*game.allies.filter(a=>a!==cell&&!a.dead&&a.focus===g).length
  })).sort((a,b)=>a.weight-b.weight).map(o=>o.g);
}
function approach(game,cell,goal,range,maxY) {
  if (distance(cell,goal)<=range) return [];
  const facing=Math.atan2(cell.y-goal.y,cell.x-goal.x);
  const points=[];
  for (let i=0;i<12;i++) {
    const angle=facing+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/6;
    const p={x:goal.x+Math.cos(angle)*(range-1.2),y:goal.y+Math.sin(angle)*(range-1.2)};
    if (clear(game.tissue,p.x,p.y,cell.r)) points.push(p);
  }
  points.sort((a,b)=>distance(a,cell)-distance(b,cell));
  for (const point of points) {
    const route=game.nav.route(cell,point,cell.r,maxY);
    if (route.length) return route;
  }
  return null;
}
function findFood(game,cell,options,maxY) {
  for (const food of options) {
    const path=approach(game,cell,food,phagoRange(cell,food),maxY);
    if (path) { cell.focus=food; return path; }
  }
  return null;
}
function vesselEdge(game) {
  return game.stage.entry.y-RULES.vesselMargin;
}
function plan(game,cell) {
  const def=CELLS[cell.type], active=game.player.dead?game.stage.start:game.player;
  const lowHealth=cell.hp/def.hp<RULES.aiRetreatHP;
  const disease=game.germs.filter(g=>!g.dead&&!g.caught&&
    (!(g.signalAt>game.time)||distance(cell,g)<=RULES.aiLocalSignalRange));
  cell.focus=null;
  if (cell.type==='neut') {
    const edge=vesselEdge(game);
    const options=ranked(game,cell,disease.filter(g=>g.y<edge&&phagoCost(game,cell,g)<=cell.capacity));
    const maxY=cell.y<=edge?edge:undefined;
    const path=findFood(game,cell,options,maxY);
    if (path) return path;
    if (active.y<edge-24) return approach(game,cell,active,24+(cell.id%4)*5,maxY)??[];
    if (cell.y>edge) return game.nav.route(cell,game.stage.start,cell.r);
    return [];
  }
  if (cell.type==='macro') {
    const bacteria=ranked(game,cell,disease.filter(g=>phagoCost(game,cell,g)<=cell.capacity));
    const corpses=ranked(game,cell,game.corpses.filter(c=>!c.caught&&!c.dead));
    const danger=bacteria.filter(g=>distance(cell,g)<=RULES.macroDangerRange);
    const nearby=corpses.filter(c=>distance(cell,c)<=RULES.macroDangerRange);
    const distant=[...bacteria,...corpses].filter(item=>distance(cell,item)>RULES.macroDangerRange);
    const path=findFood(game,cell,[...danger,...nearby,...ranked(game,cell,distant)]);
    if (path) return path;
  }
  if (!lowHealth && def.damage) {
    for (const target of ranked(game,cell,game.tissue.filter(t=>compatible(cell,t))).slice(0,8)) {
      const path=approach(game,cell,target,def.range);
      if (path) { cell.focus=target; return path; }
    }
  }
  if (!lowHealth && cell.type==='helper') {
    const allies=game.allies.filter(a=>!a.dead&&a!==cell&&a.type!=='helper');
    const nearby=a=>allies.filter(b=>distance(a,b)<def.range&&
      (b.capacity===undefined||b.capacity>0)).length;
    const anchor=allies.sort((a,b)=>nearby(b)-nearby(a)||distance(a,active)-distance(b,active))[0];
    if (anchor) return approach(game,cell,anchor,25)??[];
  }
  if (!lowHealth && cell.type==='plasma' && disease.length) {
    const target=ranked(game,cell,disease,0)[0], d=distance(cell,target);
    if (d>75) return approach(game,cell,target,70)??[];
    if (d>=46) return [];
    const away=unit(cell.x-target.x,cell.y-target.y);
    const point=nearPoint(game.tissue,cell.x+away.x*35,cell.y+away.y*35,cell.r,game.random);
    return game.nav.route(cell,point,cell.r);
  }
  if (lowHealth) return [];
  const path=approach(game,cell,active,24+(cell.id%4)*5);
  return path??[];
}
export function tickAI(game,dt) {
  for (const cell of game.allies) {
    if (cell.dead || cell===game.player&&!game.allAI) continue;
    if (cellState(cell)==='exhausted'||game.time<cell.arrival) { cell.moving=false; continue; }
    if (game.time>=cell.planAt) {
      cell.planAt=game.time+RULES.aiInterval+((cell.id%7)*.011);
      cell.route=plan(game,cell);
    }
    while (cell.route.length && distance(cell,cell.route[0])<1.1) cell.route.shift();
    if (!cell.route.length) { cell.moving=false; continue; }
    for (let i=Math.min(cell.route.length-1,4);i>=1;i--) {
      if (visible(game.tissue,cell,cell.route[i],cell.r)) { cell.route.splice(0,i); break; }
    }
    const target=cell.route[0], delta=unit(target.x-cell.x,target.y-cell.y);
    const exiting=cell.type==='neut'&&cell.y>vesselEdge(game);
    move(game.tissue,cell,delta.x,delta.y,Math.min(cellSpeed(cell),distance(cell,target)/dt),dt);
    if (exiting&&cell.y<=vesselEdge(game)) {cell.route=[];cell.planAt=0;}
  }
}