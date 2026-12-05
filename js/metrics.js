import { supplyRate,slots } from './supply.js';
import { supplyActive } from './cells.js';
export class BattleMetrics {
  constructor() {
    this.totals={bacteriaBorn:0,incursions:0,merged:0,runnersBorn:0,coloniesFormed:0,charged:0,supplied:0,capacitySupplied:0,
      playerCleared:0,aiCleared:0,died:0,combatDeaths:0,exhaustedDeaths:0,unusedDeaths:0,
      unusedCapacity:0,distanceBacteria:0,secondsBacteria:0,marked:0};
    this.byType={};this.records=[];this.next=10;
    this.peak={bacteria:0,areaPct:0,allies:0,guided:0,density:0};
  }
  type(type) {return this.byType[type]??=( {supplied:0,died:0,charged:0,meals:0} );}
  reinforce(game,type) {
    this.type(type).supplied++;
    this.totals.supplied++;
    this.totals.capacitySupplied+=game.defs[type].capacity??0;
  }
  death(cell,cause) {
    this.type(cell.type).died++;
    this.totals.died++;
    this.totals[cause==='exhaustion'?'exhaustedDeaths':'combatDeaths']++;
    if(cell.capacity>0) {this.totals.unusedDeaths++;this.totals.unusedCapacity+=cell.capacity;}
  }
  charged(game,cell,food,cost) {
    const t=this.type(cell.type);
    t.charged+=cost;t.meals++;this.totals.charged+=cost;
    cell.lastBacteriaMeal=game.time;
  }
  current(game) {
    const nominal=game.supply.reduce((sum,s)=>sum+(game.defs[s.type].capacity??0)*supplyRate(game,s),0);
    const available=game.supply.reduce((sum,s)=>sum+(slots(game,s)?1:0)*(game.defs[s.type].capacity??0)*supplyRate(game,s),0);
    return {time:game.time,phase:game.phase,bacteria:game.germs.length,health:game.health,
      areaPct:game.front.area*100,density:game.front.peakDensity,alive:game.allies.length,
      ready:game.allies.filter(supplyActive).length,exhausted:game.allies.filter(c=>c.exhaustedUntil!==null).length,
      guided:game.guided,capacity:game.allies.reduce((sum,c)=>sum+(c.capacity??0),0),
      nominal,available,...this.totals,byType:structuredClone(this.byType)};
  }
  tick(game) {
    const p=this.peak;
    p.bacteria=Math.max(p.bacteria,game.germs.length);p.areaPct=Math.max(p.areaPct,game.front.area*100);
    p.allies=Math.max(p.allies,game.allies.length);p.guided=Math.max(p.guided,game.guided);
    p.density=Math.max(p.density,game.front.peakDensity);
    if(game.time+1e-8<this.next&&!game.result) return;
    const row=this.current(game), last=this.records.at(-1);
    const seconds=Math.max(.01,row.time-(last?.time??0));
    row.rates={division:(row.bacteriaBorn-(last?.bacteriaBorn??0))/seconds,
      clear:(row.playerCleared+row.aiCleared-(last?.playerCleared??0)-(last?.aiCleared??0))/seconds,
      capacity:(row.capacitySupplied-(last?.capacitySupplied??0))/seconds};
    this.records.push(row);this.next+=game.rules.metricsInterval;
  }
}
export function battleLog(game) {
  return {stage:game.stage.id,seed:game.seed,initial:game.initialCount,fightCount:game.fightCount,
    escapeAt:game.escapeAt,fightAt:game.fightAt,swaps:game.swaps,result:game.result,streams:game.supply,
    peak:game.metrics.peak,records:game.metrics.records,current:game.metrics.current(game)};
}