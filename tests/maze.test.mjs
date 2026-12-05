import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {MAZE,TILE,center} from '../js/maze.js';
import {WORLD} from '../js/config.js';
import {distance,unit} from '../js/geometry.js';
import {makeCell} from '../js/cells.js';
import {spawnGerm} from '../js/pathogens.js';
import {updateFront} from '../js/front.js';
import {TiltSensor} from '../js/sensor.js';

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
  const gated=col=>i=>Math.floor(i/nav.cols)!==20||Math.abs(i%nav.cols-col)<=1;
  const lengths=[7,12,22].map(col=>traverse(nav.links,start,gated(col))[end]);
  assert.ok(lengths.every(n=>n>0));
  assert.ok(new Set(lengths).size>=2);
});

test('the repeated corridor loops each support independent routes around a wall',()=>{
  const {nav}=new Game();
  for(const [lane,row] of [[7,32],[17,82],[22,152],[12,192]]) {
    const start=nav.node(center([lane,row]),true);
    const end=nav.node(center([lane+5,row+5]),true);
    for(const upper of [true,false]) {
      const length=traverse(nav.links,start,i=>{
        const y=Math.floor(i/nav.cols),x=i%nav.cols;
        return x>=lane-1&&x<=lane+6&&y>=row-1&&y<=row+6&&
          (x!==lane+2||(upper?y<=row+1:y>=row+4));
      })[end];
      assert.ok(length>0);
    }
  }
});
test('the red cell starts at the plaza exit with a clear head start',()=>{
  for(const seed of [12237,237,509]) {
    const g=new Game(0,{seed});
    assert.ok(g.germs.every(b=>b.y<=g.red.y-48));
    for(let i=0;i<85;i++) g.tick(1/60,{x:0,y:1});
    assert.equal(g.red.hp,g.defs.red.hp);
    assert.ok(g.red.y>g.stage.start.y+100);
  }
});

