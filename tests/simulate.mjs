import { Game } from '../js/game.js';
import { distance,unit } from '../js/geometry.js';

const escapes={short:0,standard:9,slow:25};
const policies=['idle','allAI','solo','guided','swap','combined'];
const dt=1/60;
export function run(seed,escape,policy) {
  const game=new Game(0,{seed,guidance:['idle','guided','combined'].includes(policy),allAI:policy==='allAI'});
  let goal=null, next=0, startHold=null, combatGoal=null, timeIndex=0,lastTacticalSwap=-10;
  while(game.time<290&&!game.result) {
    let input;
    const player=game.player;
    if(game.phase==='escape') {
      if(player.y>1560&&startHold===null) startHold=game.time;
      if(startHold===null||game.time-startHold>=escapes[escape]) {
        if(game.time>=next||!goal||distance(player,goal)<4) {
          goal=game.nav.toward(player,game.stage.rescue,player.r);next=game.time+.25;
        }
        input=unit(goal.x-player.x,goal.y-player.y);
      }
    } else if(game.phase==='handoff') {
      game.swap();goal=null;next=0;
    } else if(policy!=='idle') {
      const swap=game.nearest;
      const swapReady=swap&&!swap.meal&&swap.exhaustedUntil===null&&(swap.capacity??0)>0;
      const aggressive=['swap','combined'].includes(policy);
      const urgent=player.hp<30||player.exhaustedUntil!==null||player.capacity===0;
      const nextGerm=game.germs.filter(g=>!g.caught&&!g.dead).sort((a,b)=>distance(player,a)-distance(player,b))[0];
      const helpfulSwap=nextGerm&&swapReady&&distance(swap,nextGerm)<distance(player,nextGerm)+8;
      const canPress=aggressive&&player.meal&&!player.meal.food.corpse&&helpfulSwap&&game.time-lastTacticalSwap>1.4;
      if(swapReady&&(urgent||canPress||(player.capacity===1&&game.germs.length<10&&swap.capacity>=2))) {
        if(game.swap()){goal=null;next=0;lastTacticalSwap=game.time;}
      }
      if(!game.allAI) {
        const p=game.player;
        if(game.time>=next||!goal||distance(p,goal)<4) {
          const ready=game.allies.filter(c=>c!==p&&!c.meal&&!c.dead&&(c.capacity??0)>0);
          const available=game.germs.filter(g=>!g.caught&&!g.dead);
          if(timeIndex++%5===0||!combatGoal||combatGoal.dead||combatGoal.caught) {
            combatGoal=available.sort((a,b)=>distance(p,a)-distance(p,b))[0];
          }
          let dest=combatGoal;
          if(p.exhaustedUntil!==null||p.capacity===0||p.hp<25) {
            dest=ready.sort((a,b)=>distance(p,a)-distance(p,b))[0]??dest;
          }
          if(game.guidance&&game.guided<2&&ready.length&&timeIndex%13<2&&available.length>14) {
            const ally=ready.filter(c=>distance(c,p)<160).sort((a,b)=>distance(a,p)-distance(b,p))[0];
            if(ally&&distance(ally,p)>game.rules.guideIn) dest=ally;
          }
          goal=dest?game.nav.toward(p,dest,p.r):null;
          next=game.time+.27;
        }
        if(goal) input=unit(goal.x-p.x,goal.y-p.y);
      }
    }
    game.tick(dt,input);
  }
  const {totals,peak}=game.metrics;
  const counter=game.fightAt?game.time-game.fightAt:0;
  return {seed,escape,policy,result:game.result??'timeout',time:+game.time.toFixed(2),
    escapeTime:game.escapeAt===null?null:+game.escapeAt.toFixed(2),handoff:game.fightAt===null?null:+(game.fightAt-game.escapeAt).toFixed(2),
    counter:+counter.toFixed(2),fightCount:game.fightCount,maxBacteria:peak.bacteria,maxAllies:peak.allies,
    remaining:game.germs.length,maxArea:+peak.areaPct.toFixed(2),guided:peak.guided,swaps:game.swaps,health:+game.health.toFixed(3),
    effectiveElimination:counter?+((totals.aiCleared+totals.playerCleared)/counter).toFixed(3):0,
    effectiveSupply:counter?+(totals.capacitySupplied/counter).toFixed(3):0,
    capacityRemaining:game.fightAt===null?0:game.allies.reduce((sum,c)=>sum+(c.capacity??0),0),...totals};
}
if(process.argv[1]?.endsWith('simulate.mjs')) {
  const args=process.argv.slice(2), seeds=args.filter(x=>/^\d+$/.test(x)).map(Number);
  const rows=[];
  for(const seed of seeds.length?seeds:[12237,237,509]) {
    for(const [escape] of Object.entries(escapes)) {
      for(const policy of policies) {
        if(args.includes('--quick')&&escape!=='short'&&policy!=='combined') continue;
        rows.push(run(seed,escape,policy));
      }
    }
  }
  if(args.includes('--json')) console.log(JSON.stringify(rows,null,2));
  else for(const row of rows) console.log(row.seed,row.escape,row.policy,row.result,row.time,row.fightCount,row.maxBacteria,row.remaining,row.guided,row.swaps,row.effectiveElimination,row.effectiveSupply,row.playerCleared);
}