import { CELLS,RULES,WORLD } from './config.js';
import { STAGES } from './stages.js';
import { distance,Navigation,Spatial,clamp,unit } from './geometry.js';
import { cellSpeed,loseCell,makeCell,startExhaustion,supplyActive } from './cells.js';
import { spawnGerm,tickPathogens } from './pathogens.js';
import { tickCombat } from './combat.js';
import { tickAI } from './ai.js';
import { makeStreams,tickSupply } from './supply.js';
import { BattleMetrics } from './metrics.js';
import { makeFront,updateFront } from './front.js';
import { tickBoss } from './boss.js';
import { checkRescue,stageOutcome } from './objectives.js';

export function seeded(seed) {
  let value=seed>>>0;
  return ()=>{value=(Math.imul(1664525,value)+1013904223)>>>0;return value/4294967296;};
}
let navigation;
export class Game {
  constructor(index=0,{seed=RULES.seed,sound=()=>{},rules={},defs={},guidance=true,allAI=false}={}) {
    this.stage=STAGES[0];this.index=0;
    this.seed=seed;this.random=seeded(seed);this.sound=sound;
    this.rules={...RULES,...rules};
    this.defs=Object.fromEntries(Object.entries(CELLS).map(([type,d])=>[type,{...d,...defs[type]}]));
    this.nav=navigation??=new Navigation(this.stage.maze,this.stage.start);
    this.metrics=new BattleMetrics();this.front=makeFront(this.nav);
    this.supply=makeStreams(this.stage);
    this.germSpace=new Spatial();this.allySpace=new Spatial();this.corpseSpace=new Spatial();
    this.claims=new Map();this.allies=[];this.corpses=[];this.germs=[];this.effects=[];this.antibodies=[];
    this.guidance=guidance;this.allAI=allAI;this.guided=0;
    this.id=1;this.time=0;this.health=100;this.phase='escape';this.result=null;
    this.escapeAt=null;this.fightAt=null;this.fightCount=null;this.swaps=0;this.swapAt=0;
    this.nextIncursion=this.rules.entryInterval;this.direction={x:0,y:-1};this.trail=[];
    this.player=this.red=makeCell(this,'red',this.stage.start.x,this.stage.start.y);
    this.redCells=[this.red];this.boss=null;this.bossAt=null;
    for(const [i,point] of this.stage.maze.redStarts.slice(0,this.rules.redCompanions).entries()) {
      const cell=makeCell(this,'red',point.x,point.y);
      cell.escapeGate=this.stage.maze.redGates[i];this.redCells.push(cell);
    }
    this.rescueDistance=this.nav.field(this.nav.node(this.stage.rescue,true));
    for(let i=0;i<this.rules.initial;i++) {
      const {x,y}=this.stage.maze.spawn[i%this.stage.maze.spawn.length];
      const type=[7,1,5].slice(0,this.rules.trackerCount).includes(i)?'tracker':i%5===4?'capsule':'normal';
      const germ=spawnGerm(this,type,x,y);
      if(germ&&i===3) germ.behavior='pursue';
    }
    this.initialCount=this.germs.length;this.indexSpace();updateFront(this);this.metrics.tick(this);
  }
  get alive(){return this.allies.length;}
  get remaining(){return this.germs.length;}
  get camera(){return clamp(this.player.y-WORLD.view*.54,0,WORLD.height-WORLD.view);}
  get nearest(){
    if(this.phase==='escape'||this.player.dead) return null;
    let best,priority=Infinity,range=this.rules.swapRadius;
    for(const cell of this.allies) {
      if(cell===this.player||cell.dead) continue;
      const d=distance(this.player,cell);
      if(d>this.rules.swapRadius||!this.nav.visible(this.player,cell,0)) continue;
      const rank=supplyActive(cell)&&(cell.capacity===undefined||cell.capacity>0)&&!cell.meal?0:cell.meal?1:2;
      if(rank<priority||rank===priority&&d<range) {best=cell;priority=rank;range=d;}
    }
    return best??null;
  }
  get canSwap(){return !this.result&&!this.player.dead&&this.time+1e-8>=this.swapAt;}
  get rescueRemaining(){
    const i=this.nav.node(this.red,true);
    return Math.max(0,(this.rescueDistance[i]??0)*WORLD.grid);
  }
  get inflammation(){return this.front.inflammation.reduce((sum,value)=>sum+value,0)/this.front.inflammation.length*100;}
  announce(message,seconds=2.6){this.message=message;this.messageUntil=this.time+seconds;}
  fx(type,at,from=null) {
    this.effects.push({type,x:at.x,y:at.y,from:from&&{x:from.x,y:from.y},start:this.time});
    if(['arrival','swap','lose'].includes(type)||type==='eat'&&at===this.player) this.sound(type);
  }
  swap() {
    const target=this.canSwap&&this.nearest;
    if(!target) return false;
    if(this.phase==='handoff') {
      this.phase='fight';this.fightAt=this.time;this.fightCount=this.germs.length;
      this.red.retreatAt=this.time;
      if(this.rules.bossPower>0) this.bossAt=this.time+this.rules.bossDelay;
      for(const cell of this.allies) this.metrics.reinforce(this,cell.type);
      this.announce('仲間を率いて反撃開始！',4);
    } else {
      this.swaps++;
      this.player.planAt=0;
      this.player.guided=supplyActive(this.player)&&this.guidance;
    }
    this.player=target;target.guided=false;
    this.swapAt=this.time+this.rules.swapCooldown;
    this.trail=this.trail.filter(p=>distance(p,target)<this.rules.guideOut);
    this.fx('swap',target);return true;
  }
  moveCompanions(dt) {
    const {rescue,rescueRadius}=this.stage;
    for(const cell of this.redCells) {
      if(cell===this.red||cell.dead||cell.rescued) continue;
      if(distance(cell,rescue)<=rescueRadius) {cell.rescued=true;continue;}
      if(cell.escapeGate&&distance(cell,cell.escapeGate)<10) cell.escapeGate=null;
      const p=this.nav.toward(cell,cell.escapeGate??rescue,cell.r);
      const dir=unit(p.x-cell.x,p.y-cell.y);
      const speed=cellSpeed(this,cell)*this.rules.redCompanionSpeedFactor;
      this.nav.move(cell,dir.x,dir.y,Math.min(speed,distance(cell,p)/dt),dt);
    }
  }
  indexSpace() {
    this.germSpace.build(this.germs);this.allySpace.build(this.allies);this.corpseSpace.build(this.corpses);
  }
  tick(dt,input={x:0,y:0}) {
    if(this.result||dt<=0) return;
    this.time+=dt;
    while(this.nextIncursion<=this.rules.entryUntil&&this.time+1e-8>=this.nextIncursion) {
      if(spawnGerm(this,'normal',this.stage.source.x+(this.random()-.5)*48,this.stage.source.y+9)) this.metrics.totals.incursions++;
      this.nextIncursion+=this.rules.entryInterval;
    }
    tickSupply(this);
    for(const cell of this.allies) {
      startExhaustion(this,cell);
      if(!cell.dead&&cell.exhaustedUntil!==null&&this.time+1e-8>=cell.exhaustedUntil) loseCell(this,cell,'exhaustion');
    }
    const player=this.player;
    if(!player.dead&&!player.meal&&(!this.allAI||this.phase!=='fight')) {
      const dir=this.nav.cornerAssist(player,input);
      this.nav.move(player,dir.x,dir.y,cellSpeed(this,player),dt);
      if(player.moving) this.direction=dir;
    } else player.moving=false;
    if(this.phase==='fight'&&(!this.trail.length||distance(player,this.trail.at(-1))>=16)) {
      this.trail.push({x:player.x,y:player.y});
      if(this.trail.length>14) this.trail.shift();
    }
    checkRescue(this);
    if(this.phase!=='fight') this.moveCompanions(dt);
    tickBoss(this);
    this.indexSpace();tickPathogens(this,dt);
    this.germSpace.build(this.germs);
    tickAI(this,dt);tickCombat(this,dt);
    this.germs=this.germs.filter(g=>!g.dead);
    this.allies=this.allies.filter(c=>!c.dead);
    this.corpses=this.corpses.filter(c=>!c.dead);
    this.antibodies=this.antibodies.filter(a=>a.life>0);
    this.effects=this.effects.filter(f=>this.time-f.start<1);
    updateFront(this);
    this.result=stageOutcome(this);this.metrics.tick(this);
    if(this.result) this.fx(this.result==='win'?'win':'lose',this.player);
  }
}