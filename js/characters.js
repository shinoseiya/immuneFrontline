import { CELLS, GERMS } from './config.js';
const TAU=Math.PI*2;
const exhaustedColors={color:'#e9dce6',shade:'#c9b1c6',accent:'#805d7b'};
const restingColors={color:'#e8e4e7',shade:'#d1cbd0',accent:'#8f8390'};
export function circle(ctx,x,y,r,color,stroke,width=1) {
  ctx.beginPath(); ctx.arc(x,y,r,0,TAU);
  if (color) { ctx.fillStyle=color; ctx.fill(); }
  if (stroke) { ctx.lineWidth=width; ctx.strokeStyle=stroke; ctx.stroke(); }
}
function ellipse(ctx,x,y,rx,ry,color,stroke) {
  ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,TAU);
  ctx.fillStyle=color; ctx.fill();
  if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=.85;ctx.stroke();}
}
function line(ctx,points,color,width) {
  ctx.beginPath(); ctx.moveTo(...points[0]);
  points.slice(1).forEach(p=>ctx.lineTo(...p));
  ctx.lineCap='round'; ctx.lineJoin='round'; ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
}
export function antibody(ctx,x,y,size=1,color='#a86837') {
  ctx.save(); ctx.translate(x,y); ctx.scale(size,size);
  line(ctx,[[-3,-4],[0,-.6],[3,-4]],color,1.55);
  line(ctx,[[0,-.5],[0,3]],color,1.55);
  ctx.restore();
}
function face(ctx,r,ink,mood) {
  for (const sign of [-1,1]) {
    const x=sign*r*.30;
    if (mood==='resting') {
      line(ctx,[[x-r*.13,r*.12],[x,r*.16],[x+r*.13,r*.12]],ink,r*.07);
    } else if (mood==='win') {
      ctx.beginPath(); ctx.arc(x,r*.11,r*.15,Math.PI,TAU);ctx.strokeStyle=ink;ctx.lineWidth=r*.1;ctx.stroke();
    } else {
      ellipse(ctx,x,r*.11,r*.13,r*(mood==='tired'?.13:.19),ink);
      circle(ctx,x-r*.027,r*.045,r*.044,'#fff9f7');
    }
    if (mood!=='resting') ellipse(ctx,sign*r*.56,r*.29,r*.14,r*.071,'#ef88a2');
    if (mood==='bold') line(ctx,[[x-sign*r*.13,-r*.12],[x+sign*r*.11,-r*.24]],ink,r*.07);
  }
  if (mood==='resting') {line(ctx,[[-r*.09,r*.33],[r*.09,r*.33]],ink,r*.06);return;}
  ctx.beginPath(); ctx.arc(0,r*.29,r*.135,0,Math.PI);
  ctx.strokeStyle=ink;ctx.lineWidth=r*.073;ctx.stroke();
}
export function drawCell(ctx,type,x,y,r,options={}) {
  const d=options.resting?restingColors:options.exhausted?exhaustedColors:CELLS[type];
  const t=options.time??0, sway=options.moving?Math.sin(t*23)*r*.11:0;
  const stretch=options.effect?1+Math.sin(t*24)*.13:1;
  ctx.save(); ctx.translate(x,y+sway); ctx.scale(stretch,1/stretch);
  if (options.resting) {ctx.rotate(-.32);ctx.scale(1,.64);}
  ctx.lineJoin='round';
  ellipse(ctx,0,r*.94,r*.86,r*.20,'#53224330');
  for (const s of [-1,1]) {
    ellipse(ctx,s*r*.51,r*.83,r*.29,r*.25,d.shade,d.accent);
    ellipse(ctx,s*r*.91,r*.20,r*.26,r*.23,d.color,d.accent);
  }
  const texture=ctx.createLinearGradient(0,-r,0,r);
  texture.addColorStop(0,d.color);texture.addColorStop(.52,d.color);texture.addColorStop(1,d.shade);
  ctx.beginPath();
  if (type==='nk'||type==='killer') {
    ctx.moveTo(0,-r*1.14);
    ctx.bezierCurveTo(r*.75,-r*1.03,r*1.12,-r*.47,r*.9,r*.21);
    ctx.quadraticCurveTo(r*.74,r*.80,0,r*1.02);
    ctx.quadraticCurveTo(-r*.74,r*.80,-r*.9,r*.21);
    ctx.bezierCurveTo(-r*1.12,-r*.47,-r*.75,-r*1.03,0,-r*1.14);
  } else {
    ctx.ellipse(0,0,r*(type==='macro'?1.04:type==='red'?1.07:1),r*(type==='red'?.87:.94),0,0,TAU);
  }
  ctx.closePath();ctx.fillStyle=texture;ctx.fill();ctx.strokeStyle=d.accent;ctx.lineWidth=r*.09;ctx.stroke();
  ellipse(ctx,-r*.37,-r*.55,r*.23,r*.10,'#ffffffa9');
  if (type==='red') {
    ellipse(ctx,0,-r*.38,r*.43,r*.22,'#e3677a','#bb516d');
    ellipse(ctx,0,-r*.46,r*.25,r*.07,'#feb2a8');
  } else if (type==='neut') {
    [-1,0,1].forEach(i=>circle(ctx,i*r*.23,-r*(i===0?.48:.39),r*.17,d.accent));
  } else if (type==='helper') {
    line(ctx,[[0,-r*.68],[0,-r*.29]],d.accent,r*.13);
    line(ctx,[[-r*.20,-r*.49],[r*.20,-r*.49]],d.accent,r*.13);
  } else if (type==='plasma') {
    antibody(ctx,0,-r*.44,r*.063*1.38,d.accent);
  } else if (type==='macro') {
    ellipse(ctx,0,-r*.39,r*.31,r*.18,d.accent);
    ellipse(ctx,r*.10,-r*.47,r*.13,r*.08,d.shade);
  } else {
    line(ctx,[[r*.04,-r*.77],[-r*.16,-r*.47],[r*.12,-r*.47],[-r*.02,-r*.25]],d.accent,r*.115);
  }
  face(ctx,r,options.resting?'#6e6472':'#3e294b',options.resting?'resting':options.win?'win':
    options.exhausted||options.tired?'tired':type==='killer'?'bold':'');
  if (options.tired) ellipse(ctx,r*.83,-r*.70,r*.12,r*.23,'#88dcff','#559bbb');
  ctx.restore();
}
export function drawGerm(ctx,type,x,y,r,options={}) {
  const g=GERMS[type], t=options.time??0;
  ctx.save();ctx.translate(x,y);ctx.rotate(options.angle??0);
  ctx.globalAlpha=options.neutral?.52:1;
  if (type==='boss') {
    for(let i=0;i<7;i++) {
      const a=i*TAU/7;
      circle(ctx,Math.cos(a)*r*.62,Math.sin(a)*r*.62,r*.43,g.color,g.ink,r*.065);
    }
    circle(ctx,0,0,r*.75,'#d1a1db',g.ink,r*.07);
  } else if (type==='virus') {
    for (let i=0;i<8;i++) {
      const a=i*TAU/8+t*.6;
      line(ctx,[[Math.cos(a)*r*.65,Math.sin(a)*r*.65],[Math.cos(a)*r*1.18,Math.sin(a)*r*1.18]],g.ink,r*.19);
      circle(ctx,Math.cos(a)*r*1.13,Math.sin(a)*r*1.13,r*.17,g.color,g.ink,r*.06);
    }
    circle(ctx,0,0,r*.78,g.color,g.ink,r*.11);
  } else if (type==='infected') {
    circle(ctx,0,0,r,g.color,g.ink,r*.09);
    circle(ctx,0,0,r*.72,null,'#ffc0d7',r*.095);
    circle(ctx,0,-r*.41,r*.20,'#bf5f98');
  } else {
    if (type==='capsule') ellipse(ctx,0,0,r*1.15,r*.90,'#d8fcff95','#3e9baf');
    ellipse(ctx,0,0,r*(type==='capsule'?.83:1.02),r*.64,g.color,g.ink);
    ellipse(ctx,-r*.29,-r*.33,r*.20,r*.085,'#ffffffb0');
    circle(ctx,r*.51,-r*.22,r*.11,'#ffffff86');
  }
  if(type==='tracker') line(ctx,[[-r*.74,-r*.45],[-r*.46,-r*.76],[-r*.18,-r*.49]],g.ink,r*.15);
  face(ctx,r*.77,g.ink,type==='infected'?'tired':'');
  if (options.shield||options.neutral) antibody(ctx,r*.87,-r*.70,r*.14,'#9f632c');
  ctx.restore();
}