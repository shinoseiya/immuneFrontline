import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { Game } from '../js/game.js';
import { distance,unit } from '../js/geometry.js';
import { stageOutcome } from '../js/objectives.js';
import { spawnGerm } from '../js/pathogens.js';
import { loseCell } from '../js/cells.js';
import { tickCombat } from '../js/combat.js';

function drive(seed=12237) {
  const g=new Game(0,{seed});
  for(let i=0;i<3000&&g.phase==='escape'&&!g.result;i++) {
    const p=g.player,t=g.nav.toward(p,g.stage.rescue,p.r);
    g.tick(1/60,unit(t.x-p.x,t.y-p.y));
  }
  return g;
}
test('fixed five-screen map has reachable loops and blood entrance; world updates outside camera',()=>{
  const g=drive(),nav=g.nav,goal=nav.node(g.stage.rescue,true);
  const path=nav.field(goal);
  assert.equal(g.phase,'handoff');
  assert.ok(path[nav.node(g.stage.start,true)]>190);
  const total=nav.reachable.reduce((a,b)=>a+b,0);
  const edges=nav.links.reduce((a,b)=>a+b.length,0)/2;
  assert.ok(edges>total&&total>1900);
  assert.ok(g.germs.length>g.initialCount);
  assert.ok(g.germs.some(x=>x.y<g.camera));
  assert.ok(g.germs.every(x=>path[nav.node(x,true)]>=0));
});
test('rescue requires manual swap and keeps bacteria identities and split times',()=>{
  const g=drive(),germs=g.germs.map(x=>[x.id,x.x,x.y,x.split]),front=g.front;
  assert.equal(g.fightAt,null);assert.equal(g.player.type,'red');assert.ok(g.nearest);
  assert.ok(g.swap());assert.equal(g.player.type,'neut');assert.equal(g.phase,'fight');
  assert.equal(g.front,front);assert.deepEqual(g.germs.map(x=>[x.id,x.x,x.y,x.split]),germs);
  assert.equal(g.fightCount,germs.length);assert.ok(!g.allies.includes(g.red));
});
test('meal locks movement, reserves prey, survives handoff, and credits the initiator',()=>{
  const g=drive();g.swap();
  const p=g.player, backup=g.allies.find(c=>c!==p);
  Object.assign(backup,{x:p.x+14,y:p.y});g.germs=[];
  const germ=spawnGerm(g,'normal',p.x,p.y);
  g.indexSpace();tickCombat(g,1/60);
  assert.equal(germ.caught,p);
  const before={x:p.x,y:p.y},deadline=p.meal.done;
  g.tick(1/60,{x:1,y:0});assert.equal(distance(before,p),0);
  g.time=g.swapAt;assert.ok(g.swap());assert.equal(g.player,backup);
  assert.equal(p.meal.done,deadline);
  g.time=deadline;g.indexSpace();tickCombat(g,1/60);
  assert.equal(germ.dead,true);assert.equal(g.metrics.totals.playerCleared,1);
});
test('dead holders release bacteria and exhausted cells do not regenerate',()=>{
  const g=drive();g.swap();const p=g.player;
  g.germs=[];p.capacity=1;
  const germ=spawnGerm(g,'normal',p.x,p.y);g.indexSpace();tickCombat(g,1/60);
  assert.ok(p.exhaustedUntil>g.time+14);assert.equal(p.capacity,0);
  loseCell(g,p,'exhaustion');assert.equal(germ.caught,undefined);assert.equal(germ.dead,false);
  assert.equal(stageOutcome(g),'leader-loss');
});
test('win requires zero live bacteria, including reserved germs and ingress deadlines',()=>{
  const g=drive();g.swap();
  g.germs=[{caught:g.player}];assert.equal(stageOutcome(g),null);
  g.germs=[];g.time=12;assert.equal(stageOutcome(g),null);
  g.time=30;assert.equal(stageOutcome(g),null);
  g.bossAt=null;
  assert.equal(stageOutcome(g),'win');
});
test('same seed gives the same time, spawn positions and growth at handoff',()=>{
  const a=drive(912),b=drive(912);
  assert.equal(a.time,b.time);
  assert.deepEqual(a.germs.map(x=>[x.x,x.y,x.split]),b.germs.map(x=>[x.x,x.y,x.split]));
});
test('all runtime modules are precached',()=>{
  const root=new URL('../',import.meta.url),sw=fs.readFileSync(new URL('sw.js',root),'utf8');
  for(const name of fs.readdirSync(new URL('js/',root))) assert.ok(sw.includes('./js/'+name),name);
});