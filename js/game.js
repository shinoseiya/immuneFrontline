import { CELLS, RULES } from './config.js';
import { STAGES, TISSUE } from './stages.js';
import { clamp, distance, move, Navigation, unit, visible } from './geometry.js';
import { cellSpeed, loseCell, makeCell, startExhaustion } from './cells.js';
import { spawnGerm, tickPathogens } from './pathogens.js';
import { tickCombat } from './combat.js';
import { tickAI } from './ai.js';

export class Game {
  constructor(index=0, {random=Math.random, sound=()=>{}}={}) {
    this.index=index; this.stage=STAGES[index]; this.random=random; this.sound=sound;
    this.time=0; this.health=100; this.inflammation=0; this.overflow=0; this.id=1;
    this.kills=0; this.swaps=0; this.swapAt=0; this.result=null;
    this.allies=[]; this.germs=[]; this.corpses=[]; this.antibodies=[]; this.effects=[];
    this.tissue=TISSUE.map(([x,y,r],i)=>({x,y,r,id:-(i+1),infected:false,dead:false}));
    this.nav=new Navigation(this.tissue);
    this.waves=this.stage.reinforcements.slice();
    this.incursions=this.stage.incursions.slice();
    this.player=makeCell(this,'neut',this.stage.start.x,this.stage.start.y);
    for (const [type,count] of Object.entries(this.stage.initial)) this.invade(type,count,true);
    this.health=100;
  }
  get infected() { return this.tissue.filter(o=>o.infected).length; }
  get remaining() { return this.germs.length+this.infected; }
  get alive() { return this.allies.filter(a=>!a.dead).length; }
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
  get canSwap() { return this.time>=this.swapAt&&!this.result; }
  fx(type,at,from=null) {
    this.effects.push({type,x:at.x,y:at.y,from:from&&{x:from.x,y:from.y},start:this.time});
    if (['arrival','swap','win','lose'].includes(type) || type==='eat'&&at===this.player) this.sound(type);
  }
  invade(type,count,initial=false) {
    const {source}=this.stage;
    for (let i=0;i<count;i++) {
      const angle=this.random()*Math.PI*2;
      const r=type==='infected'?30+44*i:initial?14+this.random()*48:6+this.random()*16;
      spawnGerm(this,type,source.x+Math.cos(angle)*r,source.y+Math.sin(angle)*r);
    }
  }
  unleashWave() {
    if (!this.waves.length) return;
    const time=this.waves[0][0];
    const {x,y}=this.stage.entry;
    let i=0; this.arrivalNames=[];
    while (this.waves[0]?.[0]===time) {
      const [,type,count]=this.waves.shift();
      this.arrivalNames.push(CELLS[type].name+' ×'+count);
      for (let j=0;j<count;j++,i++) {
        makeCell(this,type,x+(i%2===0?-1:1)*(5+Math.floor(i/2)*13),y-7*(i%3),true);
      }
    }
    this.arrivalUntil=this.time+4;
    this.fx('arrival',{x,y});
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
    while (this.waves.length && this.time>=this.waves[0][0]) this.unleashWave();
    while (this.incursions.length && this.time>=this.incursions[0][0]) {
      const [,type,num]=this.incursions.shift();
      this.invade(type,num);
    }
    for (const cell of this.allies) {
      startExhaustion(this,cell);
      if (!cell.dead && (cell.hp<=0 || cell.exhaustedUntil!==null && this.time>=cell.exhaustedUntil)) {
        loseCell(this,cell);
      }
    }
    const {x,y}=unit(vector.x,vector.y);
    if (!this.player.dead) move(this.tissue,this.player,x,y,cellSpeed(this.player),dt);
    tickAI(this,dt);
    tickCombat(this,dt);
    tickPathogens(this,dt);
    this.germs=this.germs.filter(g=>!g.dead);
    this.corpses=this.corpses.filter(g=>!g.dead);
    this.antibodies=this.antibodies.filter(a=>a.life>0);
    this.effects=this.effects.filter(e=>this.time-e.start<1.15);
    this.health=clamp(this.health,0,100);
    if (this.player.dead || !this.health) this.result=this.player.dead?'cell':'tissue';
    else if (!this.remaining && !this.incursions.length) this.result='win';
    if (this.result) this.fx(this.result==='win'?'win':'lose',this.player);
  }
}