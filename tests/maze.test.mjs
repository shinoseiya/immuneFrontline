import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {MAZE,TILE,center} from '../js/maze.js';
import {WORLD} from '../js/config.js';
import {distance,unit} from '../js/geometry.js';
import {makeCell} from '../js/cells.js';
import {spawnGerm} from '../js/pathogens.js';
import {updateFront} from '../js/front.js';

function traverse(links,start,allow=()=>true) {
  const depth=new Int16Array(links.length).fill(-1),queue=[start];depth[start]=0;
  for(const n of queue) for(const i of links[n]) if(depth[i]<0&&allow(i)) {depth[i]=depth[n]+1;queue.push(i);}
  return depth;
}
test('tile classes, floor connectivity and macrophage-clearance connectivity',()=>{
  const g=new Game(),{nav}=g, start=nav.tileAt(g.player.x,g.player.y);
  const floor=traverse(nav.floorLinks,start);
  for(let i=0;i<floor.length;i++) {
    assert.equal(floor[i]>=0,MAZE.tiles[i]!==TILE.wall,'floor tile '+i);
    const {x,y}=nav.points[i];
    if(nav.clear(x,y,g.defs.macro.r)) assert.ok(nav.reachable[i],'macrophage node '+i);
  }
  for(const code of Object.values(TILE)) assert.ok(MAZE.tiles.includes(code));
  const routes=nav.field(nav.node(g.stage.rescue,true));
  for(const p of [g.stage.source,...g.stage.entries,...MAZE.spawn,...g.stage.colonies]) {
    assert.ok(routes[nav.node(p)]>=0,'destination '+JSON.stringify(p));
  }
});
test('three distinct exits from the initial arena lead independently to rescue',()=>{
  const g=new Game(),{nav}=g, start=nav.node(g.player),end=nav.node(g.stage.rescue);
  const gated=col=>i=>Math.floor(i/nav.cols)!==23||Math.abs(i%nav.cols-col)<=2;
  const lengths=[5,15,24].map(col=>traverse(nav.links,start,gated(col))[end]);
  assert.ok(lengths.every(n=>n>0));
  assert.ok(new Set(lengths).size>=2);
});

test('the new side circuit offers two independent macrophage routes',()=>{
  const {nav}=new Game();
  const start=nav.node(center([3,52]),true),end=nav.node(center([8,61]),true);
  const bounds=i=>{const y=Math.floor(i/nav.cols),x=i%nav.cols;return y>=50&&y<=62&&x>=2&&x<=9;};
  const bypass=upper=>traverse(nav.links,start,i=>{
    const y=Math.floor(i/nav.cols),x=i%nav.cols;
    return bounds(i)&&(x!==6||(upper?y<=54:y>=60));
  })[end];
  assert.ok(bypass(true)>0);
  assert.ok(bypass(false)>0);
});
test('surface arena wall forces a turn and leaves two ways around',()=>{
  const {nav}=new Game();
  const above=center([17,71]),below=center([17,77]);
  assert.ok(!nav.visible(above,below,10));
  const a=nav.node(above,true),b=nav.node(below,true);
  for(const left of [true,false]) {
    const distance=traverse(nav.links,a,i=>{
      const y=Math.floor(i/nav.cols),x=i%nav.cols;
      return y>=65&&y<=78&&x>=8&&x<=21&&(y!==74||(left?x<15:x>18));
    })[b];
    assert.ok(distance>6,left?'left approach':'right approach');
  }
});

