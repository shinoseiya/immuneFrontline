export const TILE=Object.freeze({wall:0,path:1,plaza:2,wound:3,vessel:4,rescue:5,spawn:6,room:7,slow:8});
const cols=30,rows=225,tileSize=12;
const width=3;
const junction=(lane,row)=>[2+lane*5,22+row*5];

// Each row describes east links, then south links, between six junction columns.
const links=[
  ['11011','101101'],['10110','110111'],['01101','111010'],['11010','011111'],
  ['10101','101101'],['01111','110011'],['10110','011110'],['11011','110101'],
  ['01101','111010'],['10111','101101'],['11001','011111'],['01110','110011'],
  ['10111','101110'],['11010','110101'],['01101','111011'],['11011','011110'],
  ['10101','110101'],['01111','101011'],['11010','111110'],['10111','010111'],
  ['01101','111010'],['11011','101101'],['10110','011111'],['01101','110011'],
  ['10111','111010'],['11010','101101'],['01101','111011'],['11011','011110'],
  ['10110','110101'],['01101','101111'],['10111','111010'],['11010','011111'],
  ['01101','110101'],['11011','101011'],['10101','111110'],['01111','010111'],
  ['11010','110111'],['10111','000000']
];

// Blue sections occupy the full width of their link.
const slowLinks=[
  [1,0,'E'],[2,0,'S'],[0,1,'S'],[1,2,'S'],[4,2,'E'],[0,3,'E'],[3,4,'S'],
  [1,6,'S'],[4,8,'S'],[0,9,'E'],[3,10,'S'],[5,11,'S'],
  [2,12,'S'],[0,13,'S'],[4,14,'S'],[1,15,'S'],[3,16,'S'],[5,17,'S'],
  [2,18,'S'],[4,19,'S'],[0,20,'S'],[3,21,'S'],[1,22,'S'],[5,23,'S'],
  [2,24,'S'],[0,25,'S'],[4,26,'S'],[3,27,'S'],[1,28,'S'],[5,29,'S'],
  [2,30,'S'],[0,32,'S'],[4,33,'S'],[3,34,'S'],[1,36,'S']
];

const spawnTiles=[[6,7],[9,10],[13,5],[12,14],[18,7],[23,9],[21,11],[16,10]];
export const center=([x,y])=>({x:(x+.5)*tileSize,y:(y+.5)*tileSize});

function build() {
  const tiles=new Uint8Array(cols*rows);
  const fill=(x,y,w,h,code)=>{
    for(let row=Math.max(1,y);row<Math.min(rows-1,y+h);row++) {
      for(let col=Math.max(1,x);col<Math.min(cols-1,x+w);col++) tiles[row*cols+col]=code;
    }
  };
  const corridor=([x,y],[u,v],code=TILE.path)=>fill(
    Math.min(x,u)-1,Math.min(y,v)-1,Math.abs(u-x)+width,Math.abs(v-y)+width,code);
  for(const [i,[east,south]] of links.entries()) {
    for(let lane=0;lane<6;lane++) {
      if(east[lane]==='1') corridor(junction(lane,i),junction(lane+1,i));
      if(south[lane]==='1') corridor(junction(lane,i),junction(lane,i+1));
    }
  }
  for(const lane of [1,2,4]) {
    const [x,y]=junction(lane,0);
    corridor([x,17],[x,y]);
  }
  for(const lane of [1,3,4]) {
    const [x,y]=junction(lane,links.length-1);
    corridor([x,y],[x,213]);
  }
  fill(2,2,26,17,TILE.plaza);
  fill(3,210,24,10,TILE.rescue);
  fill(3,220,24,3,TILE.vessel);
  fill(10,2,7,5,TILE.wound);
  // A short side pocket branches away from the regular lattice.
  fill(24,208,3,2,TILE.room);
  for(const [lane,row,direction] of slowLinks) {
    const [x,y]=junction(lane,row);
    const east=direction==='E';
    if(links[row][east?0:1][lane]!=='1') throw Error('Slow section needs a passage');
    if(east) fill(x+1,y-1,4,width,TILE.slow);
    else fill(x-1,y+1,width,4,TILE.slow);
  }
  for(const [x,y] of spawnTiles) tiles[y*cols+x]=TILE.spawn;
  return tiles;
}

export const MAZE={
  id:'wound-squad-boss',cols,rows,tileSize,tiles:build(),
  start:center([12,18]),source:center([13,4]),rescue:center([17,215]),
  spawn:spawnTiles.map(center),
  cut:[[119,28],[186,28],[173,46],[181,59],[159,57],[151,89],[143,60],[132,62],[135,48],[108,43]],
  sections:[
    {tile:2,name:'傷口の広場'},{tile:30,name:'表皮の分岐'},{tile:62,name:'表皮の環状路'},
    {tile:95,name:'真皮上層'},{tile:132,name:'真皮の分岐'},
    {tile:174,name:'真皮深部'},{tile:213,name:'救援地点・血管'}
  ],
  redStarts:[[6,14],[17,15],[24,14]].map(center),
  redGates:[[7,27],[12,27],[22,27]].map(center),
  colonies:[[5,5],[0,8],[4,14],[1,21],[5,26],[2,31],[0,34]].map(([x,y])=>center(junction(x,y)))
};
