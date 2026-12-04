import { WORLD } from './config.js';
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export function unit(x,y) {
  const length=Math.hypot(x,y)||1;
  return {x:x/length,y:y/length};
}
export class Spatial {
  constructor(size=48) {this.size=size;this.cells=new Map();}
  key(x,y){return y*128+x;}
  build(items) {
    this.cells.clear();
    for(const item of items) {
      const key=this.key(Math.floor(item.x/this.size),Math.floor(item.y/this.size));
      if(!this.cells.has(key)) this.cells.set(key,[]);
      this.cells.get(key).push(item);
    }
  }
  *near(x,y,r) {
    const s=this.size;
    for(let row=Math.floor((y-r)/s);row<=Math.floor((y+r)/s);row++) {
      for(let col=Math.floor((x-r)/s);col<=Math.floor((x+r)/s);col++) {
        yield* this.cells.get(this.key(col,row))??[];
      }
    }
  }
}
export class Navigation {
  constructor(tissue,start) {
    this.obstacles=new Spatial(60);this.obstacles.build(tissue);
    const step=WORLD.grid;
    this.cols=WORLD.width/step;this.rows=WORLD.height/step;
    this.points=Array.from({length:this.cols*this.rows},(_,i)=>({x:(i%this.cols+.5)*step,y:(Math.floor(i/this.cols)+.5)*step}));
    const free=this.points.map(p=>this.clear(p.x,p.y,WORLD.clearance));
    this.links=this.points.map((p,i)=>{
      if(!free[i]) return [];
      const links=[],col=i%this.cols,row=Math.floor(i/this.cols);
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
        const n=i+dy*this.cols+dx;
        if((dx||dy)&&col+dx>=0&&col+dx<this.cols&&row+dy>=0&&row+dy<this.rows&&free[n]&&
            this.visible(p,this.points[n],WORLD.clearance)) links.push(n);
      }
      return links;
    });
    this.reachable=new Uint8Array(this.points.length).fill(1);
    const first=this.node(start,true);
    this.reachable=this.field(first).map(d=>d>=0?1:0);
    this.links=this.links.map((ns,i)=>this.reachable[i]?ns:[]);
    this.cache=new Map();
  }
  clear(x,y,r) {
    if(x<r||y<r||x>WORLD.width-r||y>WORLD.height-r) return false;
    for(const o of this.obstacles.near(x,y,42)) if((x-o.x)**2+(y-o.y)**2<(o.r+r)**2) return false;
    return true;
  }
  visible(a,b,r=0) {
    const count=Math.ceil(distance(a,b)/5);
    for(let i=1;i<=count;i++) if(!this.clear(a.x+(b.x-a.x)*i/count,a.y+(b.y-a.y)*i/count,r)) return false;
    return true;
  }
  node(p,loose=false) {
    const {cols,rows}=this;
    const x=Math.floor(p.x/WORLD.grid),y=Math.floor(p.y/WORLD.grid);
    let chosen=-1,best=Infinity;
    for(let dy=-3;dy<=3;dy++) for(let dx=-3;dx<=3;dx++) {
      if(x+dx<0||x+dx>=cols||y+dy<0||y+dy>=rows) continue;
      const i=(y+dy)*cols+x+dx;
      if(!this.reachable[i]||!this.links[i].length) continue;
      const q=this.points[i],d=(q.x-p.x)**2+(q.y-p.y)**2;
      if(d<best&&(loose||this.visible(p,q,5))) {best=d;chosen=i;}
    }
    return chosen;
  }
  open(p) {
    const i=this.node(p,true);
    if(i>=0) return {...this.points[i]};
    let best=Infinity,point;
    for(let n=0;n<this.points.length;n++) if(this.reachable[n]) {
      const d=distance(p,this.points[n]);
      if(d<best) {best=d;point=this.points[n];}
    }
    return {...point};
  }
  field(target) {
    const steps=new Int16Array(this.points.length).fill(-1);
    if(target<0) return steps;
    const queue=new Int32Array(this.points.length);queue[0]=target;steps[target]=0;
    for(let head=0,tail=1;head<tail;head++) {
      const i=queue[head];
      for(const n of this.links[i]) if(steps[n]<0) {steps[n]=steps[i]+1;queue[tail++]=n;}
    }
    return steps;
  }
  toward(from,to,r) {
    if(distance(from,to)<84&&this.visible(from,to,r)) return to;
    const a=this.node(from),b=this.node(to,true);
    if(b<0||a<0) return this.open(from);
    if(a===b) return this.points[b];
    if(!this.cache.has(b)) {
      if(this.cache.size>=48) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(b,this.field(b));
    }
    const field=this.cache.get(b);
    let current=a,point=this.points[a];
    for(let i=0;i<5;i++) {
      let best=current;
      for(const n of this.links[current]) if(field[n]>=0&&field[n]<field[best]) best=n;
      if(best===current||!this.visible(from,this.points[best],r)) break;
      current=best;point=this.points[best];
    }
    return point;
  }
  move(actor,dx,dy,speed,dt) {
    const x=actor.x+dx*speed*dt,y=actor.y+dy*speed*dt,r=actor.navR??actor.r;
    actor.moving=false;
    if(!dx&&!dy) return;
    if(this.clear(x,y,r)) {actor.x=x;actor.y=y;actor.moving=true;return;}
    if(dx&&this.clear(x,actor.y,r)) {actor.x=x;actor.moving=true;}
    if(dy&&this.clear(actor.x,y,r)) {actor.y=y;actor.moving=true;}
  }
}