const common = [
  [15, 'neut', 2], [30, 'neut', 3], [45, 'neut', 3], [60, 'macro', 2],
  [75, 'neut', 4], [90, 'helper', 1], [120, 'plasma', 2], [150, 'macro', 2]
];
export const STAGES = [
  { id: 'skin', name: '皮膚の傷', en: 'SKIN BREACH', hint: '貪食と交代で、傷口から広がる細菌を抑えよう。',
    start: { x: 180, y: 267 }, source: { x: 178, y: 35 }, entry: { x: 180, y: 503 },
    initial: { normal: 9, capsule: 3 }, incursions: [[6,'normal',2],[15,'normal',2],[23,'capsule',1],[37,'normal',4],[58,'capsule',2],[82,'normal',4],[118,'capsule',3]],
    reinforcements: common, splitScale: 1.24, antigen: 'A' },
  { id: 'virus', name: 'ウイルス感染', en: 'VIRAL OUTBREAK', hint: '遊離ウイルスを抑え、NK細胞と感染細胞を排除しよう。',
    start: { x: 180, y: 267 }, source: { x: 182, y: 42 }, entry: { x: 180, y: 503 },
    initial: { virus: 6, infected: 2 }, incursions: [[9,'virus',2],[21,'virus',2],[32,'virus',2],[48,'virus',3],[69,'virus',4],[92,'virus',5],[118,'virus',5]],
    reinforcements: [...common, [30,'nk',2],[60,'nk',2],[120,'killer',3],[150,'killer',2]].sort((a,b) => a[0]-b[0]),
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