test('exact swept collision stops a diagonal at solid tissue corners',()=>{
  const {nav}=new Game();
  const a=center([12,25]),wall=center([15,24]);
  const actor={...a,r:10};
  const dir=unit(wall.x-a.x,wall.y-a.y);
  nav.move(actor,dir.x,dir.y,110,1);
  assert.ok(!nav.visible(a,wall,actor.r));
  assert.ok(nav.clear(actor.x,actor.y,actor.r));
  assert.ok(distance(a,actor)<distance(a,wall));
  const strip=[23,24,25,26,27].map(x=>center([x,22]));
  assert.ok(nav.visible(strip[1],strip[3],10));
});
test('infection follows tile neighbors and cannot jump over the wall between lanes',()=>{
  const g=new Game(),{nav}=g;
  g.germs=[];
  const a=center([17,30]);
  const b=center([22,30]);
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
test('a faster chaser catches up without slow terrain but loses ground on a blue strip',()=>{
  const trial=slowGermSpeed=>{
    const g=new Game(0,{rules:{slowGermSpeed}});g.germs=[];g.nextIncursion=Infinity;
    Object.assign(g.red,center([12,22]));
    const germ=spawnGerm(g,'normal',g.red.x,g.red.y-17,true);
    germ.behavior='pursue';germ.split=Infinity;
    for(let i=0;i<36;i++) g.tick(1/60,{x:0,y:1});
    return {g,germ,gap:distance(g.red,germ)};
  };
  const ordinary=trial(1),slow=trial(.48);
  assert.ok(ordinary.germ.sprinting&&ordinary.gap<17);
  assert.ok(slow.gap>ordinary.gap+12);
  assert.equal(slow.g.red.y,ordinary.g.red.y);
  assert.ok(ordinary.g.red.hp<slow.g.red.hp);
});


test('a chaser runs at full speed to the last visible position before searching',()=>{
  const g=new Game(0,{rules:{initial:0,entryUntil:0,redCompanions:0}});
  Object.assign(g.red,center([16,27]));
  const p=center([13,27]);
  const germ=spawnGerm(g,'normal',p.x,p.y,true);
  germ.behavior='pursue';germ.split=Infinity;
  g.tick(1/60);
  assert.equal(germ.chaseState,'direct');
  const lastSeen={...germ.sighting};
  Object.assign(g.red,center([22,30]));
  assert.ok(!g.nav.visible(germ,g.red,germ.navR));
  const previous={x:germ.x,y:germ.y};
  g.tick(1/60);
  assert.equal(germ.chaseState,'trail');
  assert.deepEqual(germ.sighting,lastSeen);
  assert.ok(Math.abs(distance(germ,previous)*60-g.rules.chaseSpeed)<1e-6);
  for(let i=0;i<40&&germ.chaseState==='trail';i++) g.tick(1/60);
  assert.equal(germ.chaseState,'search');
  assert.ok(distance(germ,lastSeen)<4);
});

test('the route tracker reaches the red cell by going around a wall',()=>{
  const g=new Game(0,{rules:{initial:0,entryUntil:0,redCompanions:0}});
  Object.assign(g.red,center([22,30]));
  const p=center([17,30]);
  const germ=spawnGerm(g,'tracker',p.x,p.y,true);
  germ.split=Infinity;
  assert.ok(!g.nav.visible(germ,g.red,germ.navR));
  assert.ok(g.rules.trackerSpeed===g.defs.red.speed&&g.rules.trackerSpeed<g.rules.chaseSpeed);
  let turned=false;
  for(let i=0;i<150&&distance(germ,g.red)>16;i++) {
    const previous={x:germ.x,y:germ.y};
    g.tick(1/60);
    assert.ok(g.nav.visible(previous,germ,germ.navR));
    assert.ok(distance(previous,germ)<=g.rules.trackerSpeed/60+1e-6);
    turned||=germ.y<center([17,29]).y;
  }
  assert.ok(turned&&distance(germ,g.red)<=16);
  assert.equal(germ.chaseState,'route');
  assert.equal(new Game().germs.filter(germ=>germ.type==='tracker').length,3);
});

test('the first blue strip buys time to choose a turn',()=>{
  function escape(slowGermSpeed) {
    const g=new Game(0,{seed:12237,rules:{slowGermSpeed,redCompanions:0,trackerCount:1}});
    let arrival=null;
    const corner=center([12,27]);
    while(g.time<4&&!g.result) {
      const p=g.red;
      if(arrival===null&&distance(p,corner)<2) arrival=g.time;
      const waiting=arrival!==null&&g.time-arrival<.3;
      const next=g.nav.toward(p,arrival===null?corner:g.stage.rescue,p.r);
      g.tick(1/60,waiting?undefined:unit(next.x-p.x,next.y-p.y));
    }
    assert.ok(arrival!==null);
    return g.red.hp;
  }
  assert.equal(escape(.48),100);
  assert.ok(escape(1)<100);
});


test('a blue loop lets the red cell backtrack and shake a chaser',()=>{
  function escape(route) {
    const g=new Game(0,{rules:{initial:0,entryUntil:0}});
    Object.assign(g.red,center([9,32]));
    const position=center([12,32]);
    const germ=spawnGerm(g,'normal',position.x,position.y,true);
    germ.behavior='pursue';germ.split=Infinity;
    for(const waypoint of route) {
      const target=center(waypoint);
      while(distance(g.red,target)>=2&&g.time<4) {
        const p=g.red;
        g.tick(1/60,unit(target.x-p.x,target.y-p.y));
      }
      assert.ok(distance(g.red,target)<2);
    }
    return {hp:g.red.hp,gap:distance(g.red,germ),time:g.time};
  }
  const direct=escape([[12,32],[12,37]]);
  const detour=escape([[7,32],[7,37],[12,37]]);
  assert.ok(detour.time>direct.time&&detour.gap>direct.gap+30);
  assert.equal(detour.hp,100);
  assert.ok(direct.hp<detour.hp);
});

test('turn assistance handles a slightly early tilt without increasing speed or moving at rest',()=>{
  function turn(assisted) {
    const g=new Game(0,{rules:{initial:0,entryUntil:0}});
    const p=center([12,27]);p.y-=12;
    Object.assign(g.red,p);
    const sensor=new TiltSensor();
    sensor.zero={values:[0,0],angle:0};
    sensor.sample={values:[8,0],angle:0,at:performance.now()};
    const vector=assisted?sensor.vector('normal'):{x:1,y:0};
    for(let i=0;i<34;i++){
      const from={x:g.red.x,y:g.red.y};
      g.tick(1/60,vector);
      assert.ok(distance(from,g.red)<=g.defs.red.speed/60+1e-6);
    }
    const after={x:g.red.x,y:g.red.y};
    sensor.sample.at-=700;
    g.tick(1/60,sensor.vector('normal'));
    assert.equal(distance(after,g.red),0);
    return after;
  }
  assert.ok(turn(true).x>turn(false).x+36);
});

test('guided allies travel around a ninety-degree corner with the leader',()=>{
  const g=new Game();
  g.phase='fight';g.fightAt=0;g.germs=[];g.supply=[];g.rules.entryUntil=Infinity;
  Object.assign(g.player=makeCell(g,'neut',...Object.values(center([12,23]))),center([12,23]));
  const start=center([12,21]),ally=makeCell(g,'macro',start.x,start.y);
  const goal=center([17,27]);
  for(let i=0;i<300;i++) {
    const p=g.player,t=g.nav.toward(p,goal,p.r);
    g.tick(1/60,distance(p,goal)>4?unit(t.x-p.x,t.y-p.y):undefined);
  }
  assert.ok(distance(g.player,goal)<8);
  assert.ok(ally.guided&&ally.x>center([12,27]).x+12&&ally.y>center([12,25]).y);
});
test('movement through crowded narrow passage remains possible',()=>{
  const g=new Game(),{nav}=g;
  const bottom=center([12,19]),top=center([12,27]);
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