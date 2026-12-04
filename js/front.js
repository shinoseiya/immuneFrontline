import { clamp,distance } from './geometry.js';
export function makeFront(nav) {
  const size=nav.points.length;
  return {infection:new Float32Array(size),inflammation:new Float32Array(size),
    damage:new Float32Array(size),signal:new Float32Array(size),scratch:new Float32Array(size),
    source:new Float32Array(size),density:new Uint8Array(size),area:0,peakDensity:0,next:0,nextSignal:0};
}
export function updateFront(game) {
  const {front,nav,rules}=game;
  if(game.time+1e-8>=front.next) {
    const dt=rules.profileInterval;
    front.next=game.time+dt;
    front.density.fill(0);
    for(const g of game.germs) {
      if(g.dead||g.caught) continue;
      const center=nav.node(g,true);
      if(center<0) continue;
      const c=center%nav.cols,r=Math.floor(center/nav.cols);
      for(let y=Math.max(0,r-2);y<=Math.min(nav.rows-1,r+2);y++) {
        for(let x=Math.max(0,c-2);x<=Math.min(nav.cols-1,c+2);x++) {
          const i=y*nav.cols+x;
          if(distance(g,nav.points[i])<=26) front.density[i]++;
        }
      }
    }
    for(const corpse of game.corpses) if(!corpse.dead&&game.time-corpse.born>rules.corpseGrace) {
      const i=nav.node(corpse,true);if(i>=0) front.inflammation[i]+=dt*.12;
    }
    let damaged=0,count=0;
    front.peakDensity=0;
    for(let i=0;i<front.infection.length;i++) {
      const density=front.density[i];
      const target=density?Math.min(1,.30+.14*density):0;
      const current=front.infection[i];
      front.infection[i]=current+(target-current)*(density?.36:.13);
      front.inflammation[i]=clamp(front.inflammation[i]+dt*(density>=4?.055:-.04),0,1);
      front.damage[i]=clamp(front.damage[i]+dt*front.inflammation[i]*rules.tissueDamage,0,1);
      damaged+=front.damage[i];
      if(front.infection[i]>.15) count++;
      front.peakDensity=Math.max(front.peakDensity,density);
    }
    game.health=clamp(100*(1-4*damaged/front.damage.length),0,100);
    front.area=count/front.infection.length;
  }
  if(game.time+1e-8<front.nextSignal) return;
  front.nextSignal=game.time+rules.signalInterval;
  front.source.fill(0);
  for(let i=0;i<front.source.length;i++) {
    if(!nav.reachable[i]) continue;
    front.source[i]=front.inflammation[i]*.18+front.density[i]*.55;
  }
  for(const cell of game.allies) if(cell.meal&&!cell.dead) {
    const i=nav.node(cell,true);
    if(i>=0) front.source[i]+=.28;
  }
  const {signal,source,scratch}=front;
  for(let pass=0;pass<4;pass++) {
    for(let i=0;i<signal.length;i++) {
      if(!nav.reachable[i]) continue;
      let upstream=0;
      for(const n of nav.links[i]) upstream=Math.max(upstream,signal[n]);
      scratch[i]=Math.max(source[i],signal[i]*rules.signalDecay,upstream*rules.signalSpread);
    }
    signal.set(scratch);
  }
}