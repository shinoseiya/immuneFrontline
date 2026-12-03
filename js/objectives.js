import { clamp, distance } from './geometry.js';

export function makeObjective(stage) {
  return stage.wound
    ? {seal:0,mouth:0,deep:0,sealed:false,arrived:false}
    : {healthy:0,repairing:0,restored:0,critical:0};
}

function tickWound(game,dt) {
  const wound=game.stage.wound, objective=game.objective;
  const bacteria=game.germs.filter(g=>g.type!=='virus'&&!g.dead&&!g.caught);
  objective.deep=bacteria.filter(g=>g.y>=wound.deepY).length;
  objective.mouth=bacteria.filter(g=>g.y<wound.tip+22&&Math.abs(g.x-wound.x)<wound.width*.72).length;
  const deepPressure=objective.deep*wound.deepDamage+Math.max(0,objective.deep-1)*wound.deepCrowdDamage;
  game.health-=deepPressure*dt;
  if (game.time<wound.plateletStart+wound.plateletTravel) return;
  if (!objective.arrived) {
    objective.arrived=true;
    game.fx('arrival',game.stage.source);
  }
  const canSeal=objective.mouth<=wound.sealLimit&&objective.deep===0;
  objective.seal=clamp(objective.seal+dt*(canSeal?1:-.45)/wound.sealTime,0,1);
  if (objective.seal>=1) {
    objective.sealed=true;
    game.incursions.length=0;
  }
}

function tickViralTissue(game,dt) {
  const rules=game.stage.tissueRules, objective=game.objective;
  const threats=game.germs.filter(g=>g.type==='virus'&&!g.dead&&!g.caught&&!g.neutralUntil)
    .concat(game.tissue.filter(t=>t.infected));
  let functionTotal=0;
  objective.healthy=0;objective.repairing=0;
  for (const tissue of game.tissue) {
    if (tissue.infected) {
      functionTotal+=rules.infectedFunction;
    } else if (tissue.dead) {
      const safe=!threats.some(g=>distance(g,tissue)<=rules.repairRange);
      if (safe) tissue.repair=Math.min(1,(tissue.repair??0)+dt/rules.repairTime);
      else tissue.repair=0;
      if (tissue.repair>=1&&!game.allies.concat(game.germs).some(a=>!a.dead&&distance(a,tissue)<a.r+tissue.r+1)) {
        tissue.dead=false;
        tissue.repair=0;
        objective.restored++;
        game.fx('clean',tissue);
        functionTotal++;
        objective.healthy++;
      } else {
        if (tissue.repair>0) objective.repairing++;
        functionTotal+=(tissue.repair??0)*.75;
      }
    } else {
      functionTotal++;
      objective.healthy++;
    }
  }
  const target=100*functionTotal/Math.max(1,game.tissue.length);
  game.health+=clamp(target-game.health,-rules.lossPerSecond*dt,rules.recoveryPerSecond*dt);
  objective.critical=clamp(objective.critical+(game.health<=rules.criticalHealth?dt:-2*dt),0,rules.criticalTime);
}

export function updateObjective(game,dt) {
  if (game.stage.wound) tickWound(game,dt);
  else tickViralTissue(game,dt);
}

export function stageOutcome(game) {
  if(game.stage.wound) {
    if (game.health<=0) return 'deep';
    if (game.objective.sealed) return 'win';
    return null;
  }
  if (game.objective.critical>=game.stage.tissueRules.criticalTime) return 'tissue';
  if (!game.allAI&&game.player.dead) return 'cell';
  if (!game.remaining&&!game.incursions.length) return 'win';
  return null;
}