export const TILE=Object.freeze({wall:0,path:1,plaza:2,wound:3,vessel:4,rescue:5,spawn:6,room:7});
const cols=30,rows=225,tileSize=12;

// Three anchor routes are joined by cross-passages, side loops, and dead-end alcoves.
// Coordinates and widths are tile counts.
const passages=[
  [5,[[15,17],[15,56],[17,56],[17,71],[13,71],[13,113],[15,113],[15,153],[18,153],[18,187],[15,187],[15,214]]],
  [3,[[5,17],[5,39],[8,39],[8,64],[4,64],[4,90],[7,90],[7,116],[5,116],[5,140],[9,140],[9,161],[4,161],[4,190],[8,190],[8,214]]],
  [5,[[24,17],[24,28],[21,28],[21,47],[26,47],[26,73],[22,73],[22,103],[25,103],[25,125],[22,125],[22,143],[25,143],[25,170],[22,170],[22,195],[25,195],[25,214]]],
  [5,[[17,77],[17,93],[13,93]]],
  [3,[[5,27],[15,27]]],
  [5,[[8,45],[21,45]]],
  [7,[[4,69],[24,69]]],
  [3,[[7,87],[17,87]]],
  [5,[[13,103],[25,103]]],
  [3,[[5,129],[15,129]]],
  [7,[[9,142],[22,142]]],
  [3,[[15,151],[25,151]]],
  [5,[[4,179],[22,179]]],
  [3,[[8,198],[15,198]]],
  [5,[[15,202],[25,202]]],
  [3,[[9,57],[11,57],[11,60]]],
  [3,[[25,57],[21,57],[21,54]]],
  [3,[[7,98],[10,98],[10,101]]],
  [3,[[22,114],[19,114],[19,121]]],
  [3,[[5,147],[5,154],[8,154]]],
  [3,[[25,158],[19,158],[19,164]]],
  [3,[[4,174],[8,174],[8,172]]],
  [3,[[25,206],[28,206],[28,200]]],
  // Surface side circuits and the stepped passages below the first arena.
  [3,[[3,52],[8,52]]],
  [3,[[3,55],[3,61],[8,61]]],
  [3,[[21,34],[26,34],[26,40],[21,40]]],
  [3,[[4,80],[10,80],[10,87]]],
  [3,[[10,101],[10,110],[7,110]]],
  // Deep loops provide alternate arena entrances and access to side pockets.
  [3,[[4,165],[10,165],[10,174]]],
  [3,[[10,168],[13,168],[13,164]]],
  [3,[[22,176],[27,176],[27,186],[22,186]]],
  [3,[[4,196],[4,202],[8,202]]]
];
const areas=[
  [2,2,26,19,TILE.plaza],
  [6,62,17,17,TILE.plaza],
  [11,95,17,15,TILE.plaza],
  [5,135,20,15,TILE.plaza],
  [5,172,18,15,TILE.plaza],
  [3,208,24,12,TILE.rescue],
  [3,220,24,3,TILE.vessel],
  [17,79,11,12,TILE.room],
  [4,118,11,11,TILE.room],
  [3,188,11,10,TILE.room],
  [1,49,5,8,TILE.room],
  [25,33,4,7,TILE.room],
  [26,178,3,7,TILE.room],
  [11,2,8,5,TILE.wound]
];
// Solid islands divide each arena between two approaches while leaving the open perimeter.
const dividers=[[8,66,4,7],[15,73,4,3],[18,99,3,7],[10,177,4,4]];
const spawnTiles=[[8,8],[11,13],[14,8],[24,9],[21,8],[22,15],[13,17],[18,17]];
export const center=([x,y])=>({x:(x+.5)*tileSize,y:(y+.5)*tileSize});

function build() {
  const tiles=new Uint8Array(cols*rows);
  const fill=(x,y,w,h,code)=>{
    for(let row=Math.max(1,y);row<Math.min(rows-1,y+h);row++) {
      for(let col=Math.max(1,x);col<Math.min(cols-1,x+w);col++) tiles[row*cols+col]=code;
    }
  };
  for(const [width,points] of passages) {
    const pad=(width-1)/2;
    for(let i=1;i<points.length;i++) {
      const [a,b]=points[i-1],[c,d]=points[i];
      if(a!==c&&b!==d) throw Error('Diagonal maze passage');
      fill(Math.min(a,c)-pad,Math.min(b,d)-pad,Math.abs(c-a)+width,Math.abs(d-b)+width,TILE.path);
    }
  }
  for(const area of areas) fill(...area);
  for(const divider of dividers) fill(...divider,TILE.wall);
  for(const [x,y] of spawnTiles) tiles[y*cols+x]=TILE.spawn;
  return tiles;
}
export const MAZE={
  id:'wound-maze-branches',cols,rows,tileSize,tiles:build(),
  spawn:spawnTiles.map(center),
  sections:[
    {tile:2,name:'傷口の広場'},{tile:35,name:'表皮の分岐'},{tile:65,name:'表皮の戦闘広場'},
    {tile:98,name:'真皮上層の広場'},{tile:141,name:'真皮の分岐'},
    {tile:177,name:'真皮深部の広場'},{tile:213,name:'救援地点・血管'}
  ],
  refuges:[[5,27],[8,45],[24,47],[5,129],[25,158],[8,190]].map(center),
  routes:[
    {name:'中央の近道',tiles:passages[0][1]},
    {name:'左の迂回路',tiles:passages[1][1]},
    {name:'右の分岐路',tiles:passages[2][1]}
  ]
};