import { WORLD } from './config.js';
import { TILE } from './maze.js';
import { antibody,circle,drawCell,drawGerm } from './characters.js';
import { clamp } from './geometry.js';

const terrainInk={
  [TILE.path]:'#ffe0cd',[TILE.plaza]:'#ffebd5',[TILE.room]:'#ffe8dd',
  [TILE.wound]:'#ffebd5',[TILE.spawn]:'#ffebd5',
  [TILE.rescue]:'#d9efda',[TILE.vessel]:'#ec9fae',[TILE.slow]:'#90dce4'
};
function terrainCanvas(maze) {
  const image=document.createElement('canvas'),s=maze.tileSize;
  image.width=maze.cols*s;image.height=maze.rows*s;
  const c=image.getContext('2d'),{tiles,cols}=maze;
  for(let i=0;i<tiles.length;i++) {
    const x=i%cols*s,y=Math.floor(i/cols)*s,code=tiles[i];
    if(code!==TILE.wall) {
      c.fillStyle=terrainInk[code];c.fillRect(x,y,s,s);
      if(code===TILE.slow) {
        c.strokeStyle='#2d869ca0';c.lineWidth=1.5;
        c.beginPath();c.moveTo(x+3,y+s-3);c.lineTo(x+s-3,y+3);c.stroke();
      }
      continue;
    }
    c.fillStyle=(i%7===0?'#d083a4':'#d68aa9');c.fillRect(x,y,s,s);
    if(i%3===0) {
      circle(c,x+5.5,y+5.5,4.7,'#e396b090','#b9658c60',.65);
      circle(c,x+5.7,y+5.4,1.55,'#ac628c9f');
    } else if(i%3===1) {
      circle(c,x+7.3,y+5.6,3.2,'#e9a1b060','#b9658c60',.6);
      circle(c,x+7.3,y+5.6,1.2,'#ad668c93');
    }
    // Keep the boundary ink inside the solid tile.
    c.fillStyle='#9d537f';
    if(y>0&&tiles[i-cols]!==TILE.wall) c.fillRect(x,y,s,1.8);
    if(y<image.height-s&&tiles[i+cols]!==TILE.wall) c.fillRect(x,y+s-1.8,s,1.8);
    if(x>0&&tiles[i-1]!==TILE.wall) c.fillRect(x,y,1.8,s);
    if(x<image.width-s&&tiles[i+1]!==TILE.wall) c.fillRect(x+s-1.8,y,1.8,s);
  }
  c.beginPath();
  maze.cut.forEach(([x,y],i)=>i===0?c.moveTo(x,y):c.lineTo(x,y));
  c.closePath();c.fillStyle='#ad4766';c.fill();
  c.strokeStyle='#ef9a9c';c.lineWidth=4;c.lineJoin='round';c.stroke();
  c.beginPath();c.moveTo(132,34);c.lineTo(167,34);c.lineTo(151,75);c.lineTo(151,47);c.closePath();
  c.fillStyle='#773957';c.fill();
  return image;
}
function anatomy(c,game,top) {
  const {source,rescue,entries}=game.stage,stop=top+WORLD.view;
  c.font='bold 12px sans-serif';c.textAlign='center';
  if(top<source.y+32) {
    c.fillStyle='#7d3a59';
    c.fillText('傷口',source.x+39,source.y-4);
  }
  if(stop>rescue.y-56) {
    circle(c,rescue.x,rescue.y,game.stage.rescueRadius,'#a9ead758','#67af9b',1.6);
    c.fillStyle='#38675c';c.fillText('救援地点',rescue.x,rescue.y-20);
    c.fillStyle='#833a62';c.fillText('血管',rescue.x,rescue.y+65);
    for(const p of entries) circle(c,p.x,p.y,4.5,'#fff7d3','#ba728e',1);
  }
}
function drawLayers(c,game,top) {
  const {front,nav}=game, grid=WORLD.grid;
  const first=Math.max(0,Math.floor(top/grid))*nav.cols;
  const last=Math.min(nav.points.length,Math.ceil((top+WORLD.view)/grid)*nav.cols);
  for(let i=first;i<last;i++) {
    const p=nav.points[i], spread=front.infection[i], inflamed=front.inflammation[i], damage=front.damage[i];
    if(game.debugLayers?.infection!==false&&spread>.045) {
      c.fillStyle=spread>.58?'rgba(55,131,78,'+spread*.48+')':'rgba(158,184,57,'+spread*.43+')';
      c.fillRect(p.x-grid/2,p.y-grid/2,grid,grid);
    }
    if(inflamed>.12||damage>.03) {
      c.fillStyle='rgba(151,51,104,'+Math.min(.54,inflamed*.21+damage*.42)+')';
      c.fillRect(p.x-grid/2,p.y-grid/2,grid,grid);
    }
    if(game.debugLayers?.signal&&front.signal[i]>.02) {
      c.fillStyle='rgba(69,111,188,'+Math.min(.7,front.signal[i]*.35)+')';
      c.fillRect(p.x-4,p.y-4,8,8);
    }
  }
}
export class Renderer {
  constructor(canvas,mini){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.mini=mini;}
  paint(game,clock=game.time) {
    const {ctx:c,canvas}=this,top=game.camera,w=WORLD.width,v=WORLD.view;
    const ratio=Math.min(3,window.devicePixelRatio||1);
    const width=Math.round(w*ratio),height=Math.round(v*ratio);
    if(canvas.width!==width||canvas.height!==height) {canvas.width=width;canvas.height=height;}
    c.setTransform(width/w,0,0,height/v,0,0);
    if(this.maze!==game.stage.maze) {
      this.maze=game.stage.maze;this.terrain=terrainCanvas(this.maze);
    }
    c.drawImage(this.terrain,0,top,w,v,0,0,w,v);
    c.save();c.translate(0,-top);
    const on=o=>o.y>=top-65&&o.y<=top+v+65;
    for(let row=Math.floor(top/40);row<Math.ceil((top+v)/40);row++) {
      for(let n=0;n<12;n++) {
        const x=(row*97.1+n*79.8)%w,y=row*40+(n*23)%40;
        if(this.maze.tiles[game.nav.tileAt(x,y)]!==TILE.wall) circle(c,x,y,n%4===0?1.5:.75,'#fffaf1a0');
      }
    }
    drawLayers(c,game,top);
    anatomy(c,game,top);
    for(const corpse of game.corpses) if(on(corpse)) {
      const a=corpse.caught,m=a?.meal;
      const f=m?clamp((game.time-m.started)/(m.done-m.started),0,1):0;
      drawCell(c,corpse.type,corpse.x+(a?a.x-corpse.x:0)*f,corpse.y+(a?a.y-corpse.y:0)*f,
        corpse.r*(1-f*.8),{resting:true});
    }
    for(const g of game.germs) {
      if(!on(g)&&!(g.caught&&on(g.caught))) continue;
      const holder=g.caught,m=holder?.meal;
      const p=m?clamp((game.time-m.started)/(m.done-m.started),0,1):0;
      drawGerm(c,g.type,g.x+(holder?holder.x-g.x:0)*p,g.y+(holder?holder.y-g.y:0)*p,g.r*(1-p*.86),
        {angle:g.angle*.35,time:clock,shield:g.shield});
      if(g.type==='boss') {
        circle(c,g.x,g.y,game.rules.bossReach,null,'#a855a3a0',1.5);
        c.fillStyle='#55324d';c.fillRect(g.x-25,g.y-29,50,5);
        c.fillStyle='#ffbd70';c.fillRect(g.x-25,g.y-29,50*(g.power/g.maxPower),5);
      } else if(g.settled) {
        circle(c,g.x,g.y,g.r+4,null,'#925ed68a',1.2);
      }
      if(game.phase==='escape'&&g.chaseState) {
        c.font='bold 11px sans-serif';c.textAlign='center';
        c.fillStyle=g.chaseState==='route'?'#854425':g.sprinting?'#923951':'#755698';
        c.fillText(g.chaseState==='route'?'»':g.sprinting?'!':'?',g.x,g.y-g.r-4);
      }
    }
    if(game.phase==='fight'&&game.guidance) {
      const p=game.player;
      c.setLineDash([3,5]);circle(c,p.x,p.y,game.rules.guideIn,'#8bd6cf13','#588da46a',1);c.setLineDash([]);
    }
    const candidate=game.nearest;
    const cells=game.phase==='fight'?game.allies:[...game.allies,...game.redCells];
    for(const a of cells) if(on(a)&&!a.dead&&!a.rescued) {
      if(a.type==='helper') circle(c,a.x,a.y,game.defs.helper.range,'#9eedb528','#4aa68180',1);
      if(a===game.player) circle(c,a.x,a.y,a.r+6,'#bce7ff60','#327bb1',2.1);
      else if(a===candidate) circle(c,a.x,a.y,a.r+6+Math.sin(clock*9),'#fff0ae88','#fff5ba',2);
      else if(a.guided) circle(c,a.x,a.y,a.r+4,null,'#6caaa2b8',1.3);
      if(game.debugLayers?.paths&&a.waypoint) {
        c.strokeStyle='#6354bb';c.lineWidth=1;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(a.waypoint.x,a.waypoint.y);c.stroke();
      }
      drawCell(c,a.type,a.x,a.y,a.r,{time:clock,moving:a.moving,effect:a.effect,
        tired:a.type==='red'&&game.phase==='escape'||a.exhaustedUntil!==null||a.hp<28,
        exhausted:a.exhaustedUntil!==null,win:game.result==='win'});
      if(a.meal) {
        c.fillStyle='#653f5c';c.fillRect(a.x-8,a.y+12,16,2);
        c.fillStyle='#ffe1a3';c.fillRect(a.x-8,a.y+12,16*clamp((a.meal.done-game.time)/(a.meal.done-a.meal.started),0,1),2);
      }
    }
    if(game.red.retreatAt!==undefined&&game.phase==='fight'&&clock-game.red.retreatAt<1.25) {
      const t=(clock-game.red.retreatAt)/1.25;
      drawCell(c,'red',game.red.x,game.red.y+(2665-game.red.y)*t,9*(1-t*.6),{time:clock,moving:true});
    }
    for(const a of game.antibodies) if(on(a)) antibody(c,a.x,a.y,1.06);
    for(const f of game.effects) if(on(f)) {
      const age=clock-f.start, big=['arrival','swap','win'].includes(f.type), end=big?.95:.43;
      if(age<0||age>end) continue;
      c.save();c.globalAlpha=1-age/end;
      const color={hit:'#aa315d',mark:'#ffd67b',split:'#e6ffbc',clean:'#81e3c2',swap:'#b9faff',eat:'#fff7c6'}[f.type]??'#fff1b7';
      circle(c,f.x,f.y,4+age*(big?48:28),null,color,big?2.2:1.4);
      if(f.type==='split'&&f.from) {
        const t=clamp(age/.25,0,1);
        circle(c,f.x+(f.from.x-f.x)*t,f.y+(f.from.y-f.y)*t,3,'#bdf794');
      }
      c.restore();
    }
    c.restore();
    this.mini.hidden=game.phase!=='fight';
    if(!this.mini.hidden) this.map(game,top);
  }
  map(game,top) {
    const {mini}=this,c=mini.getContext('2d'),w=mini.width,h=mini.height;
    const sx=w/WORLD.width,sy=h/WORLD.height;
    c.drawImage(this.terrain,0,0,w,h);
    c.fillStyle='#47945b';
    const {nav,front}=game;
    for(let i=0;i<front.infection.length;i++) if(front.infection[i]>.19) {
      const p=nav.points[i];c.fillRect((p.x-6)*sx,(p.y-6)*sy,12*sx+1,12*sy+1);
    }
    c.fillStyle='#ee937e';c.fillRect(0,0,w,5);
    c.fillStyle='#88e3c8';c.fillRect(0,h-9,w,5);
    for(const a of game.allies) circle(c,a.x*sx,a.y*sy,1.75,'#d4e6ff');
    if(game.remaining<=12) for(const g of game.germs) circle(c,g.x*sx,g.y*sy,3,'#dcff97','#527837',1);
    if(game.boss&&!game.boss.dead) circle(c,game.boss.x*sx,game.boss.y*sy,4,'#ea82e0','#633a64',1.3);
    c.strokeStyle='#fff4d0';c.lineWidth=2;c.strokeRect(1,top*sy+1,w-2,WORLD.view*sy-2);
    circle(c,game.player.x*sx,game.player.y*sy,4,'#50dcff','#fff',1);
  }
}
export function paintTitle(canvas) {
  const c=canvas.getContext('2d');
  c.scale(2,2);
  const w=canvas.width/2,h=canvas.height/2, size=w<250?.56:1;
  const gradient=c.createRadialGradient(w*.53,h*.47,4,w*.53,h*.47,w*.68);
  gradient.addColorStop(0,'#ffbc9e');gradient.addColorStop(.6,'#f18c8a');gradient.addColorStop(1,'#c96083');
  c.fillStyle=gradient;c.fillRect(0,0,w,h);
  for(let i=0;i<85;i++) circle(c,(i*97.19)%w,(i*127.6)%h,i%8===0?2:1,'#fff3e1a1');
  c.save();c.translate(w*.52,h*.53);c.rotate(-.23);
  for (const r of [75,96,118].map(r=>r*size)) {
    c.beginPath();c.ellipse(0,0,r*1.28,r*.70,0,0,Math.PI*2);
    c.strokeStyle='#ffe6ccc5';c.lineWidth=.85;c.stroke();
  }
  c.restore();
  circle(c,w*.52,h*.56,60*size,'#ffdebe54','#fff7d587',1);
  drawCell(c,'red',w*.51,h*.53,49*size);
  drawCell(c,'neut',w*.23,h*.66,21*size);
  drawCell(c,'helper',w*.77,h*.75,21*size);
  drawCell(c,'plasma',w*.75,h*.24,21*size);
  drawGerm(c,'normal',w*.24,h*.25,15*size);
  drawGerm(c,'capsule',w*.86,h*.50,13*size,{angle:.45});
  antibody(c,w*.66,h*.28,1.8,'#fff9d3');
  antibody(c,w*.84,h*.21,1.25,'#fff9d3');
  for(const [x,y,r] of [[.39,.18,7],[.13,.48,5],[.64,.76,7],[.93,.67,5]]) {
    c.fillStyle='#fff4d8';c.beginPath();
    c.moveTo(w*x,h*y-r);c.quadraticCurveTo(w*x+1,h*y-1,w*x+r,h*y);
    c.quadraticCurveTo(w*x+1,h*y+1,w*x,h*y+r);
    c.quadraticCurveTo(w*x-1,h*y+1,w*x-r,h*y);c.quadraticCurveTo(w*x-1,h*y-1,w*x,h*y-r);c.fill();
  }
  c.setTransform(1,0,0,1,0,0);
}
