import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../js/game.js';
import { CELLS, RULES } from '../js/config.js';
import { updateFront } from '../js/front.js';
import { loseCell, startExhaustion, supplyActive } from '../js/cells.js';
import { tickSupply, editSupply, supplyState } from '../js/supply.js';
import { spawnGerm } from '../js/pathogens.js';
import { tickCombat } from '../js/combat.js';
import { battleLog } from '../js/metrics.js';

const create=(index=0)=>new Game(index,{random:()=>.45});
const stream=(game,type)=>game.supply.find(s=>s.type===type);
test('independent schedules, overlapping recruitment, stage-specific cells and vessel entries',()=>{
  const g=create(1), skin=create();
  assert.equal(stream(skin,'nk'),undefined);
  assert.equal(stream(skin,'killer'),undefined);
  g.time=10;tickSupply(g);
  assert.equal(stream(g,'neut').supplied,3);
  const newCells=g.allies.filter(c=>c!==g.player);
  assert.equal(new Set(newCells.map(c=>Math.round(c.x/40))).size,3);
  for(const t of [15,20,30,60,90,120,140,160]) {
    for(const cell of g.allies) if(cell!==g.player) loseCell(g,cell);
    g.time=t;tickSupply(g);
  }
  assert.equal(stream(g,'neut').lastAt,160);
  assert.equal(stream(g,'macro').lastAt,160);
  assert.equal(stream(g,'nk').lastAt,160);
  assert.equal(stream(g,'killer').lastAt,160);
  assert.ok(stream(g,'helper').supplied>0);
  assert.ok(stream(g,'plasma').supplied>0);
});
test('active cap skips backlogs, exhaustion releases a slot, and dead units do not occupy slots',()=>{
  const g=create(), neut=stream(g,'neut');
  g.time=10;editSupply(g,neut,{cap:3});
  tickSupply(g);
  assert.equal(neut.supplied,2);
  g.time=24;tickSupply(g);
  assert.equal(supplyState(g,neut),'full');
  assert.equal(neut.supplied,2);
  const cell=g.allies[1];
  cell.capacity=0;startExhaustion(g,cell);tickSupply(g);
  assert.equal(neut.supplied,3);
  assert.equal(neut.next,29);
  assert.equal(g.allies.filter(supplyActive).length,3);
  loseCell(g,g.allies[2]);g.time=29;tickSupply(g);
  assert.equal(neut.supplied,4);
});
test('configuration changes observe start, next interval, quantities, and end',()=>{
  const g=create(), neut=stream(g,'neut');
  editSupply(g,neut,{start:3,count:2,interval:6,cap:10,end:12});
  g.time=2;tickSupply(g);assert.equal(neut.supplied,0);
  g.time=3;tickSupply(g);assert.equal(neut.supplied,2);
  g.time=9;tickSupply(g);assert.equal(neut.supplied,4);
  g.time=15;tickSupply(g);assert.equal(neut.supplied,4);
  assert.equal(supplyState(g,neut),'ended');
});
test('front reports an affected area and clears once threats are gone',()=>{
  const g=create();
  assert.ok(g.front.area>0&&g.front.reach>0);
  g.time=1;g.germs=[];updateFront(g);
  assert.equal(g.front.area,0);
  assert.equal(g.front.reach,0);
});
test('charge and attribution follow the cell at meal start and preserve unused losses',()=>{
  const g=create(), p=g.player;
  g.germs=[];
  const germ=spawnGerm(g,'normal',p.x,p.y);
  tickCombat(g,.01);
  assert.equal(g.metrics.cells.neut.charged,1);
  g.allAI=true;g.time=RULES.phagoTime+.05;tickCombat(g,.05);
  assert.ok(germ.dead);assert.equal(g.metrics.totals.playerCleared,1);
  loseCell(g,p);assert.equal(g.metrics.totals.unusedDeaths,1);
  assert.equal(g.metrics.totals.unusedCapacity,CELLS.neut.capacity-1);
});
test('metrics are sampled every ten seconds and a clear still ignores remaining corpses',()=>{
  const g=create(1);
  g.germs=[];g.tissue.forEach(t=>{t.infected=false;});
  g.incursions=[[13,'virus',1]];
  for(let i=0;i<720;i++) g.tick(1/60);
  assert.deepEqual(g.metrics.records.map(r=>Math.round(r.time)),[0,10]);
  const log=JSON.parse(JSON.stringify(battleLog(g)));
  assert.equal(log.stage,'virus');assert.equal(log.streams.length,6);
  const stats=log.records.at(-1);
  assert.ok(Math.abs(stats.rates.capacity-2.4)<1e-8);
  assert.ok(stats.nominal>=4.8);
  loseCell(g,g.allies.find(c=>c!==g.player));
  g.incursions=[];g.tick(1/60);
  assert.equal(g.result,'win');assert.ok(g.corpses.length);
});