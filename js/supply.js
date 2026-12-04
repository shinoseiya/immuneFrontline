import { makeCell,supplyActive } from './cells.js';
export function makeStreams(stage) {
  return stage.reinforcements.map(s=>({...s,curve:s.curve.map(row=>row.slice()),last:null,next:null,supplied:0,cursor:0}));
}
export function supplyRate(game,stream) {
  if(game.phase!=='fight') return 0;
  const elapsed=game.time-game.fightAt;
  let rate=0;
  for(const [start,value] of stream.curve) if(elapsed+1e-8>=start) rate=value;
  return rate;
}
export function slots(game,stream) {
  return Math.max(0,stream.cap-game.allies.filter(c=>c.type===stream.type&&supplyActive(c)).length);
}
export function supplyState(game,stream) {
  if(!supplyRate(game,stream)) return 'waiting';
  return slots(game,stream)?'active':'full';
}
export function editSupply(game,stream,settings) {
  stream.curve=[[settings.start,settings.rate]];
  stream.cap=settings.cap;
  stream.next=null;
}
export function tickSupply(game,force=null) {
  if(game.phase!=='fight') return;
  for(const stream of force?[force]:game.supply) {
    const rate=supplyRate(game,stream);
    if((!rate&&!force)||!slots(game,stream)) continue;
    const due=stream.last===null?game.fightAt:stream.last+1/(rate||1);
    stream.next=Math.max(game.time,due);
    if(!force&&game.time+1e-8<due) continue;
    const point=game.stage.entries[stream.cursor++%game.stage.entries.length];
    const drift=(Math.floor(stream.cursor/game.stage.entries.length)%3-1)*8;
    makeCell(game,stream.type,point.x+drift,point.y);
    if(!stream.supplied) game.announce(game.defs[stream.type].name+'が参戦');
    stream.supplied++;
    stream.last=game.time;
    game.metrics.reinforce(game,stream.type);
  }
}