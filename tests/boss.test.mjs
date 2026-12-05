import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {center} from '../js/maze.js';
import {distance} from '../js/geometry.js';
import {makeCell} from '../js/cells.js';
import {attackBoss,tickBoss} from '../js/boss.js';
import {phagoCost} from '../js/combat.js';
import {spawnGerm,tickPathogens} from '../js/pathogens.js';

test('uncontrolled red cells run and split the bacteria targets',()=>{
  const g=new Game();
  const initial=g.redCells.map(cell=>({y:cell.y}));
  g.tick(1/60);
  const targets=new Set(g.germs.filter(germ=>germ.type==='tracker').map(germ=>germ.targetRed));
  assert.ok(targets.size>1&&[...targets].some(cell=>cell!==g.red));
  const companionSpeed=g.defs.red.speed*g.rules.redCompanionSpeedFactor;
  assert.ok(companionSpeed<g.defs.red.speed);
  for(let i=0;i<120;i++) {
    const before=g.redCells.slice(1).map(({x,y})=>({x,y}));
    g.tick(1/60);
    for(const [j,cell] of g.redCells.slice(1).entries()) {
      assert.ok(distance(before[j],cell)<=companionSpeed/60+1e-6);
    }
  }
  assert.equal(g.red.y,initial[0].y);
  assert.ok(g.redCells.slice(1).every((cell,i)=>cell.y>initial[i+1].y+70));
});

test('a tracker divides into a fast line-of-sight chaser',()=>{
  const g=new Game(0,{rules:{initial:0,redCompanions:0,entryUntil:0}});
  const p=center([12,11]);
  const tracker=spawnGerm(g,'tracker',p.x,p.y,true);
  tracker.split=0;
  g.indexSpace();
  tickPathogens(g,1/60);
  const child=g.germs.find(germ=>germ!==tracker);
  assert.ok(child);
  assert.equal(child.type,'normal');
  assert.equal(child.behavior,'pursue');
  assert.equal(g.rules.trackerSpeed,g.defs.red.speed);
});

test('a local cluster fuses into a boss ahead of the assembly deadline',()=>{
  const g=new Game(0,{rules:{initial:0}});
  g.phase='fight';g.fightAt=0;g.bossAt=12;
  const w=g.stage.source;
  const group=Array.from({length:6},(_,i)=>spawnGerm(g,'normal',w.x-25+10*i,w.y+48));
  const distant=spawnGerm(g,'normal',g.stage.rescue.x,g.stage.rescue.y);
  tickBoss(g);
  assert.ok(g.boss&&group.every(germ=>germ.dead));
  assert.equal(distant.dead,false);
  assert.equal(g.metrics.totals.merged,6);
  assert.equal(g.bossAt,null);
});

function arena() {
  const g=new Game(0,{rules:{initial:0}});
  g.phase='fight';g.fightAt=0;g.bossAt=0;
  tickBoss(g);
  return g;
}

test('a boss requires a team and spends exactly 100 combined feeding power',()=>{
  const g=arena(),boss=g.boss;
  const leader=makeCell(g,'neut',boss.x,boss.y);
  g.player=leader;
  assert.equal(phagoCost(g,leader,boss),Infinity);
  attackBoss(g);
  assert.equal(boss.power,100);
  assert.equal(leader.capacity,8);
  for(let i=0;i<5;i++) makeCell(g,'macro',boss.x+12,boss.y);
  for(let i=0;i<20&&!boss.dead;i++){
    attackBoss(g);g.time+=g.rules.bossPulse;
  }
  assert.equal(boss.power,0);
  assert.ok(boss.dead);
  assert.equal(g.metrics.totals.charged,100);
});

test('the boss takes no damage or capacity before the player joins a pulse',()=>{
  const g=arena(),boss=g.boss;
  const player=makeCell(g,'neut',g.stage.rescue.x,g.stage.rescue.y);
  g.player=player;
  const allies=[makeCell(g,'neut',boss.x,boss.y),makeCell(g,'macro',boss.x+12,boss.y)];
  for(let i=0;i<3;i++) {attackBoss(g);g.time+=g.rules.bossPulse;}
  assert.equal(boss.engaged,false);
  assert.equal(boss.power,100);
  assert.deepEqual(allies.map(cell=>cell.capacity),[8,20]);
  assert.equal(g.metrics.totals.charged,0);

  Object.assign(player,{x:boss.x,y:boss.y});
  g.allAI=true;
  attackBoss(g);
  assert.equal(boss.power,100);
  assert.equal(player.capacity,8);

  g.allAI=false;
  attackBoss(g);
  assert.equal(boss.engaged,true);
  assert.equal(boss.power,94);
  assert.equal(player.capacity,6);
  assert.deepEqual(allies.map(cell=>cell.capacity),[6,18]);
  Object.assign(player,g.stage.rescue);
  g.time+=g.rules.bossPulse;
  attackBoss(g);
  assert.equal(boss.power,90);
  assert.equal(player.capacity,6);
});

test('the boss dispatches runners that migrate and divide faster at colonies',()=>{
  const g=arena(),boss=g.boss;
  g.time=boss.nextRunner;
  tickBoss(g);
  const runner=g.germs.find(germ=>germ.type==='runner');
  assert.ok(runner&&runner.colony.y>boss.y);
  const original=runner.y;
  for(let i=0;i<1800&&!runner.settled;i++){
    g.time+=1/60;
    g.indexSpace();
    tickPathogens(g,1/60);
  }
  assert.ok(runner.settled&&runner.y>original+100);
  assert.ok(distance(runner,runner.colony)<12);
  assert.ok(runner.split-g.time<=g.rules.colonyDivision+g.rules.divisionJitter);
  runner.split=g.time;
  tickPathogens(g,1/60);
  assert.ok(g.germs.some(germ=>germ!==runner&&germ.settled));
});