export const WORLD = {width:360,height:2700,view:540,grid:12,clearance:10};
export const RULES = {
  seed:12237, initial:8, entryUntil:13, entryInterval:4, bacteriaLimit:120,
  division:10, divisionJitter:2.5, localCap:5, densityRadius:61, localCompetition:.24,
  bacteriaSpeed:22, chaseSpeed:113, trackerSpeed:110, trackerCount:3, runnerSpeed:56, colonyDivision:5.5, redCompanions:3, redCompanionSpeedFactor:.9, spreadSpeed:29, pursueShare:.16, spreadShare:.20, colonyShare:.09,
  chaseRange:170, chaseTurn:1, chaseMemory:2.4, chaseSearchSpeed:84, slowGermSpeed:.48, chaseDamage:11, contactInterval:.78,
  bossPower:100,bossDelay:12,bossCluster:6,bossGatherRadius:126,bossSpawnInterval:4.5,bossPulse:1,bossReach:44,
  contact:6, swapRadius:36, swapCooldown:.24, capsuleCost:2, capsuleMultiplier:1.7,
  guideIn:80, guideOut:140, encounter:52, regroup:32, allySpacing:19,
  aiInterval:.66, signalInterval:.7, profileInterval:.25, signalSpread:.67, signalDecay:.88,
  neutExhaustionTime:15, neutExhaustedSpeed:.5, neutLowCapacity:2,
  corpseGrace:22, cleanupTime:.8, cleanupInterval:.75, cleanupInflammation:.28,
  antibodySpeed:82, antibodyLife:2.7, antibodyRange:100,
  crowdRadius:30,crowdCount:4,crowdDamage:3,toxinRange:32,toxinHit:3,
  tissueDamage:.006, metricsInterval:10
};
export const CELLS = {
  red:{name:'赤血球',speed:110,hp:100,r:9,color:'#ffc3b4',shade:'#ee757e',accent:'#a84a68',
    role:'救援地点まで逃げる',bio:'体内で酸素を運ぶ。ゲームでは傷口近くに取り残された赤血球を操作する。'},
  neut:{name:'好中球',speed:90,hp:100,r:9,capacity:8,mealTime:.8,color:'#fff4eb',shade:'#ebc6db',accent:'#a4719e',
    role:'接触した細菌を貪食する',bio:'感染部位に集まり、細菌などを取り込む。'},
  macro:{name:'マクロファージ',speed:60,hp:150,r:10,capacity:20,mealTime:1,color:'#e5caff',shade:'#b795e8',accent:'#815db6',
    role:'細菌を貪食し、死細胞を処理する',bio:'微生物や死細胞を取り込み、炎症の収束にも関わる。'},
  helper:{name:'ヘルパーT細胞',speed:75,hp:100,r:9,range:61,boost:.25,color:'#bbf4a5',shade:'#76c58e',accent:'#3d8d70',
    role:'範囲内の味方の貪食時間を25%短縮する',bio:'ほかの免疫細胞の働きを調節する。'},
  plasma:{name:'形質細胞',speed:55,hp:80,r:9,interval:1,color:'#ffe58d',shade:'#edb75b',accent:'#a26c38',
    role:'抗体で細菌を貪食しやすくする',bio:'B細胞から分化して抗体を産生する。'}
};
export const GERMS = {
  normal:{name:'通常細菌',color:'#91e3aa',ink:'#246858',r:7,role:'増殖・拡散・追跡する',bio:'細菌の多くは分裂して増える。'},
  runner:{name:'浸食細菌',color:'#d0b5ff',ink:'#65438b',r:7,role:'深部へ進み、横道で集団をつくる',bio:'浸食はゲーム用のタイプ。'},
  boss:{name:'傷口の細菌ボス',color:'#b784c8',ink:'#683757',r:25,role:'複数の味方の貪食力を集めて倒す',bio:'細菌が合体するボスはゲーム上の演出。'},
  tracker:{name:'道追い細菌',color:'#ffc77d',ink:'#854425',r:7,role:'壁で見失わず、通路を回って赤血球を追う',bio:'道追いはゲーム用の追跡タイプ。'},
  capsule:{name:'莢膜細菌',color:'#8be1e7',ink:'#236a79',r:8,role:'抗体がない間は2回分の貪食能力を消費',bio:'一部の細菌の莢膜は貪食から身を守る働きを持つ。'},
  toxin:{name:'毒素産生細菌',color:'#d5a7ff',ink:'#673f94',r:8,role:'周囲の免疫細胞に追加ダメージ',bio:'一部の細菌は組織に害を与える毒素を作る。'}
};
export const SENSITIVITY={high:[3,2],normal:[5,3],low:[8,5]};