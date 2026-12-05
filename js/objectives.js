import {distance} from './geometry.js';
import {makeCell} from './cells.js';
export function checkRescue(game) {
  if(game.phase!=='escape'||game.red.dead||distance(game.red,game.stage.rescue)>game.stage.rescueRadius) return;
  game.escapeAt=game.time;
  game.phase='handoff';
  const {x,y}=game.stage.rescue;
  const near=makeCell(game,'neut',game.red.x+20,game.red.y+13);
  if(!game.nav.visible(game.red,near,0)||distance(game.red,near)>game.rules.swapRadius) {
    near.x=game.red.x;near.y=game.red.y;
  }
  for(const dx of [-25,25]) makeCell(game,'neut',x+dx,y+38);
  game.announce('好中球が到着！ 近くで交代',4);
  game.fx('arrival',near);
}
export function stageOutcome(game) {
  if(game.health<=0) return 'tissue';
  if(game.phase!=='fight') return game.red.dead?'escape-loss':null;
  if(game.player.dead) return 'leader-loss';
  if(game.bossAt===null&&!game.germs.length&&game.time+1e-8>=game.rules.entryUntil&&!game.allies.some(c=>c.meal&&!c.meal.food.corpse)) return 'win';
  return null;
}