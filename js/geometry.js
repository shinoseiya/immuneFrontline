import { WORLD } from './config.js';
export const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
export const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
export function unit(x,y) {
  const length = Math.hypot(x,y);
  return length ? { x:x/length, y:y/length } : { x:0,y:0 };
}
export function clear(world,x,y,r) {
  return x >= r && y >= r && x <= WORLD.width-r && y <= WORLD.height-r
    && world.every(o => o.dead || (x-o.x)**2+(y-o.y)**2 >= (o.r+r)**2);
}
export function move(world,actor,x,y,speed,dt) {
  const goalX = actor.x + x*speed*dt, goalY = actor.y + y*speed*dt;
  const r = actor.r;
  actor.moving = false;
  if (clear(world,goalX,goalY,r)) {
    actor.x = goalX; actor.y = goalY; actor.moving = Boolean(x || y);
    return;
  }
  if (x && clear(world,goalX,actor.y,r)) { actor.x = goalX; actor.moving = true; }
  if (y && clear(world,actor.x,goalY,r)) { actor.y = goalY; actor.moving = true; }
}
export function nearPoint(world,x,y,r,random=Math.random) {
  if (clear(world,x,y,r)) return {x,y};
  const offset = random()*Math.PI*2;
  for (let ring=3; ring<90; ring+=3) {
    for (let i=0;i<20;i++) {
      const angle = offset+i*Math.PI/10;
      const px=x+Math.cos(angle)*ring, py=y+Math.sin(angle)*ring;
      if (clear(world,px,py,r)) return {x:px,y:py};
    }
  }
  return {x:180,y:503};
}
export function visible(world,a,b,r) {
  const steps = Math.ceil(distance(a,b)/4);
  for (let i=1;i<=steps;i++) {
    if (!clear(world,a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,r)) return false;
  }
  return true;
}
export class Navigation {
  constructor(tissue) {
    this.tissue = tissue;
    const step = WORLD.grid, r = WORLD.clearance;
    this.columns = Math.floor(WORLD.width/step);
    this.rows = Math.floor(WORLD.height/step);
    this.points = Array.from({length:this.columns*this.rows},(_,i)=>({
      x:(i%this.columns+.5)*step,y:(Math.floor(i/this.columns)+.5)*step
    }));
    this.links = this.points.map((p,i) => {
      if (!clear(tissue,p.x,p.y,r)) return null;
      const x=i%this.columns, y=Math.floor(i/this.columns);
      const links=[];
      for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
        if ((!dx&&!dy)||x+dx<0||x+dx>=this.columns||y+dy<0||y+dy>=this.rows) continue;
        const n=i+dy*this.columns+dx;
        if (visible(tissue,p,this.points[n],r)) links.push(n);
      }
      return links;
    });
  }
  closest(p,r=WORLD.clearance,maxY=WORLD.height) {
    let best=-1, min=Infinity;
    const x=Math.floor(p.x/WORLD.grid), y=Math.floor(p.y/WORLD.grid);
    for (let dy=-4;dy<=4;dy++) for (let dx=-4;dx<=4;dx++) {
      if (x+dx<0||x+dx>=this.columns||y+dy<0||y+dy>=this.rows) continue;
      const i=(y+dy)*this.columns+x+dx;
      if (!this.links[i] || this.points[i].y>maxY) continue;
      const d=distance(this.points[i],p);
      if (d<min && visible(this.tissue,p,this.points[i],r)) { min=d; best=i; }
    }
    return best;
  }
  route(from,to,r,maxY=WORLD.height) {
    if (to.y>maxY) return [];
    if (visible(this.tissue,from,to,r)) return [to];
    const a=this.closest(from,r,maxY), b=this.closest(to,r,maxY);
    if (a<0 || b<0) return [];
    const parents=new Int32Array(this.points.length).fill(-1);
    const queue=[a];
    parents[a]=a;
    for (let head=0;head<queue.length && parents[b]<0;head++) {
      for (const n of this.links[queue[head]]) {
        if (parents[n]>=0 || this.points[n].y>maxY) continue;
        parents[n]=queue[head]; queue.push(n);
      }
    }
    if (parents[b]<0) return [];
    const path=[to];
    for (let i=b;i!==a;i=parents[i]) path.push(this.points[i]);
    path.push(this.points[a]);
    return path.reverse();
  }
}