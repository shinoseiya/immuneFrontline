import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../js/game.js';
import { updateObjective, stageOutcome } from '../js/objectives.js';
import { makeCell, loseCell } from '../js/cells.js';
import { infect, spawnGerm } from '../js/pathogens.js';
import { tickCombat } from '../js/combat.js';
import { CELLS } from '../js/config.js';

test('skin loss comes from deep penetration, never from surface bacterial count',()=>{
  const game=new Game(0), edge=game.stage.wound.deepY;
  game.germs=Array.from({length:42},()=>({type:'normal',x:180,y:edge-2}));
  updateObjective(game,2);
  assert.equal(game.health,100);
  assert.equal(stageOutcome(game),null);
  game.germs.forEach(g=>g.y=edge+2);
  updateObjective(game,1);
  assert.ok(game.health<0);
  assert.equal(stageOutcome(game),'deep');
});
test('platelets can seal only after arrival with low wound pressure and no deep bacteria',()=>{
  const g=new Game(0), wound=g.stage.wound;
  g.germs=[{type:'normal',x:180,y:69}];
  g.time=wound.plateletStart+wound.plateletTravel-.5;
  updateObjective(g,wound.sealTime);
  assert.equal(g.objective.seal,0);
  g.time++;
  g.germs.push({type:'normal',x:170,y:wound.deepY+1});
  updateObjective(g,wound.sealTime);
  assert.equal(g.objective.seal,0);
  g.germs.pop();
  g.incursions=[[g.time+2,'normal',3]];
  updateObjective(g,wound.sealTime);
  assert.equal(stageOutcome(g),'win');
  assert.equal(g.incursions.length,0);
  const count=g.germs.length;
  g.result=stageOutcome(g);g.tick(2);
  assert.equal(g.germs.length,count);
});
test('skin hands control to another cell when the current one dies',()=>{
  const g=new Game(0);
  const replacement=makeCell(g,'neut',112,223,true);
  loseCell(g,g.player);g.tick(1/60);
  assert.equal(g.result,null);
  assert.equal(g.player,replacement);
});
test('viral impact changes gradually and local tissue repairs once safe',()=>{
  const g=new Game(1);
  g.germs=[];g.tissue.forEach(t=>{t.dead=false;t.infected=false;});
  const tile=g.tissue[2];
  infect(g,tile);
  assert.equal(g.health,100);
  updateObjective(g,.1);
  assert.ok(g.health>=99.7&&g.health<100);
  tile.infected=false;tile.dead=true;
  const nearby=spawnGerm(g,'virus',tile.x,tile.y);
  updateObjective(g,g.stage.tissueRules.repairTime);
  assert.ok(tile.dead&&tile.repair===0);
  nearby.neutralUntil=4;
  const inTile=makeCell(g,'neut',tile.x,tile.y);
  updateObjective(g,g.stage.tissueRules.repairTime);
  assert.ok(tile.dead&&tile.repair===1);
  inTile.x=175;inTile.y=285;nearby.dead=true;
  updateObjective(g,1);
  assert.ok(!tile.dead&&g.objective.restored===1);
});
test('viral structural failure needs sustained low tissue function',()=>{
  const g=new Game(1);
  g.tissue.forEach(t=>{t.infected=true;});
  g.health=54;
  updateObjective(g,g.stage.tissueRules.criticalTime-.5);
  assert.equal(stageOutcome(g),null);
  updateObjective(g,1);
  assert.equal(stageOutcome(g),'tissue');
});
test('phagocytosis uses the larger capacity and leaves enough for repeated contact',()=>{
  const g=new Game(0);g.germs=[];
  assert.equal(g.player.capacity,20);
  assert.equal(CELLS.neut.speed,62);
  for(let i=0;i<5;i++) {
    spawnGerm(g,'normal',g.player.x,g.player.y);
    tickCombat(g,.016);g.time+=.23;tickCombat(g,.23);
  }
  assert.equal(g.kills,5);
  assert.equal(g.player.capacity,15);
});