import { CELLS, RULES } from './config.js';
import { nearPoint } from './geometry.js';
export function makeCell(game,type,x,y,hold=false) {
  const def=CELLS[type];
  const pos=nearPoint(game.tissue,x,y,def.r,game.random);
  const cell={ ...pos, id:game.id++, type, r:def.r, hp:def.hp, capacity:def.capacity,
    antigen:game.stage.antigen, cooldown:0, harm:0, effect:0, moving:false,
    dead:false, exhaustedUntil:null, cleanupAt:0, born:game.time, lastBacteriaMeal:null, travelSinceMeal:0,
    arrival:hold?game.time+(type==='neut'?RULES.neutSpawnHold:RULES.aiSpawnHold):game.time, planAt:0, route:[] };
  game.allies.push(cell);
  return cell;
}
export function ability(cell,stage) {
  const def=CELLS[cell.type];
  if (def.capacity) {
    const virus=cell.type==='neut' && stage.virusCleanup;
    return (virus?'回収':'貪食')+' '+cell.capacity+' / '+def.capacity;
  }
  if (cell.type==='helper') return '支援範囲展開中';
  return cell.cooldown>.04 ? '準備 '+cell.cooldown.toFixed(1)+'秒' : def.role;
}
export function cellState(cell) {
  if (cell.dead) return 'dead';
  if (cell.exhaustedUntil!==null) return 'exhausted';
  if (cell.meal) return 'feeding';
  return cell.moving?'moving':'normal';
}
export function supplyActive(cell) {
  return !cell.dead&&(cell.type!=='neut'||cell.capacity>0);
}
export function lowCapacity(cell) {
  return cell.type==='neut' && cell.capacity<=RULES.neutLowCapacity;
}
export function startExhaustion(game,cell) {
  if (cell.type!=='neut' || cell.capacity!==0 || cell.exhaustedUntil!==null || cell.dead) return;
  cell.exhaustedUntil=game.time+RULES.neutExhaustionTime;
  cell.route=[]; cell.focus=null;
}
export function cellSpeed(cell) {
  return CELLS[cell.type].speed*(cellState(cell)==='exhausted'?RULES.neutExhaustedSpeed:1);
}
export function addCorpse(game,{x,y},type,r) {
  game.corpses.push({x,y,r,corpse:true,id:game.id++,type,born:game.time});
}
export function agedCorpse(game,corpse) {
  return !corpse.dead && game.time-corpse.born>=RULES.corpseGrace;
}
export function loseCell(game,cell,cause='combat') {
  if (cell.dead) return;
  cell.hp=0; cell.dead=true; cell.moving=false; cell.route=[]; cell.focus=null;
  if (cell.meal) {
    delete cell.meal.food.caught;
    delete cell.meal;
  }
  addCorpse(game,cell,cell.type,cell.r*.72);
  game.metrics.death(cell,cause);
  game.fx('loss',cell);
}