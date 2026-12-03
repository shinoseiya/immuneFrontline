import { CELLS, RULES } from './config.js';
import { supplyActive } from './cells.js';
import { slots, supplyState } from './supply.js';

const typeStats=()=>({supplied:0,died:0,combatDeaths:0,exhaustedDeaths:0,
  unusedDeaths:0,unusedCapacity:0,meals:0,charged:0,phagoDelaySum:0,phagoIntervals:0,
  phagoTravelSum:0,firstContactSum:0,firstContacts:0,infectedCleared:0});
const types=()=>Object.fromEntries(Object.keys(CELLS).map(type=>[type,typeStats()]));
export function battleLog(game) {
  return {stage:game.stage.id,streams:game.supply,peak:game.metrics.peak,turnAt:game.metrics.turnAt,
    records:game.metrics.records,current:game.metrics.current(game)};
}
export class BattleMetrics {
  constructor() {
    this.totals={bacteriaBorn:0,virusProduced:0,newInfections:0,incursions:0,bacteriaCleared:0,
      infectedCleared:0,neutralized:0,playerCleared:0,aiCleared:0,supplied:0,
      capacitySupplied:0,died:0,combatDeaths:0,exhaustedDeaths:0,unusedDeaths:0,
      unusedCapacity:0,distanceBacteria:0,secondsBacteria:0};
    this.cells=types();
    this.records=[];
    this.peak={pathogens:0,bacteria:0,infected:0,areaPct:0,allies:0};
    this.turnAt=null;
    this.prev=null;
    this.next=RULES.metricsInterval;
    this.favorable=0;
  }
  reinforce(type,count) {
    this.cells[type].supplied+=count;
    this.totals.supplied+=count;
    this.totals.capacitySupplied+=count*(CELLS[type].capacity??0);
  }
  death(cell,cause) {
    const keys=['died',cause==='exhaustion'?'exhaustedDeaths':'combatDeaths'];
    if(cell.capacity>0) keys.push('unusedDeaths');
    for(const data of [this.totals,this.cells[cell.type]]) {
      for(const key of keys) data[key]++;
      data.unusedCapacity+=cell.capacity??0;
    }
  }
  charged(game,cell,food,cost) {
    const stats=this.cells[cell.type];
    stats.charged+=cost;
    if(food.type==='virus') return;
    stats.meals++;
    stats.phagoTravelSum+=cell.travelSinceMeal;
    if(cell.lastBacteriaMeal===null) {
      stats.firstContacts++;stats.firstContactSum+=game.time-cell.born;
    } else {
      stats.phagoIntervals++;stats.phagoDelaySum+=game.time-cell.lastBacteriaMeal;
    }
    cell.travelSinceMeal=0;
    cell.lastBacteriaMeal=game.time;
  }
  eliminate(kind,byPlayer,cellType) {
    this.totals[byPlayer?'playerCleared':'aiCleared']++;
    if(kind==='infected') {
      this.totals.infectedCleared++;
      this.cells[cellType].infectedCleared++;
    } else if(kind!=='virus') this.totals.bacteriaCleared++;
  }
  current(game) {
    const live=game.allies.filter(c=>!c.dead);
    const byType=Object.fromEntries(Object.entries(this.cells).map(([type,stats])=>{
      const living=live.filter(c=>c.type===type);
      return [type,{...stats,alive:living.length,active:living.filter(supplyActive).length,
        capacity:living.reduce((sum,c)=>sum+(c.capacity??0),0)}];
    }));
    const nominal=game.supply.filter(stream=>['active','full'].includes(supplyState(game,stream)))
      .reduce((sum,stream)=>sum+stream.count*(CELLS[stream.type].capacity??0)/stream.interval,0);
    const available=game.supply.filter(stream=>supplyState(game,stream)==='active')
      .reduce((sum,stream)=>sum+Math.min(stream.count,slots(game,stream))*(CELLS[stream.type].capacity??0)/stream.interval,0);
    return {time:game.time,health:game.health,inflammation:game.inflammation,
      pathogens:game.remaining,bacteria:game.germs.filter(g=>g.type!=='virus').length,infected:game.infected,
      areaPct:game.front.area*100,frontReach:game.front.reach,objective:{...game.objective},
      alive:live.length,ready:live.filter(c=>c.capacity===undefined||c.capacity>0).length,
      exhausted:live.filter(c=>c.exhaustedUntil!==null).length,deadCells:game.corpses.length,
      capacity:live.reduce((sum,c)=>sum+(c.capacity??0),0),nominal,available,
      ...this.totals,byType};
  }
  begin(game) {
    this.prev=this.current(game);
    this.records.push(this.prev);
    this.tick(game);
  }
  tick(game) {
    const bacteria=game.germs.filter(g=>g.type!=='virus').length;
    this.peak.pathogens=Math.max(this.peak.pathogens,game.remaining);
    this.peak.bacteria=Math.max(this.peak.bacteria,bacteria);
    this.peak.infected=Math.max(this.peak.infected,game.infected);
    this.peak.allies=Math.max(this.peak.allies,game.alive);
    this.peak.areaPct=Math.max(this.peak.areaPct,game.front.area*100);
    const scheduled=game.time+1e-8>=this.next;
    if(!scheduled&&!game.result) return;
    const row=this.current(game), previous=this.prev;
    const period=Math.max(.001,row.time-previous.time);
    const rate=key=>(row[key]-previous[key])/period;
    row.rates={
      capacity:rate('capacitySupplied'), elimination:rate('playerCleared')+rate('aiCleared'),
      player:rate('playerCleared'), ai:rate('aiCleared'),
      bacteriaBirths:rate('bacteriaBorn'), bacteriaClear:rate('bacteriaCleared'),
      infections:rate('newInfections'), infectedClear:rate('infectedCleared'),
      net:rate('pathogens'), area:rate('areaPct'), front:rate('frontReach')
    };
    if(scheduled) {
      const falling=row.pathogens<previous.pathogens && row.rates.elimination>
        rate('bacteriaBorn')+rate('virusProduced')+rate('incursions');
      if (falling) {
        this.favorable++;
        if(this.favorable===2&&this.turnAt===null) this.turnAt=previous.time-period;
      } else this.favorable=0;
      this.next+=RULES.metricsInterval;
    }
    this.records.push(row);this.prev=row;
  }
}