import { GERMS, RULES } from './config.js';
import { distance, move, nearPoint, unit } from './geometry.js';
import { agedCorpse } from './cells.js';
const interval = game => (RULES.splitMin+game.random()*(RULES.splitMax-RULES.splitMin))*(game.stage.splitScale??1);
export function infect(game,tissue,antigen=game.stage.antigen) {
  if (!tissue || tissue.infected || tissue.dead) return false;
  tissue.infected=true; tissue.hp=55; tissue.antigen=antigen;
  tissue.produce=game.time+RULES.virusProduction+game.random()*3;
  game.health-=RULES.infectionHit;
  game.fx('infect',tissue);
  return true;
}
export function spawnGerm(game,type,x,y,antigen=game.stage.antigen) {
  if (type==='infected') {
    const candidates=game.tissue.filter(t=>!t.infected&&!t.dead);
    candidates.sort((a,b)=>distance(a,{x,y})-distance(b,{x,y}));
    return infect(game,candidates[0],antigen);
  }
  const germs=game.germs.filter(g=>!g.dead && (g.type==='virus')===(type==='virus'));
  if (germs.length >= (type==='virus'?RULES.virusLimit:RULES.bacteriaLimit)) return null;
  const r=GERMS[type].r, pos=nearPoint(game.tissue,x,y,r,game.random);
  const g={...pos,r,id:game.id++,type,antigen,born:game.time,split:game.time+interval(game),
    heading:game.random()*Math.PI*2, shift:game.time, shield:false, neutralUntil:0, dead:false };
  game.germs.push(g);
  return g;
}
export function killGerm(game,germ,byPlayer,cellType) {
  if (germ.dead) return;
  germ.dead=true; game.kills++;
  game.metrics.eliminate(germ.type,byPlayer,cellType);
  game.fx('pop',germ);
}
export function tickPathogens(game,dt) {
  let overflow=0;
  let bacteria=game.germs.filter(g=>g.type!=='virus'&&!g.dead).length;
  for (const g of [...game.germs]) {
    if (g.dead || g.caught) continue;
    if (g.type==='virus') {
      if (g.neutralUntil) {
        if (game.time>=g.neutralUntil) killGerm(game,g,g.neutralizedByPlayer,'plasma');
        continue;
      }
      const canInfect=game.time-g.born>=RULES.virusIncubation;
      if (g.shift<=game.time) {
        const options=game.tissue.filter(t=>!t.infected&&!t.dead);
        options.sort((a,b)=>distance(a,g)-distance(b,g));
        g.target=options[0];
        g.shift=game.time+.7;
        g.heading+=game.random()-.5;
      }
      const target=g.target;
      if (canInfect && target && distance(g,target)<=target.r+g.r+2 &&
          infect(game,target,g.antigen)) {
        g.dead=true;
        game.metrics.totals.newInfections++;
        continue;
      }
      const d=canInfect && target ? unit(target.x-g.x,target.y-g.y)
        : {x:Math.cos(g.heading),y:Math.sin(g.heading)};
      move(game.tissue,g,d.x,d.y,RULES.virusSpeed,dt);
      if (!g.moving) g.heading+=.3;
      continue;
    }
    if (g.shift<=game.time) {
      const heading=Math.atan2(g.y-game.stage.source.y,g.x-game.stage.source.x);
      g.heading=game.random()<.60?heading+(game.random()-.5)*2.9:game.random()*Math.PI*2;
      g.shift=game.time+.5+game.random()*1.5;
    }
    const beforeX=g.x,beforeY=g.y;
    const speed=g.type==='capsule'?RULES.capsuleSpeed:RULES.bacteriaSpeed;
    move(game.tissue,g,Math.cos(g.heading),Math.sin(g.heading),speed,dt);
    game.metrics.totals.distanceBacteria+=Math.hypot(g.x-beforeX,g.y-beforeY);
    game.metrics.totals.secondsBacteria+=dt;
    if (!g.moving) g.shift=game.time;
    if (game.time>=g.split) {
      g.split=game.time+interval(game);
      if (bacteria<RULES.bacteriaLimit) {
        if (bacteria>=RULES.competitionStart && game.random()<(bacteria-RULES.competitionStart)/RULES.competitionScale) continue;
        const offset=game.random()*Math.PI*2;
        const offspring=spawnGerm(game,g.type,g.x+Math.cos(offset)*19,g.y+Math.sin(offset)*19,g.antigen);
        if (offspring) {
          offspring.signalAt=g.signalAt;
          bacteria++; game.metrics.totals.bacteriaBorn++; game.fx('split',g);
        }
      } else {
        game.overflow=Math.min(RULES.bacteriaLimit,game.overflow+1);
      }
    }
    if (g.type==='toxin') game.health-=RULES.tissueToxin*dt;
  }
  const infected=game.tissue.filter(t=>t.infected);
  for (const t of infected) {
    if (t.produce<=game.time) {
      const angle=game.random()*Math.PI*2;
      if (spawnGerm(game,'virus',t.x+Math.cos(angle)*(t.r+8),t.y+Math.sin(angle)*(t.r+8),t.antigen)) {
        game.metrics.totals.virusProduced++;
      }
      t.produce=game.time+RULES.virusProduction;
    }
  }
  overflow=bacteria===RULES.bacteriaLimit ? game.overflow : 0;
  if (!overflow && bacteria<RULES.bacteriaLimit) game.overflow=Math.max(0,game.overflow-dt*6);
  const aged=game.corpses.filter(c=>agedCorpse(game,c)).length;
  game.inflammation=Math.min(100,game.inflammation+aged*RULES.corpseInflammation*dt);
  const pileDamage=Math.max(0,aged-RULES.corpsePileThreshold+1)*RULES.corpseTissueDamage;
  const bacterialDamage=bacteria*RULES.tissueBacteria+
    Math.max(0,bacteria-RULES.bacterialOverloadAt)*RULES.tissueBacterialOverload;
  const viralDamage=infected.length*RULES.tissueInfected+
    Math.max(0,infected.length-RULES.infectedOverloadAt)*RULES.tissueInfectedOverload;
  game.health-=dt*(bacterialDamage+viralDamage+
    overflow*RULES.tissueOverflow+game.inflammation*RULES.tissueInflammation+pileDamage);
}