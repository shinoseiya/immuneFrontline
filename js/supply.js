import { CELLS } from './config.js';
import { makeCell, supplyActive } from './cells.js';

export function makeStreams(stage) {
  return stage.reinforcements.map(config=>({
    ...config, next:config.start, lastAt:null, supplied:0, cursor:0
  }));
}
export function slots(game,stream) {
  return Math.max(0,stream.cap-game.allies.filter(c=>c.type===stream.type&&supplyActive(c)).length);
}
export function supplyState(game,stream) {
  if (game.time<stream.start) return 'waiting';
  if (stream.end!==undefined&&game.time>=stream.end) return 'ended';
  return slots(game,stream)?'active':'full';
}
export function editSupply(game,stream,settings) {
  Object.assign(stream,settings);
  stream.next=Math.max(game.time,stream.start,stream.lastAt===null?0:stream.lastAt+stream.interval);
}
export function tickSupply(game,force=null) {
  for (const stream of force?[force]:game.supply) {
    if (!force&&(game.time+1e-8<stream.next||(stream.end!==undefined&&game.time>=stream.end))) continue;
    const count=Math.min(stream.count,slots(game,stream));
    if (!count) continue;
    const first=stream.supplied===0;
    const points=stream.points??game.stage.entries??[game.stage.entry];
    let arrivalPoint;
    for (let i=0;i<count;i++) {
      const cursor=stream.cursor++, point=points[cursor%points.length];
      const offset=(Math.floor(cursor/points.length)%3-1)*7;
      makeCell(game,stream.type,point.x+offset,point.y,true);
      arrivalPoint??=point;
    }
    stream.supplied+=count;
    stream.lastAt=game.time;
    stream.next=Math.max(stream.start,game.time+stream.interval);
    game.metrics.reinforce(stream.type,count);
    if (first) {
      if (!(game.arrivalUntil>game.time)) game.arrivalNames=[];
      game.arrivalNames.push(CELLS[stream.type].name+' が参戦');
      game.arrivalUntil=game.time+3;
      game.fx('arrival',arrivalPoint);
    }
  }
}