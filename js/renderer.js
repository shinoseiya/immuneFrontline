import { CELLS, RULES, WORLD } from './config.js';
import { VESSEL } from './stages.js';
import { agedCorpse, cellState, lowCapacity } from './cells.js';
import { clamp } from './geometry.js';
import { antibody, circle, drawCell, drawGerm } from './characters.js';

function path(ctx,points) {
  ctx.beginPath(); ctx.moveTo(...points[0]);
  for (let i=1;i<points.length-1;i++) {
    const [x,y]=points[i], [nx,ny]=points[i+1];
    ctx.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2);
  }
  ctx.lineTo(...points.at(-1));
}
function vessel(ctx) {
  ctx.lineCap='round';
  for (const [width,color] of [[33,'#d57999'],[29,'#ef9bb4'],[19,'#f9b6c9'],[1.6,'#fff0ea']]) {
    path(ctx,VESSEL);ctx.lineWidth=width;ctx.strokeStyle=color;
    if (width===1.6) ctx.setLineDash([4,8]);
    ctx.stroke();ctx.setLineDash([]);
  }
}
function drawFront(ctx,front) {
  const {size,columns,rows,tiles}=front;
  ctx.lineWidth=1.15;
  ctx.strokeStyle='#a13f687d';
  ctx.setLineDash([3,3]);
  for(let i=0;i<tiles.length;i++) {
    const intensity=tiles[i];
    if(!intensity) continue;
    const col=i%columns,row=Math.floor(i/columns),x=col*size,y=row*size;
    const bottom=Math.min(WORLD.height,y+size),right=x+size;
    ctx.fillStyle='rgba(164,48,98,'+(.045+intensity*.019)+')';
    ctx.fillRect(x,y,size,bottom-y);
    ctx.beginPath();
    if(col===0||!tiles[i-1]) {ctx.moveTo(x,y);ctx.lineTo(x,bottom);}
    if(col===columns-1||!tiles[i+1]) {ctx.moveTo(right,y);ctx.lineTo(right,bottom);}
    if(row===0||!tiles[i-columns]) {ctx.moveTo(x,y);ctx.lineTo(right,y);}
    if(row===rows-1||!tiles[i+columns]) {ctx.moveTo(x,bottom);ctx.lineTo(right,bottom);}
    ctx.stroke();
  }
  ctx.setLineDash([]);
}
function drawWound(ctx,game) {
  const {x,mouthY,width,tip,deepY,plateletStart,plateletTravel}=game.stage.wound;
  const {seal,deep}=game.objective, left=x-width/2,right=x+width/2;
  const deepTint=ctx.createLinearGradient(0,deepY,0,WORLD.height);
  deepTint.addColorStop(0,deep?'#bb456937':'#d06c9722');deepTint.addColorStop(1,'#a14b8425');
  ctx.fillStyle=deepTint;ctx.fillRect(0,deepY,WORLD.width,WORLD.height-deepY);
  ctx.setLineDash([6,5]);ctx.strokeStyle=deep?'#ac294f':'#985068';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(0,deepY);ctx.lineTo(WORLD.width,deepY);ctx.stroke();ctx.setLineDash([]);
  const shade=ctx.createLinearGradient(0,mouthY,0,tip);
  shade.addColorStop(0,'#963e67');shade.addColorStop(.55,'#d77c9b');shade.addColorStop(1,'#eea3b3');
  ctx.beginPath();ctx.moveTo(left,0);ctx.lineTo(right,0);ctx.lineTo(right,mouthY);
  ctx.bezierCurveTo(right-5,96,x+54,116,x+29,163);
  ctx.quadraticCurveTo(x+10,tip-8,x+2,tip);
  ctx.bezierCurveTo(x-33,tip-27,x-44,118,left,mouthY);
  ctx.closePath();ctx.fillStyle=shade;ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle='#ae5377';ctx.stroke();
  for(const [a,b] of [[0,left],[right,WORLD.width]]) {
    ctx.fillStyle='#f4a887';ctx.fillRect(a,0,b-a,mouthY);
    ctx.fillStyle='#ffcfac';ctx.fillRect(a,2,b-a,7);
    ctx.strokeStyle='#c65f73';ctx.beginPath();ctx.moveTo(a,mouthY);ctx.lineTo(b,mouthY);ctx.stroke();
  }
  ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillStyle='#74364e';
  ctx.fillText('皮膚表面',44,18);ctx.fillText('真皮深部',43,deepY+14);
  ctx.fillStyle='#fff2e6';ctx.fillText(seal>=1?'封鎖完了':'傷口',x,20);
  if(game.time>=plateletStart) {
    const amount=Math.min(1,(game.time-plateletStart)/plateletTravel);
    for(let i=0;i<9;i++) {
      const t=Math.max(0,amount-(1-amount)*i*.075);
      const px=x+(i-4)*(5+seal*12)+Math.sin(t*3+i)*12*(1-t);
      const py=501-(501-mouthY)*t + Math.cos(i*2)*6;
      circle(ctx,px,py,3.3+seal*1.8,'#ffe9a7','#ad7255',.9);
      circle(ctx,px-.6,py-.6,1.1,'#fff6d6');
    }
    if(seal>0) {
      ctx.beginPath();ctx.moveTo(x-width*.5*seal,mouthY);ctx.lineTo(x+width*.5*seal,mouthY);
      ctx.lineWidth=4;ctx.strokeStyle='#ffe4a6';ctx.stroke();
    }
  }
}
function tissueCell(ctx,o,i) {
  if (o.dead) {
    circle(ctx,o.x,o.y,o.r*.92,'#b974903a','#be7995',1.2);
    if(o.repair>0) {
      circle(ctx,o.x,o.y,o.r*(.20+.70*o.repair),'#cdf0ccaa','#71a98a',1.2);
      circle(ctx,o.x,o.y,2,'#fff9e3');
    }
    return;
  }
  if (o.infected) {drawGerm(ctx,'infected',o.x,o.y,o.r);return;}
  const gradient=ctx.createRadialGradient(o.x-o.r*.37,o.y-o.r*.57,2,o.x,o.y,o.r*1.35);
  gradient.addColorStop(0,i%3===0?'#ffded2':'#ffd6d5');
  gradient.addColorStop(1,i%3===0?'#efa9ad':'#e58faa');
  circle(ctx,o.x+1,o.y+2,o.r,'#a660892c');
  circle(ctx,o.x,o.y,o.r,gradient,i%3===0?'#db8b9b':'#cd819c',1.15);
  circle(ctx,o.x,o.y,o.r-3,null,'#fff1df75',.9);
  const nx=o.x+Math.sin(i*2)*o.r*.22, ny=o.y+Math.cos(i*3)*o.r*.22;
  circle(ctx,nx,ny,o.r*.30,'#ce769251','#b963854a',.6);
  circle(ctx,nx-1,ny-1,o.r*.10,'#fff0dc76');
  for (let j=0;j<4;j++) {
    const a=i*.7+j*1.7, r=o.r*(.52+(j%2)*.18);
    circle(ctx,o.x+Math.cos(a)*r,o.y+Math.sin(a)*r,1.1,'#bb617352');
  }
}
export class Renderer {
  constructor(canvas) {
    this.canvas=canvas;this.ctx=canvas.getContext('2d');
    this.back=document.createElement('canvas');this.back.width=WORLD.width;this.back.height=WORLD.height;
    const c=this.back.getContext('2d'), grad=c.createLinearGradient(0,0,360,540);
    grad.addColorStop(0,'#ffddd2');grad.addColorStop(.53,'#f9c6cd');grad.addColorStop(1,'#edb6d0');
    c.fillStyle=grad;c.fillRect(0,0,360,540);
    for(let i=0;i<390;i++) {
      const x=(i*73.19)%360, y=(i*137.71)%540;
      circle(c,x,y,i%7===0?1.5:.58,i%2?'#fff3df8e':'#b35c792f');
    }
    for(let y=46;y<470;y+=76) {
      c.beginPath();c.moveTo(0,y);
      c.bezierCurveTo(111,y+35,240,y-43,360,y+5);
      c.strokeStyle='#fff4db29';c.lineWidth=3;c.stroke();
    }
    vessel(c);
  }
  paint(game,clock=game.time) {
    const ratio=Math.min(3,window.devicePixelRatio||1), w=WORLD.width,h=WORLD.height;
    if(this.canvas.width!==Math.round(w*ratio)||this.canvas.height!==Math.round(h*ratio)) {
      this.canvas.width=Math.round(w*ratio);this.canvas.height=Math.round(h*ratio);
    }
    const c=this.ctx;
    c.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);
    c.drawImage(this.back,0,0);
    if(game.stage.wound) drawWound(c,game);
    drawFront(c,game.front);
    if(!game.stage.wound) {
    const {x,y}=game.stage.source;
    const sourceGlow=c.createRadialGradient(x,y,1,x,y,43);
    sourceGlow.addColorStop(0,game.index?'#bc65a8c0':'#ed696bbb');sourceGlow.addColorStop(1,'#ef7b9300');
    circle(c,x,y,43,sourceGlow);
    path(c,[[x-16,y-1],[x-9,y+5],[x-3,y-6],[x+4,y+4],[x+12,y-4]]);
    c.strokeStyle='#a74760';c.lineWidth=3;c.stroke();
    c.font='bold 9px sans-serif';c.textAlign='center';c.fillStyle='#803f60';
    c.fillText('感染源',x,y-14);
    }
    c.font='bold 9px sans-serif';c.textAlign='center';
    c.fillStyle='#803f60';c.fillText('血管・援軍入口',180,529);
    for(const {x,y} of game.stage.entries??[game.stage.entry]) circle(c,x,y,4,'#fff7d3b5','#bd7792',.9);
    if(game.inflammation>0) {
      for(const corpse of game.corpses) if (agedCorpse(game,corpse)) circle(c,corpse.x,corpse.y,19,'#ed63712f');
    }
    game.tissue.forEach((o,i)=>{
      tissueCell(c,o,i);
      if(o.infected) {
        c.fillStyle='#803657';c.fillRect(o.x-12,o.y+o.r+3,24,3);
        c.fillStyle='#fff1c2';c.fillRect(o.x-12,o.y+o.r+3,24*o.hp/55,3);
      }
    });
    for(const a of game.allies) {
      if(a.dead||a.type!=='helper') continue;
      circle(c,a.x,a.y,CELLS.helper.range,'#8fe5a83e','#3eaa7a90',1);
    }
    for(const corpse of game.corpses) {
      const carrier=corpse.caught, meal=carrier?.meal;
      const progress=meal?clamp((game.time-meal.started)/(meal.done-meal.started),0,1):0;
      const x=corpse.x+(carrier?carrier.x-corpse.x:0)*progress;
      const y=corpse.y+(carrier?carrier.y-corpse.y:0)*progress;
      const r=corpse.r*(1-progress*.85);
      c.save();c.globalAlpha=1-progress*.7;
      if (corpse.type==='tissue') circle(c,x,y,r*.8,'#b1a5b1','#8f8390',1);
      else drawCell(c,corpse.type,x,y,r,{resting:true});
      c.restore();
    }
    for(const g of game.germs) {
      if(g.type==='toxin') circle(c,g.x,g.y,RULES.toxinRange,'#9659d133','#9958b68e',1);
      const r=g.caught?g.r*.63:g.r;
      drawGerm(c,g.type,g.x,g.y,r,{time:clock,shield:g.shield,neutral:g.neutralUntil,angle:g.type==='virus'?0:g.heading*.38});
    }
    for(const a of game.antibodies) antibody(c,a.x,a.y,.85);
    const target=game.nearest;
    if(target) {
      const pulse=1.4*Math.sin(clock*10);
      const risky=cellState(target)==='exhausted';
      circle(c,target.x,target.y,target.r+5+pulse,risky?'#fcb0a55f':'#fff38242',risky?'#99334b':'#fff3a5',2.2);
      c.fillStyle='#68365a';c.font='bold 9px sans-serif';c.strokeStyle='#fff1df';c.lineWidth=3;
      c.strokeText(CELLS[target.type].name,target.x,target.y-16);
      c.fillText(CELLS[target.type].name,target.x,target.y-16);
    }
    for(const a of game.allies) {
      if(a.dead) continue;
      if(a===game.player) {
        circle(c,a.x,a.y,a.r+6,'#7ce3ff38','#286cba',2.4);
        circle(c,a.x,a.y,a.r+8,null,'#edfaff',1);
      }
      const exhausted=cellState(a)==='exhausted';
      drawCell(c,a.type,a.x,a.y,a.r,{time:clock,moving:a.moving||!exhausted&&game.result==='win',
        effect:a.effect,tired:lowCapacity(a)||a.capacity===0||a.hp<25,exhausted,win:!exhausted&&game.result==='win'});
    }
    for (const f of game.effects) {
      const age=game.time-f.start, time=game.result==='win'?age+(clock-game.time):age;
      const colors={arrival:'#fffaaf',swap:'#bcfcff',win:'#ffec87',zap:'#fff6d0',split:'#e9fff1',pop:'#fff5e6',mark:'#fff6af',hit:'#c54b71',infect:'#ae4b8a',clean:'#a8f3cb'};
      if(!colors[f.type]||time>1.12) continue;
      const large=['arrival','swap','win'].includes(f.type);
      c.save();c.globalAlpha=Math.max(0,1-time/(large?1.15:.45));
      if(f.from) {
        path(c,[[f.from.x,f.from.y],[f.x,f.y]]);c.strokeStyle=colors[f.type];c.lineWidth=2;c.stroke();
      }
      const r=(large?12:4)+time*(large?44:30);
      circle(c,f.x,f.y,r,null,colors[f.type],large?2.3:1.4);
      for(let i=0;i<(large?10:5);i++) {
        const a=i*Math.PI*2/(large?10:5);
        circle(c,f.x+Math.cos(a)*r,f.y+Math.sin(a)*r,large?2:1.25,colors[f.type]);
      }
      c.restore();
    }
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
  drawCell(c,'neut',w*.51,h*.53,49*size);
  drawCell(c,'nk',w*.23,h*.66,21*size);
  drawCell(c,'helper',w*.77,h*.75,21*size);
  drawCell(c,'plasma',w*.75,h*.24,21*size);
  drawGerm(c,'virus',w*.24,h*.25,15*size);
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