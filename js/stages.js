const entries = [{x:180,y:503},{x:112,y:511},{x:265,y:522}];
const common = [
  {type:'neut', start:10, interval:5, count:3, cap:7},
  {type:'macro', start:60, interval:15, count:2, cap:4},
  {type:'helper', start:90, interval:20, count:1, cap:2},
  {type:'plasma', start:120, interval:20, count:2, cap:4}
];
const viral = [
  {type:'nk', start:30, interval:15, count:2, cap:4},
  {type:'killer', start:120, interval:10, count:2, cap:4}
];
const side = [{x:80,y:138},{x:281,y:151},{x:104,y:312},{x:281,y:339}];
export const STAGES = [
  { id: 'skin', name: '皮膚の傷', en: 'SKIN BREACH', hint: '貪食と交代で、傷口から広がる細菌を抑えよう。',
    start: { x: 180, y: 267 }, source: { x: 178, y: 35 }, entry: entries[0], entries,
    initial: { normal: 9, capsule: 3 }, incursions: [[6,'normal',2],[15,'normal',2],[23,'capsule',2],
      [33,'normal',4,side[0]],[50,'capsule',3,side[1]],[72,'normal',5,side[0]],
      [72,'normal',4,side[3]],[95,'capsule',4,side[1]],[95,'normal',4,side[2]],
      [118,'normal',5,side[0]],[132,'capsule',4,side[1]],[132,'normal',4,side[3]]],
    reinforcements: common, splitScale: .70, antigen: 'A' },
  { id: 'virus', name: 'ウイルス感染', en: 'VIRAL OUTBREAK', hint: '遊離ウイルスを抑え、NK細胞と感染細胞を排除しよう。',
    start: { x: 180, y: 267 }, source: { x: 182, y: 42 }, entry: entries[0], entries,
    initial: { virus: 6, infected: 2 }, incursions: [[9,'virus',2],[21,'virus',2],[32,'virus',2],
      [48,'virus',3,side[0]],[69,'virus',4,side[1]],[92,'virus',5,side[0]],
      [118,'virus',5,side[1]],[128,'virus',3,side[3]],[132,'virus',5,side[0]]],
    reinforcements: [...common,...viral].sort((a,b)=>a.start-b.start),
    virusCleanup: true, antigen: 'A' }
];
const layout = [
  [38,36,20],[100,40,25],[252,43,28],[322,37,18],
  [52,108,28],[137,100,24],[219,110,24],[303,111,31],
  [34,184,22],[108,176,26],[180,183,24],[256,184,26],[329,179,22],
  [55,253,29],[132,242,23],[228,248,24],[311,249,28],
  [38,325,24],[108,320,25],[184,329,28],[258,320,26],[328,331,24],
  [58,401,29],[140,401,26],[220,401,25],[304,409,30],
  [32,472,21],[107,461,22],[250,472,25],[330,478,22]
];
export const VESSEL = [[-15,517],[70,516],[120,512],[180,503],[232,521],[290,526],[375,504]];
export const TISSUE = layout.map(([x,y,r])=>[x,y,Math.round(r*.84)]);
