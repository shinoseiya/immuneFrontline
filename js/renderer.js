import { WORLD } from './config.js';
import { SECTIONS } from './stages.js';
import { antibody,circle,drawCell,drawGerm } from './characters.js';
import { clamp } from './geometry.js';

function tissue(c,t,i) {
  const x=t.x,y=t.y,r=t.r,gradient=c.createRadialGradient(x-r*.3,y-r*.65,2,x,y,r*1.2);
  gradient.addColorStop(0,'#ffe4d4');gradient.addColorStop(1,i%3===0?'#e39baf':'#d993ad');
  circle(c,x+1,y+3,r,'#8c426525');
  circle(c,x,y,r,gradient,'#bd7797',1.2);
  circle(c,x,y,r-3,null,'#fff2e8b0',1);
  circle(c,x+r*.16,y-r*.10,r*.29,'#d3829f8a','#b36c9355');
  for(let j=0;j<4;j++) {
    const angle=i*.8+j*1.6;
    circle(c,x+Math.cos(angle)*r*.66,y+Math.sin(angle)*r*.66,1.2,'#ae608054');
  }
}
function anatomy(c,game,top) {
  const stop=top+WORLD.view;
  for(const {y,name} of SECTIONS) if(y>=top-25&&y<=stop+18) {
    c.fillStyle='#f9d7dcaf';c.fillRect(0,y,WORLD.width,20);
    c.fillStyle='#914461';c.font='bold 10px sans-serif';c.textAlign='left';c.fillText(name,13,y+14);
  }
  if(top<112) {
    c.fillStyle='#e3a48a';c.fillRect(0,0,WORLD.width,26);
    c.fillStyle='#ffcbb2';c.fillRect(0,4,WORLD.width,8);
    c.beginPath();c.moveTo(115,0);c.lineTo(243,0);c.quadraticCurveTo(217,92,183,122);
    c.quadraticCurveTo(146,100,115,0);c.fillStyle='#b76081';c.fill();
    c.fillStyle='#ffebdc';c.font='bold 13px sans-serif';c.textAlign='center';c.fillText('皮膚の傷口',180,28);
  }
  if(stop>game.stage.rescue.y-100) {
    const y=game.stage.rescue.y;
    circle(c,180,y,game.stage.rescueRadius,'#a9ead78c','#67af9b',2);
    circle(c,180,y,game.stage.rescueRadius-6,null,'#fffbe7',1.4);
    c.font='bold 13px sans-serif';c.textAlign='center';c.fillStyle='#38675c';c.fillText('救援地点',180,y-19);
    c.beginPath();c.moveTo(-10,2658);c.bezierCurveTo(80,2602,235,2724,370,2641);
    c.lineCap='round';
    for(const [w,style] of [[32,'#c57998'],[27,'#f4a9b9'],[19,'#fbc8c4']]) {c.lineWidth=w;c.strokeStyle=style;c.stroke();}
    for(const point of game.stage.entries) circle(c,point.x,point.y,4.8,'#fff7d3','#ba728e',1);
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
    const gradient=c.createLinearGradient(0,0,w,v);
    gradient.addColorStop(0,'#ffd9cd');gradient.addColorStop(1,'#edb3cb');
    c.fillStyle=gradient;c.fillRect(0,0,w,v);
    c.save();c.translate(0,-top);
    const on=o=>o.y>=top-65&&o.y<=top+v+65;
    for(let row=Math.floor(top/40);row<Math.ceil((top+v)/40);row++) {
      for(let n=0;n<16;n++) circle(c,(row*97.1+n*79.8)%w,row*40+(n*23)%40,n%4===0?1.5:.75,'#fff3e08b');
    }
    anatomy(c,game,top);
    drawLayers(c,game,top);
    for(const t of game.tissue) if(on(t)) tissue(c,t,t.id);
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
    }
    if(game.phase==='fight'&&game.guidance) {
      const p=game.player;
      c.setLineDash([3,5]);circle(c,p.x,p.y,game.rules.guideIn,'#8bd6cf13','#588da46a',1);c.setLineDash([]);
    }
    const candidate=game.nearest;
    const cells=game.phase==='fight'?game.allies:[...game.allies,game.red];
    for(const a of cells) if(on(a)&&!a.dead) {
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
    c.fillStyle='#4e344c';c.fillRect(0,0,w,h);
    c.fillStyle='#5da879';
    const {nav,front}=game;
    for(let i=0;i<front.infection.length;i++) if(front.infection[i]>.19) {
      const p=nav.points[i];c.fillRect((p.x-6)*sx,(p.y-6)*sy,12*sx+1,12*sy+1);
    }
    for(const t of game.tissue) circle(c,t.x*sx,t.y*sy,Math.max(2,t.r*sy),'#bc8da7');
    c.fillStyle='#ee937e';c.fillRect(0,0,w,5);
    c.fillStyle='#88e3c8';c.fillRect(0,h-9,w,5);
    for(const a of game.allies) circle(c,a.x*sx,a.y*sy,1.75,'#d4e6ff');
    if(game.remaining<=12) for(const g of game.germs) circle(c,g.x*sx,g.y*sy,3,'#dcff97','#527837',1);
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
