import {distance,unit,clamp} from './geometry.js';
import { killGerm } from './pathogens.js';
import { attackBoss } from './boss.js';
import { loseCell,startExhaustion } from './cells.js';

export function phagoCost(game,cell,germ) {
  if(germ.type==='boss'||germ.dead||germ.caught||!cell.capacity) return Infinity;
  return germ.type==='capsule'&&!germ.shield?game.rules.capsuleCost:1;
}
export const phagoRange=(a,b,game)=>a.r+b.r+game.rules.contact+(b.shield?3:0);
function nearestReach(game,cell,items,allowed) {
  let best,range=Infinity;
  for(const item of items) {
    const d=distance(cell,item);
    if(d<=phagoRange(cell,item,game)&&d<range&&allowed(item)&&game.nav.visible(cell,item,0)) {best=item;range=d;}
  }
  return best;
}
function phagocytose(game,cell,mult) {
  const {rules,defs,front,nav}=game;
  if(cell.meal&&game.time+1e-8>=cell.meal.done) {
    const {food,byPlayer}=cell.meal;
    delete cell.meal;delete food.caught;
    if(food.corpse) {
      food.dead=true;
      const n=nav.node(food,true);
      if(n>=0) {
        front.inflammation[n]=Math.max(0,front.inflammation[n]-rules.cleanupInflammation);
        for(const i of nav.links[n]) front.inflammation[i]=Math.max(0,front.inflammation[i]-rules.cleanupInflammation*.5);
      }
      cell.cleanupAt=game.time+rules.cleanupInterval*mult;
      game.fx('clean',food);
    } else killGerm(game,food,byPlayer);
  }
  if(cell.meal||cell.exhaustedUntil!==null) return;
  const germ=nearestReach(game,cell,game.germSpace.near(cell.x,cell.y,32),g=>phagoCost(game,cell,g)<=cell.capacity);
  const food=germ??(cell.type==='macro'&&game.time>=cell.cleanupAt?
    nearestReach(game,cell,game.corpseSpace.near(cell.x,cell.y,32),c=>!c.dead&&!c.caught):null);
  if(!food) return;
  const duration=mult*(food.corpse?rules.cleanupTime:defs[cell.type].mealTime*
    (food.type==='capsule'&&!food.shield?rules.capsuleMultiplier:food.shield?.78:1));
  if(!food.corpse) {
    const cost=phagoCost(game,cell,food);
    cell.capacity-=cost;game.metrics.charged(game,cell,food,cost);startExhaustion(game,cell);
  }
  food.caught=cell;cell.moving=false;cell.effect=duration;cell.mode='feeding';
  cell.meal={food,started:game.time,done:game.time+duration,byPlayer:cell===game.player&&!game.allAI};
  game.fx('eat',cell);
}
function hurt(game,cell,dt) {
  cell.harm=Math.max(0,cell.harm-dt);
  if(cell.harm>0) return;
  const {rules}=game;
  let group=0,toxins=0,touch=0;
  for(const g of game.germSpace.near(cell.x,cell.y,Math.max(rules.crowdRadius,rules.toxinRange))) {
    if(g.dead||g.caught) continue;
    const d=distance(g,cell);
    if(d<=cell.r+g.r&&game.nav.visible(cell,g,0)) touch++;
    if(d<=rules.crowdRadius) group++;
    if(d<=rules.toxinRange&&g.type==='toxin') toxins++;
  }
  const damage=cell.type==='red'?touch?rules.chaseDamage+Math.min(4,touch-1):0:
    (group>=rules.crowdCount?rules.crowdDamage+Math.min(4,group-rules.crowdCount):0)+Math.min(3,toxins)*rules.toxinHit;
  if(!damage) return;
  cell.hp=clamp(cell.hp-damage,0,game.defs[cell.type].hp);
  cell.harm=rules.contactInterval;
  game.fx('hit',cell);
  if(!cell.hp) loseCell(game,cell);
}
function emit(game,cell) {
  const rules=game.rules;
  let target,best=rules.antibodyRange;
  for(const g of game.germSpace.near(cell.x,cell.y,rules.antibodyRange)) {
    const d=distance(g,cell);
    if(g.type!=='boss'&&!g.dead&&!g.caught&&!g.shield&&!g.antibody&&d<best&&game.nav.visible(cell,g,0)) {target=g;best=d;}
  }
  if(!target) return;
  target.antibody=true;
  game.antibodies.push({x:cell.x,y:cell.y,target,life:rules.antibodyLife});
}
export function tickCombat(game,dt) {
  if(game.phase!=='fight') {
    for(const cell of game.redCells) if(!cell.dead&&!cell.rescued) hurt(game,cell,dt);
    return;
  }
  const helpers=game.allies.filter(c=>!c.dead&&c.type==='helper');
  for(const cell of game.allies) {
    if(cell.dead) continue;
    const def=game.defs[cell.type];
    const supported=helpers.some(h=>distance(h,cell)<=game.defs.helper.range);
    const mult=supported?1-game.defs.helper.boost:1;
    cell.effect=Math.max(0,cell.effect-dt);
    cell.cooldown=Math.max(0,cell.cooldown-dt);
    if(def.capacity!==undefined) phagocytose(game,cell,mult);
    if(cell.type==='plasma'&&!cell.cooldown) {
      cell.cooldown=def.interval;emit(game,cell);
    }
    hurt(game,cell,dt);
  }
  attackBoss(game);
  for(const a of game.antibodies) {
    if(a.life<=0) continue;
    a.life-=dt;
    const t=a.target;
    if(t.dead||t.caught||a.life<=0) {a.life=0;delete t.antibody;continue;}
    if(distance(a,t)<=t.r+3) {
      t.shield=true;delete t.antibody;game.metrics.totals.marked++;
      a.life=0;game.fx('mark',t);continue;
    }
    const dir=unit(t.x-a.x,t.y-a.y);
    a.x+=dir.x*game.rules.antibodySpeed*dt;a.y+=dir.y*game.rules.antibodySpeed*dt;
  }
}