test('exact swept collision stops a diagonal at solid tissue corners',()=>{
  const {nav}=new Game();
  const a=center([15,26]),wall=center([10,25]);
  const actor={...a,r:10};
  const dir=unit(wall.x-a.x,wall.y-a.y);
  nav.move(actor,dir.x,dir.y,110,1);
  assert.ok(!nav.visible(a,wall,actor.r));
  assert.ok(nav.clear(actor.x,actor.y,actor.r));
  assert.ok(distance(a,actor)<distance(a,wall));
  const strip=[13,14,15,16,17].map(x=>center([x,35]));
  assert.ok(nav.visible(strip[1],strip[3],10));
});
test('infection follows tile neighbors and cannot jump over the wall between lanes',()=>{
  const g=new Game(),{nav}=g;
  g.germs=[];
  const a=center([15,32]);
  const b=center([19,32]);
  const source=spawnGerm(g,'normal',a.x,a.y);
  const n=nav.tileAt(source.x,source.y),other=nav.tileAt(b.x,b.y);
  assert.equal(MAZE.tiles[other],TILE.path);
  assert.ok(!nav.visible(source,b));
  g.time=.5;updateFront(g);
  assert.ok(g.front.density[n]>0);
  assert.equal(g.front.density[other],0);
  for(let i=0;i<g.front.density.length;i++) if(MAZE.tiles[i]===TILE.wall) assert.equal(g.front.density[i],0);
});
test('bacterial movement and division stay reachable across actual escape and counterattack',()=>{
  const g=new Game(0,{seed:12237});
  let samples=0;
  const dt=1/60;
  for(let i=0;i<60*60&&!g.result;i++) {
    const p=g.player,aim=g.phase==='escape'?g.nav.toward(p,g.stage.rescue,p.r):p;
    g.tick(dt,unit(aim.x-p.x,aim.y-p.y));
    if(g.phase==='handoff') assert.ok(g.swap());
    if(i%88===0) for(const germ of g.germs) {
      const n=g.nav.node(germ);
      assert.ok(n>=0&&g.nav.reachable[n]);
      assert.ok(g.nav.clear(germ.x,germ.y,WORLD.clearance));
      samples++;
    }
  }
  assert.equal(g.phase,'fight');
  assert.ok(samples>100&&g.metrics.totals.bacteriaBorn>0);
});
test('a fast chaser closes in on a straight and loses its sprint around a corner',()=>{
  const g=new Game();g.germs=[];g.nextIncursion=Infinity;
  Object.assign(g.red,center([15,24]));
  const pos=center([15,22]),germ=spawnGerm(g,'normal',pos.x,pos.y);
  germ.behavior='pursue';germ.split=Infinity;
  for(let i=0;i<187;i++) g.tick(1/60,{x:0,y:1});
  assert.ok(g.red.hp<g.defs.red.hp&&germ.sprinting);
  Object.assign(g.red,center([21,41]));
  Object.assign(germ,center([15,40]));
  assert.ok(!g.nav.visible(germ,g.red,germ.navR));
  germ.planAt=0;g.tick(1/60);
  assert.equal(germ.sprinting,false);
});
test('guided allies travel around a ninety-degree corner with the leader',()=>{
  const g=new Game();
  g.phase='fight';g.fightAt=0;g.germs=[];g.supply=[];g.rules.entryUntil=Infinity;
  Object.assign(g.player=makeCell(g,'neut',...Object.values(center([5,32]))),center([5,32]));
  const start=center([5,30]),ally=makeCell(g,'macro',start.x,start.y);
  const goal=center([8,48]);
  for(let i=0;i<300;i++) {
    const p=g.player,t=g.nav.toward(p,goal,p.r);
    g.tick(1/60,distance(p,goal)>4?unit(t.x-p.x,t.y-p.y):undefined);
  }
  assert.ok(distance(g.player,goal)<8);
  assert.ok(ally.guided&&ally.x>80&&ally.y>center([8,39]).y);
});
test('movement through crowded narrow passage remains possible',()=>{
  const g=new Game(),{nav}=g;
  const bottom=center([5,23]),top=center([5,35]);
  const macro=makeCell(g,'macro',bottom.x,bottom.y);
  for(let i=0;i<7;i++) makeCell(g,'neut',macro.x,macro.y+12+i*11);
  for(let i=0;i<240;i++) {
    const aim=nav.toward(macro,top,macro.r);
    const d=unit(aim.x-macro.x,aim.y-macro.y);
    nav.move(macro,d.x,d.y,60,1/60);
    if(distance(macro,top)<2) break;
  }
  assert.ok(distance(macro,top)<2);
});