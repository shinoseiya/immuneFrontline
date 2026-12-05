import { WORLD } from './config.js';
import { TILE } from './maze.js';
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
function segmentBox(ax,ay,dx,dy,l,t,r,b) {
  let from=0,to=1;
  if(dx===0) {if(ax<l||ax>r) return false;}
  else {
    const a=(l-ax)/dx,z=(r-ax)/dx;
    from=Math.max(from,Math.min(a,z));to=Math.min(to,Math.max(a,z));
  }
  if(dy===0) return ay>=t&&ay<=b&&from<=to;
  const a=(t-ay)/dy,z=(b-ay)/dy;
  return Math.max(from,Math.min(a,z))<=Math.min(to,Math.max(a,z));
}
function segmentCircle(ax,ay,dx,dy,x,y,r) {
  const t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);
  return (ax+dx*t-x)**2+(ay+dy*t-y)**2<r*r;
}
export class Navigation {
  constructor(maze,start) {
    this.maze=maze;
    const step=maze.tileSize,r=WORLD.clearance;
    this.cols=maze.cols;this.rows=maze.rows;
    this.points=Array.from(maze.tiles,(_,i)=>({x:(i%this.cols+.5)*step,y:(Math.floor(i/this.cols)+.5)*step}));
    const adjacent=(i,diagonal)=>{
      const ns=[],x=i%this.cols,y=Math.floor(i/this.cols);
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
        if((!dx&&!dy)||(!diagonal&&dx&&dy)||x+dx<0||x+dx>=this.cols||y+dy<0||y+dy>=this.rows) continue;
        ns.push(i+dy*this.cols+dx);
      }
      return ns;
    };
    this.floorLinks=this.points.map((_,i)=>maze.tiles[i]===TILE.wall?[]:
      adjacent(i,false).filter(n=>maze.tiles[n]!==TILE.wall));
    this.floorCount=maze.tiles.reduce((n,code)=>n+(code!==TILE.wall),0);
    this.infectionPatch=this.floorLinks.map((links,i)=>{
      if(!links.length) return [];
      return [...new Set([i,...links,...links.flatMap(n=>this.floorLinks[n])])];
    });
    const free=this.points.map(p=>this.clear(p.x,p.y,r));
    this.links=this.points.map((p,i)=>free[i]?adjacent(i,true).filter(n=>
      free[n]&&this.visible(p,this.points[n],r)):[]);
    this.reachable=new Uint8Array(this.points.length).fill(1);
    this.reachable=this.field(this.node(start,true)).map(d=>d>=0?1:0);
    this.links=this.links.map((ns,i)=>this.reachable[i]?ns:[]);
    this.cache=new Map();
  }
  tileAt(x,y) {
    const {tileSize:s}=this.maze,col=Math.floor(x/s),row=Math.floor(y/s);
    return col<0||row<0||col>=this.cols||row>=this.rows?-1:row*this.cols+col;
  }
  clear(x,y,r) {
    const {tileSize:s,tiles}=this.maze;
    if(x<r||y<r||x>this.cols*s-r||y>this.rows*s-r) return false;
    for(let ty=Math.floor((y-r)/s);ty<=Math.min(this.rows-1,Math.floor((y+r)/s));ty++) {
      for(let tx=Math.floor((x-r)/s);tx<=Math.min(this.cols-1,Math.floor((x+r)/s));tx++) {
        if(tiles[ty*this.cols+tx]!==TILE.wall) continue;
        if(!r) return false;
        const dx=x-clamp(x,tx*s,(tx+1)*s),dy=y-clamp(y,ty*s,(ty+1)*s);
        if(dx*dx+dy*dy<r*r) return false;
      }
    }
    return true;
  }
  visible(a,b,r=0) {
    if(!this.clear(a.x,a.y,r)||!this.clear(b.x,b.y,r)) return false;
    const {tileSize:s,tiles}=this.maze, dx=b.x-a.x,dy=b.y-a.y;
    const pad=Math.max(0,r-1e-6);
    for(let ty=Math.floor((Math.min(a.y,b.y)-r)/s);ty<=Math.min(this.rows-1,Math.floor((Math.max(a.y,b.y)+r)/s));ty++) {
      for(let tx=Math.floor((Math.min(a.x,b.x)-r)/s);tx<=Math.min(this.cols-1,Math.floor((Math.max(a.x,b.x)+r)/s));tx++) {
        if(tiles[ty*this.cols+tx]!==TILE.wall) continue;
        const l=tx*s,t=ty*s,right=l+s,bottom=t+s;
        if(segmentBox(a.x,a.y,dx,dy,l-pad,t,right+pad,bottom)||
           segmentBox(a.x,a.y,dx,dy,l,t-pad,right,bottom+pad)) return false;
        if(pad&&(segmentCircle(a.x,a.y,dx,dy,l,t,pad)||segmentCircle(a.x,a.y,dx,dy,right,t,pad)||
          segmentCircle(a.x,a.y,dx,dy,l,bottom,pad)||segmentCircle(a.x,a.y,dx,dy,right,bottom,pad))) return false;
      }
    }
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
  routeField(target) {
    if(!this.cache.has(target)) {
      if(this.cache.size>=48) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(target,this.field(target));
    }
    return this.cache.get(target);
  }
  toward(from,to,r) {
    if(distance(from,to)<84&&this.visible(from,to,r)) return to;
    const a=this.node(from),b=this.node(to,true);
    if(b<0||a<0) return this.open(from);
    if(a===b) return this.points[b];
    const field=this.routeField(b);
    let current=a,point=this.points[a];
    for(let i=0;i<5;i++) {
      let best=current;
      for(const n of this.links[current]) if(field[n]>=0&&field[n]<field[best]) best=n;
      if(best===current||!this.visible(from,this.points[best],r)) break;
      current=best;point=this.points[best];
    }
    return point;
  }
  cornerAssist(actor,input) {
    const direction=unit(input.x,input.y);
    if(!input.tiltAxis||(!direction.x&&!direction.y)) return direction;
    const forward=input.tiltAxis==='x'?{x:input.x,y:0}:{x:0,y:input.y};
    const side={x:Math.abs(forward.y),y:Math.abs(forward.x)};
    const radius=actor.navR??actor.r;
    const ahead=(base,dir,length)=>({x:base.x+dir.x*length,y:base.y+dir.y*length});
    const open=(base,dir,length)=>this.visible(base,ahead(base,dir,length),radius);
    if(open(actor,forward,9)) {
      if(open(actor,direction,9)) return direction;
      return forward;
    }
    for(let offset=2;offset<=12;offset+=2) {
      for(const sign of [1,-1]) {
        const lateral={x:side.x*sign,y:side.y*sign};
        const shifted=ahead(actor,lateral,offset);
        if(open(actor,lateral,offset)&&open(shifted,forward,16)) return lateral;
      }
    }
    return direction;
  }
  move(actor,dx,dy,speed,dt) {
    const x=actor.x+dx*speed*dt,y=actor.y+dy*speed*dt,r=actor.navR??actor.r;
    actor.moving=false;
    if(!dx&&!dy) return;
    if(this.visible(actor,{x,y},r)) {actor.x=x;actor.y=y;actor.moving=true;return;}
    if(dx&&this.visible(actor,{x,y:actor.y},r)) {actor.x=x;actor.moving=true;}
    if(dy&&this.visible(actor,{x:actor.x,y},r)) {actor.y=y;actor.moving=true;}
  }
}