import { RULES } from './config.js';
export function makeCell(game,type,x,y) {
  const d=game.defs[type],pos=game.nav.open({x,y});
  const cell={...pos,id:game.id++,type,r:d.r,hp:d.hp,capacity:d.capacity,born:game.time,
    exhaustedUntil:null,lastBacteriaMeal:null,travelSinceMeal:0,cooldown:0,harm:0,cleanupAt:0,effect:0,
    mode:'idle',guided:false,dead:false,moving:false,planAt:0};
  if(type!=='red') game.allies.push(cell);
  return cell;
}
export function ability(cell,game) {
  if(cell.meal) return (cell.meal.food.corpse?'死細胞処理中':'貪食中')+' '+Math.max(0,cell.meal.done-game.time).toFixed(1)+'秒';
  if(cell.exhaustedUntil!==null) return '消耗 · あと'+Math.max(0,Math.ceil(cell.exhaustedUntil-game.time))+'秒';
  const def=game.defs[cell.type];
  return def.capacity?'貪食 '+cell.capacity+' / '+def.capacity:def.role;
}
export function cellState(cell) {
  if(cell.dead) return 'dead';
  if(cell.exhaustedUntil!==null) return 'exhausted';
  if(cell.meal) return 'feeding';
  return cell.moving?'moving':'normal';
}
export function supplyActive(cell) {
  return !cell.dead&&cell.type!=='red'&&(cell.type!=='neut'||cell.capacity>0);
}
export function lowCapacity(cell) {return cell.type==='neut'&&cell.capacity<=RULES.neutLowCapacity;}
export function startExhaustion(game,cell) {
  if(cell.type!=='neut'||cell.capacity!==0||cell.exhaustedUntil!==null||cell.dead) return;
  cell.exhaustedUntil=game.time+game.rules.neutExhaustionTime;
  cell.guided=false;cell.focus=null;cell.mode='exhausted';
}
export function cellSpeed(game,cell) {
  return game.defs[cell.type].speed*(cell.exhaustedUntil===null?1:game.rules.neutExhaustedSpeed);
}
export function loseCell(game,cell,cause='combat') {
  if(cell.dead) return;
  cell.hp=0;cell.dead=true;cell.moving=false;cell.guided=false;
  if(cell.meal) {delete cell.meal.food.caught;delete cell.meal;}
  game.corpses.push({x:cell.x,y:cell.y,r:cell.r*.72,born:game.time,corpse:true,type:cell.type});
  game.metrics.death(cell,cause);
  game.fx('loss',cell);
}