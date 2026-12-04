import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../js/game.js';
import { editSupply,supplyRate,tickSupply } from '../js/supply.js';
import { loseCell,makeCell,startExhaustion } from '../js/cells.js';
import { spawnGerm } from '../js/pathogens.js';
import { tickCombat } from '../js/combat.js';
import { tickAI } from '../js/ai.js';

function scenario() {
  const game=new Game(0);
  Object.assign(game.red,game.nav.open(game.stage.rescue));
  game.tick(1/60);assert.ok(game.swap());game.germs=[];game.indexSpace();
  return game;
}
test('continuous supply uses phase-relative independent rates and fractional intervals',()=>{
  const game=scenario(),[neut,macro,helper,plasma]=game.supply;
  const t=game.fightAt;
  for(const [offset,expected] of [[0,1],[10,2],[20,3],[45,4]]) {
    game.time=t+offset;assert.equal(supplyRate(game,neut),expected);
  }
  game.time=t+60;
  assert.equal(supplyRate(game,macro),2);assert.equal(supplyRate(game,helper),.2);assert.equal(supplyRate(game,plasma),0);
  tickSupply(game,helper);assert.equal(helper.supplied,1);
  game.time=t+64.9;tickSupply(game);assert.equal(helper.supplied,1);
  game.time=t+65;tickSupply(game);assert.equal(helper.supplied,2);
});
test('caps release only when slots free and supply does not accumulate backlog',()=>{
  const game=scenario(),stream=game.supply[0];
  editSupply(game,stream,{start:0,rate:2,cap:3});tickSupply(game);
  assert.equal(stream.supplied,0);
  game.time+=20;game.allies[1].capacity=0;startExhaustion(game,game.allies[1]);tickSupply(game);
  assert.equal(stream.supplied,1);tickSupply(game);assert.equal(stream.supplied,1);
});
test('guidance acquires nearby allies, retains tether, and releases distant cells',()=>{
  const game=scenario(),leader=game.player,ally=game.allies.find(c=>c!==leader);
  Object.assign(ally,{x:leader.x+40,y:leader.y});
  game.indexSpace();tickAI(game,1/60);assert.ok(ally.guided);
  Object.assign(ally,{x:leader.x+110,y:leader.y});
  game.indexSpace();tickAI(game,1/60);assert.ok(ally.guided);
  Object.assign(ally,{x:leader.x,y:leader.y-175});
  game.indexSpace();tickAI(game,1/60);assert.ok(!ally.guided);
});
test('macro consumes corpses without using bacterial capacity and reduces local inflammation',()=>{
  const game=scenario(),mac=makeCell(game,'macro',170,2575),dead=makeCell(game,'neut',170,2575);
  game.player=mac;loseCell(game,dead);
  Object.assign(game.corpses[0],{x:mac.x,y:mac.y});
  const i=game.nav.node(mac,true);game.front.inflammation[i]=.9;
  game.indexSpace();tickCombat(game,1/60);assert.equal(mac.meal.food,game.corpses[0]);
  game.time=mac.meal.done;tickCombat(game,1/60);
  assert.ok(game.corpses[0].dead);assert.equal(mac.capacity,20);assert.ok(game.front.inflammation[i]<.9);
});
test('antibody makes capsules cheaper and a nearby helper shortens meal',()=>{
  const game=scenario(),p=game.player;
  game.allies=[p];
  const germ=spawnGerm(game,'capsule',p.x,p.y);germ.shield=true;
  makeCell(game,'helper',p.x,p.y);
  game.indexSpace();tickCombat(game,1/60);
  assert.equal(p.capacity,7);
  assert.ok(Math.abs(p.meal.done-game.time-.8*.75*.78)<1e-7);
});