const entries = [{x:180,y:503},{x:112,y:511},{x:265,y:522}];
const common = [
  {type:'neut', start:12, interval:7, count:2, cap:4},
  {type:'macro', start:60, interval:15, count:2, cap:4},
  {type:'helper', start:90, interval:20, count:1, cap:2},
  {type:'plasma', start:120, interval:20, count:2, cap:4}
];
const viral = [
  {type:'nk', start:18, interval:13, count:2, cap:4},
  {type:'killer', start:55, interval:12, count:2, cap:4}
];
const wound={cutCells:[5,6,10],x:180,mouthY:24,width:154,tip:217,deepY:331,deepDamage:2.4, deepCrowdDamage:5.2, advanceShare:.22, advanceAge:5, forwardCount:7,
  plateletStart:18,plateletTravel:9,sealTime:9,sealLimit:8,entryRate:5.5};
const skinSupply=[
  {type:'neut',start:15,interval:7,count:2,cap:5},
  {type:'macro',start:43,interval:15,count:2,cap:3},
  {type:'helper',start:65,interval:20,count:1,cap:2}
];
const tissueRules={infectedFunction:.38, repairTime:9, repairRange:48, lossPerSecond:3,
  recoveryPerSecond:5, criticalHealth:55, criticalTime:12};
const side = [{x:80,y:138},{x:281,y:151},{x:104,y:312},{x:281,y:339}];
export const STAGES = [
  { id: 'skin', name: '皮膚の傷', en: 'SKIN BREACH', hint: '真皮深部を守り、血小板が傷口を塞ぐまで細菌を押し返そう。',
    start: { x: 92, y: 223 }, source: { x: 180, y: 78 }, entry: entries[0], entries, wound,
    initial: { normal: 16, capsule: 4 }, incursions: [],
    reinforcements: skinSupply, splitScale: .78, antigen: 'A' },
  { id: 'virus', name: 'ウイルス感染', en: 'VIRAL OUTBREAK', hint: '遊離ウイルスを拾い、NK細胞と感染巣を排除して組織の再生を助けよう。',
    start: { x: 180, y: 225 }, source: { x: 182, y: 78 }, entry: entries[0], entries, tissueRules,
    initial: { virus: 8, infected: 2 }, incursions: [[10,'virus',4],[22,'virus',5,side[1]],
      [37,'virus',5,side[3]],[52,'virus',5,side[0]],[66,'virus',6,side[1]],[78,'virus',6,side[2]]],
    reinforcements: [...common.map(s=>s.type==='plasma'?{...s,start:47}:s),...viral].sort((a,b)=>a.start-b.start),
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
