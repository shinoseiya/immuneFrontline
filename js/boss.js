import { distance } from './geometry.js';
import { killGerm,spawnGerm } from './pathogens.js';
import { startExhaustion } from './cells.js';

export function tickBoss(game) {
  if(game.phase!=='fight') return;
  const {rules,stage,nav}=game;
  if(game.bossAt!==null) {
    const gathered=game.germs.filter(germ=>!germ.dead&&!germ.caught&&distance(germ,stage.source)<=rules.bossGatherRadius);
    if(game.time<game.bossAt&&gathered.length<rules.bossCluster) return;
    const position=nav.open({x:stage.source.x,y:stage.source.y+64});
    const boss=spawnGerm(game,'boss',position.x,position.y,true);
    if(!boss) return;
    const merged=gathered.slice(0,rules.bossCluster);
    for(const germ of merged) germ.dead=true;
    game.metrics.totals.merged+=merged.length;
    game.metrics.totals.bacteriaBorn++;
    game.bossAt=null;
    game.boss=boss;
    boss.power=rules.bossPower;boss.maxPower=rules.bossPower;boss.engaged=false;
    boss.nextPulse=game.time;boss.nextRunner=game.time+2.5;boss.runnerIndex=0;
    game.announce('傷口にボス出現！ 仲間を集めて貪食',5);
    game.fx('arrival',boss);
  }
  const boss=game.boss;
  if(!boss||boss.dead||game.time<boss.nextRunner) return;
  boss.nextRunner=game.time+rules.bossSpawnInterval;
  const side=boss.runnerIndex%2===0?1:-1;
  const exit=nav.open({x:boss.x+side*24,y:boss.y+27});
  const runner=spawnGerm(game,'runner',exit.x,exit.y,true);
  if(runner) {
    runner.colony=stage.colonies[boss.runnerIndex++%stage.colonies.length];
    game.metrics.totals.bacteriaBorn++;
    game.metrics.totals.runnersBorn++;
    game.fx('split',boss,runner);
  }
}

export function attackBoss(game) {
  const boss=game.boss;
  if(!boss||boss.dead||game.time<boss.nextPulse) return;
  const {rules,nav}=game;
  const team=game.allies.filter(cell=>!cell.dead&&!cell.meal&&cell.capacity>0&&
    distance(cell,boss)<=rules.bossReach&&nav.visible(cell,boss));
  const byPlayer=!game.allAI&&team.includes(game.player);
  if(team.length<2||(!boss.engaged&&!byPlayer)) return;
  boss.engaged=true;
  boss.nextPulse=game.time+rules.bossPulse;
  for(const cell of team) {
    const cost=Math.min(2,cell.capacity,boss.power);
    if(!cost) break;
    cell.capacity-=cost;boss.power-=cost;
    game.metrics.charged(game,cell,boss,cost);
    cell.effect=Math.max(cell.effect,.35);startExhaustion(game,cell);
  }
  game.fx('eat',boss);
  if(boss.power===0) {
    killGerm(game,boss,byPlayer);
    game.announce('ボス撃破！ 残った細菌を掃討',4);
  }
}
