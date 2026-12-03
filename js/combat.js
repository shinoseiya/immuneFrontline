import { CELLS, RULES } from './config.js';
import { distance, unit } from './geometry.js';
import { killGerm } from './pathogens.js';
import { addCorpse, loseCell, startExhaustion } from './cells.js';

export function phagoCost(game,cell,object) {
  if (object.dead || object.caught) return Infinity;
  if (object.type==='virus') {
    return game.stage.virusCleanup && cell.type==='neut' && !object.neutralUntil ? 1 : Infinity;
  }
  return object.type==='capsule' && !object.shield ? RULES.capsuleCost : 1;
}
export function compatible(cell,tissue) {
  return tissue.infected && (cell.type==='nk' || cell.type==='killer' && cell.antigen===tissue.antigen);
}
export const phagoRange = (a,b) => a.r+b.r+RULES.contact+(b.shield?5:0);
function nearest(items,origin) {
  let best, min=Infinity;
  for (const item of items) {
    const d=distance(origin,item);
    if (d<min) { best=item; min=d; }
  }
  return best;
}
function phagocytose(game,cell,multiplier) {
  if (cell.meal && game.time>=cell.meal.done) {
    const {food,byPlayer}=cell.meal;
    delete cell.meal;
    cell.cooldown=0;
    if (food.corpse) {
      food.dead=true;
      game.inflammation=Math.max(0,game.inflammation-RULES.cleanupInflammation);
      cell.cleanupAt=game.time+RULES.cleanupInterval*multiplier;
      game.fx('clean',food);
    } else killGerm(game,food,byPlayer,cell.type);
  }
  if (cell.meal || cell.cooldown>0) return;
  const inReach=g=>distance(cell,g)<=phagoRange(cell,g);
  const germ=nearest(game.germs.filter(g=>phagoCost(game,cell,g)<=cell.capacity&&inReach(g)),cell);
  const pursuingBacteria=cell!==game.player&&cell.focus&&!cell.focus.corpse&&!cell.focus.dead&&
    !cell.focus.caught&&distance(cell,cell.focus)<=RULES.macroDangerRange;
  const cleanupReady=cell.type==='macro'&&game.time>=cell.cleanupAt&&!pursuingBacteria;
  const food=germ??(cleanupReady?nearest(game.corpses.filter(c=>!c.caught&&!c.dead&&inReach(c)),cell):null);
  if (!food) return;
  const duration=(food.corpse?RULES.cleanupTime:food.type==='capsule'&&!food.shield?RULES.capsuleTime:RULES.phagoTime)*multiplier;
  if (!food.corpse) {
    const cost=phagoCost(game,cell,food);
    cell.capacity-=cost;game.metrics.charged(game,cell,food,cost);
    startExhaustion(game,cell);
  }
  food.caught=cell;
  cell.effect=duration;
  cell.cooldown=duration;
  cell.meal={food,started:game.time,done:game.time+duration,byPlayer:cell===game.player&&!game.allAI};
  if (!food.corpse) game.fx('eat',cell);
}
function emitAntibody(game,cell) {
  const options=game.germs.filter(g=>!g.dead&&!g.caught&&!g.shield&&!g.neutralUntil&&
    (g.type!=='virus'||g.antigen===cell.antigen)&&distance(g,cell)<=RULES.antibodyRange);
  const target=nearest(options,cell);
  const angle=game.random()*Math.PI*2;
  game.antibodies.push({x:cell.x,y:cell.y,target,dx:Math.cos(angle),dy:Math.sin(angle),
    life:RULES.antibodyLife,antigen:cell.antigen,byPlayer:cell===game.player&&!game.allAI});
  game.fx('antibody',cell);
}
export function tickCombat(game,dt) {
  const helpers=game.allies.filter(a=>!a.dead&&a.type==='helper');
  for (const cell of game.allies) {
    if (cell.dead) continue;
    const def=CELLS[cell.type];
    cell.cooldown=Math.max(0,cell.cooldown-dt);
    cell.effect=Math.max(0,cell.effect-dt);
    const supported=helpers.some(a=>a!==cell&&distance(a,cell)<=CELLS.helper.range);
    const mult=supported?1-CELLS.helper.boost:1;
    if (def.capacity) phagocytose(game,cell,mult);
    if (def.damage && !cell.cooldown) {
      const target=nearest(game.tissue.filter(t=>compatible(cell,t)&&distance(cell,t)<=def.range),cell);
      if (target) {
        cell.cooldown=def.interval*mult;
        cell.effect=.25;
        target.hp-=def.damage;
        game.fx('zap',target,cell);
        if (target.hp<=0) {
          target.dead=true; target.infected=false;
          addCorpse(game,target,'tissue',7);
          game.kills++;
          game.metrics.eliminate('infected',cell===game.player&&!game.allAI,cell.type);
          game.fx('pop',target);
        }
      }
    }
    if (cell.type==='plasma' && !cell.cooldown) {
      cell.cooldown=def.interval*mult;
      emitAntibody(game,cell);
    }
    cell.harm=Math.max(0,cell.harm-dt);
    if (!cell.harm) {
      let crowd=0, toxins=0;
      for (const g of game.germs) {
        if (g.type==='virus'||g.dead||g.caught) continue;
        const d=distance(g,cell);
        if (d<=RULES.crowdRadius) crowd++;
        if (g.type==='toxin'&&d<=RULES.toxinRange+cell.r) toxins++;
      }
      const damage=(crowd>=RULES.crowdCount?RULES.crowdDamage+Math.min(4,crowd-RULES.crowdCount):0)
        +Math.min(3,toxins)*RULES.toxinHit;
      if (damage) {
        cell.hp=Math.max(0,cell.hp-damage);
        cell.harm=RULES.harmInterval;
        game.fx('hit',cell);
      }
      if (cell.hp<=0) loseCell(game,cell);
    }
  }
  for (const a of game.antibodies) {
    a.life-=dt;
    const t=a.target;
    if (t && !t.dead && !t.caught && !t.shield && !t.neutralUntil) {
      if (distance(a,t)<t.r+3) {
        if (t.type==='virus'&&a.antigen===t.antigen) {
          t.neutralUntil=game.time+RULES.neutralizedTime;
          t.neutralizedByPlayer=a.byPlayer;game.metrics.totals.neutralized++;
        }
        if (t.type!=='virus') t.shield=true;
        a.life=0; game.fx('mark',t);
        continue;
      }
      const direction=unit(t.x-a.x,t.y-a.y);
      a.dx=direction.x; a.dy=direction.y;
    }
    a.x+=a.dx*RULES.antibodySpeed*dt; a.y+=a.dy*RULES.antibodySpeed*dt;
  }
}