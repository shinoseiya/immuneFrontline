import { RULES } from './config.js';
import { STAGES, TISSUE } from './stages.js';
import { clamp, distance, move, Navigation, unit, visible } from './geometry.js';
import { cellSpeed, loseCell, makeCell, startExhaustion } from './cells.js';
import { spawnGerm, tickPathogens } from './pathogens.js';
import { tickCombat } from './combat.js';
import { tickAI } from './ai.js';
import { makeStreams, slots, tickSupply } from './supply.js';
import { BattleMetrics } from './metrics.js';
import { makeFront, updateFront } from './front.js';
import { makeObjective, stageOutcome, updateObjective } from './objectives.js';

export class Game {
  constructor(index=0, {random=Math.random, sound=()=>{}, allAI=false}={}) {
    this.index=index; this.stage=STAGES[index]; this.random=random; this.sound=sound; this.allAI=allAI;
    this.time=0; this.health=100; this.inflammation=0; this.id=1;
    this.kills=0; this.swaps=0; this.swapAt=0; this.result=null;
    this.allies=[]; this.germs=[]; this.corpses=[]; this.antibodies=[]; this.effects=[];
    this.tissue=TISSUE.map(([x,y,r],i)=>({x,y,r,id:-(i+1),infected:false,dead:false}));
    if(this.stage.wound) this.tissue=this.tissue.filter(t=>!this.stage.wound.cutCells.includes(-t.id-1));
    this.nav=new Navigation(this.tissue);
    this.objective=makeObjective(this.stage);
    this.nextIncursion=this.stage.wound?.entryRate;
    this.supply=makeStreams(this.stage);
    this.front=makeFront();this.metrics=new BattleMetrics();
    this.incursions=this.stage.incursions.slice();
    this.player=makeCell(this,'neut',this.stage.start.x,this.stage.start.y);
    for (const [type,count] of Object.entries(this.stage.initial)) this.invade(type,count,true);
    if(this.stage.wound) {
      const wound=this.stage.wound;
      for(let i=0;i<wound.forwardCount;i++) {
        const x=wound.x+(i-(wound.forwardCount-1)/2)*14;
        const g=spawnGerm(this,'normal',x,wound.tip-28+this.random()*28);
        if(g) {g.invasive=true;g.headStart=true;}
      }
    }
    this.health=100;
    updateObjective(this,0);updateFront(this);this.metrics.begin(this);
  }
  get infected() { return this.tissue.filter(o=>o.infected).length; }
  get remaining() { return this.germs.length+this.infected; }
  get alive() { return this.allies.filter(a=>!a.dead).length; }
  get nextSupply() {
    return this.supply.filter(s=>(s.end===undefined||Math.max(this.time,s.next)<s.end)&&slots(this,s))
      .sort((a,b)=>a.next-b.next)[0];
  }
  get score() {
    return Math.max(0,Math.round(this.health-this.inflammation*RULES.resultInflammationPenalty-
      this.corpses.length*RULES.resultCorpsePenalty));
  }
  get nearest() {
    let best=null, min=RULES.swapRadius;
    for (const cell of this.allies) {
      if (cell.dead || cell===this.player) continue;
      const d=distance(cell,this.player);
      if (d<=min && visible(this.tissue,this.player,cell,0)) { best=cell; min=d; }
    }
    return best;
  }
  get canSwap() { return !this.player.dead&&this.time>=this.swapAt&&!this.result; }
  fx(type,at,from=null) {
    this.effects.push({type,x:at.x,y:at.y,from:from&&{x:from.x,y:from.y},start:this.time});
    if (['arrival','swap','win','lose'].includes(type) || type==='eat'&&at===this.player) this.sound(type);
  }
  invade(type,count,initial=false,source=this.stage.source) {
    for (let i=0;i<count;i++) {
      if(this.stage.wound) {
        const x=source.x+(this.random()-.5)*this.stage.wound.width*.78;
        const y=initial?45+this.random()*115:31+this.random()*25;
        if(spawnGerm(this,type,x,y)&&!initial) this.metrics.totals.incursions++;
        continue;
      }
      const angle=this.random()*Math.PI*2;
      const r=type==='infected'?30+44*i:initial?14+this.random()*48:6+this.random()*16;
      const germ=spawnGerm(this,type,source.x+Math.cos(angle)*r,source.y+Math.sin(angle)*r);
      if(germ&&!initial) {
        this.metrics.totals.incursions++;
        if(source!==this.stage.source&&type!=='infected') {
          germ.signalAt=this.time+(type==='virus'?RULES.virusSideSignalDelay:RULES.sideSignalDelay);
        }
      }
    }
  }
  unleashWave() {
    const stream=this.nextSupply;
    if (stream) tickSupply(this,stream);
  }
  swap() {
    if (!this.canSwap) return false;
    const target=this.nearest;
    if (!target) return false;
    this.player.planAt=0; this.player.route=[]; this.player.moving=false;
    this.player.arrival=this.time;
    this.player=target;
    this.swaps++;
    this.swapAt=this.time+RULES.swapCooldown;
    this.fx('swap',target);
    return true;
  }
  tick(dt,vector={x:0,y:0}) {
    if (this.result || dt<=0) return;
    this.time+=dt;
    tickSupply(this);
    if(this.stage.wound&&!this.objective.sealed&&this.time>=this.nextIncursion) {
      this.nextIncursion+=this.stage.wound.entryRate;
      this.invade('normal',5);this.invade('capsule',2);
    }
    while (this.incursions.length && this.time>=this.incursions[0][0]) {
      const [,type,num,source]=this.incursions.shift();
      this.invade(type,num,false,source);
    }
    for (const cell of this.allies) {
      startExhaustion(this,cell);
      if (!cell.dead && (cell.hp<=0 || cell.exhaustedUntil!==null && this.time>=cell.exhaustedUntil)) {
        loseCell(this,cell,cell.hp<=0?'combat':'exhaustion');
      }
    }
    const {x,y}=unit(vector.x,vector.y);
    if (!this.player.dead&&!this.allAI) move(this.tissue,this.player,x,y,cellSpeed(this.player),dt);
    tickAI(this,dt);
    for (const cell of this.allies) if (!cell.dead&&cell.moving&&cell.capacity>0) cell.travelSinceMeal+=dt;
    tickCombat(this,dt);
    tickPathogens(this,dt);
    this.allies=this.allies.filter(c=>!c.dead);
    this.germs=this.germs.filter(g=>!g.dead);
    this.corpses=this.corpses.filter(g=>!g.dead);
    this.antibodies=this.antibodies.filter(a=>a.life>0);
    this.effects=this.effects.filter(e=>this.time-e.start<1.15);
    updateObjective(this,dt);
    this.health=clamp(this.health,0,100);
    this.result=stageOutcome(this);
    if(this.stage.wound&&!this.result&&!this.allAI&&this.player.dead) {
      const replacement=this.allies.filter(c=>c.exhaustedUntil===null).sort((a,b)=>distance(a,this.player)-distance(b,this.player))[0];
      if(replacement) {
        this.player=replacement;this.replacementUntil=this.time+2;
        this.fx('swap',replacement);
      }
    }
    updateFront(this);this.metrics.tick(this);
    if (this.result) this.fx(this.result==='win'?'win':'lose',this.player);
  }
}