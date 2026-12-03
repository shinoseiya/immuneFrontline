import { GERMS, RULES } from './config.js';
import { distance, move, nearPoint, unit, visible } from './geometry.js';
import { agedCorpse } from './cells.js';
const interval = game => (RULES.splitMin+game.random()*(RULES.splitMax-RULES.splitMin))*(game.stage.splitScale??1);
export function infect(game,tissue,antigen=game.stage.antigen) {
  if (!tissue || tissue.infected || tissue.dead) return false;
  tissue.infected=true; tissue.hp=55; tissue.antigen=antigen;
  tissue.produce=game.time+RULES.virusProduction+game.random()*3;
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
  g.invasive=Boolean(game.stage.wound&&type==='normal'&&game.random()<game.stage.wound.advanceShare);
  game.germs.push(g);
  return g;
}
export function killGerm(game,germ,byPlayer,cellType) {
  if (germ.dead) return;
  germ.dead=true; game.kills++;
  game.metrics.eliminate(germ.type,byPlayer,cellType);
  game.fx('pop',germ);
}
function bacterialDirection(game,germ) {
  const wound=game.stage.wound;
  if (germ.invasive&&(germ.headStart||game.time-germ.born>=wound.advanceAge)&&germ.y<wound.deepY+52) {
    if(!germ.route?.length&&!(germ.replanAt>game.time)) {
      germ.replanAt=game.time+1;
      germ.route=game.nav.route(germ,{x:wound.x+(germ.id%3-1)*8,y:wound.deepY+48},germ.r);
    }
    const path=germ.route;
    if(path?.length) {
      while(path.length&&distance(germ,path[0])<1.5) path.shift();
      for(let i=Math.min(path.length-1,5);i>0;i--) {
        if(visible(game.tissue,germ,path[i],germ.r)) {path.splice(0,i);break;}
      }
      if(path.length) return unit(path[0].x-germ.x,path[0].y-germ.y);
    }
  }
  return {x:Math.cos(germ.heading),y:Math.sin(germ.heading)};
}
export function tickPathogens(game,dt) {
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
      const heading=game.stage.wound?Math.PI/2:Math.atan2(g.y-game.stage.source.y,g.x-game.stage.source.x);
      g.heading=game.random()<.70?heading+(game.random()-.5)*2.9:game.random()*Math.PI*2;
      g.shift=game.time+.5+game.random()*1.5;
    }
    const beforeX=g.x,beforeY=g.y;
    const speed=g.type==='capsule'?RULES.capsuleSpeed:RULES.bacteriaSpeed;
    const direction=bacterialDirection(game,g);
    move(game.tissue,g,direction.x,direction.y,speed,dt);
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
      }
    }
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
  const aged=game.corpses.filter(c=>agedCorpse(game,c)).length;
  game.inflammation=Math.min(100,game.inflammation+aged*RULES.corpseInflammation*dt);
}