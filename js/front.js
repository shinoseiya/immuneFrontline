import { RULES, WORLD } from './config.js';

const size=24, columns=Math.ceil(WORLD.width/size), rows=Math.ceil(WORLD.height/size);
export function makeFront() {
  return {size,columns,rows,tiles:new Uint8Array(columns*rows),area:0,reach:0,next:0};
}
export function updateFront(game) {
  const front=game.front;
  if (game.time+1e-8<front.next&&!game.result) return;
  front.next=game.time+RULES.frontUpdate;
  const {tiles}=front;
  tiles.fill(0);
  function mark(object,radius,level) {
    const row=Math.floor(object.y/size), col=Math.floor(object.x/size);
    const steps=Math.ceil(radius/size);
    for(let y=Math.max(0,row-steps);y<=Math.min(rows-1,row+steps);y++) {
      for(let x=Math.max(0,col-steps);x<=Math.min(columns-1,col+steps);x++) {
        const dx=x*size+size/2-object.x, dy=Math.min(WORLD.height,y*size+size)-Math.min(size,WORLD.height-y*size)/2-object.y;
        if(dx*dx+dy*dy<=radius*radius) {
          const i=y*columns+x;
          tiles[i]=Math.min(5,tiles[i]+level);
        }
      }
    }
  }
  for (const g of game.germs) if (!g.dead&&!g.caught&&!g.neutralUntil) {
    mark(g,g.type==='virus'?RULES.virusFrontRadius:RULES.bacteriaFrontRadius,g.type==='virus'?1:2);
  }
  for (const t of game.tissue) if (t.infected) mark(t,t.r+RULES.infectedFrontPadding,3);
  let area=0,reach=0;
  const source=game.stage.source;
  tiles.forEach((level,i)=>{
    if(!level) return;
    const x=i%columns*size,y=Math.floor(i/columns)*size;
    const height=Math.min(size,WORLD.height-y);
    area+=size*height;
    reach=Math.max(reach,Math.hypot(x+size/2-source.x,y+height/2-source.y));
  });
  front.area=area/(WORLD.width*WORLD.height);
  front.reach=reach;
}