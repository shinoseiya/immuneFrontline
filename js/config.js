export const WORLD = { width: 360, height: 540, grid: 6, clearance: 10 };
export const RULES = {
  metricsInterval: 10, frontUpdate: .25, bacteriaFrontRadius: 24, virusFrontRadius: 16, infectedFrontPadding: 12,
  bacteriaSpeed: 10, capsuleSpeed: 7, aiLocalSignalRange: 72, sideSignalDelay: 7, virusSideSignalDelay: 2.5,
  swapRadius: 33, swapCooldown: .8, contact: 4,
  phagoTime: .42, capsuleTime: .92, capsuleCost: 2,
  crowdRadius: 36, crowdCount: 4, crowdDamage: 4, harmInterval: .8,
  bacteriaLimit: 100, virusLimit: 42, splitMin: 8, splitMax: 12, competitionStart: 34, competitionScale: 77,
  toxinRange: 34, toxinHit: 3, tissueBacteria: .044, tissueInfected: .23,
  bacterialOverloadAt: 32, tissueBacterialOverload: .12,
  infectedOverloadAt: 5, tissueInfectedOverload: .48,
  tissueToxin: .16, tissueOverflow: .008, tissueInflammation: .008,
  neutExhaustionTime: 15, neutExhaustedSpeed: .50, neutLowCapacity: 2,
  corpseGrace: 22, corpseInflammation: .19, corpsePileThreshold: 5, corpseTissueDamage: .06,
  cleanupTime: .56, cleanupInterval: .8, cleanupInflammation: 7, macroDangerRange: 64,
  resultInflammationPenalty: .25, resultCorpsePenalty: 1.25, infectionHit: 6,
  virusProduction: 16, virusSpeed: 22, virusIncubation: 4.5, neutralizedTime: .8,
  antibodyLife: 2.5, antibodySpeed: 86, antibodyRange: 105,
  aiInterval: .48, aiRetreatHP: .22, aiSpawnHold: 2.6, neutSpawnHold: .65, vesselMargin: 24,
  switchingFX: .75
};
export const CELLS = {
  neut: { name: '好中球', en: 'NEUTROPHIL', speed: 90, hp: 100, capacity: 8, r: 9, color: '#fff4eb', shade: '#ebc6db', accent: '#a4719e', role: '接触すると貪食。能力を使い切ると消耗し、一定時間後に死滅する。', bio: '感染や損傷の部位に集まり、細菌などを取り込む白血球。炎症部位でアポトーシスを起こした好中球は、マクロファージに取り込まれることがある。', strong: '通常細菌', weak: '細菌の密集・感染細胞' },
  macro: { name: 'マクロファージ', en: 'MACROPHAGE', speed: 60, hp: 150, capacity: 20, r: 10, color: '#e5caff', shade: '#b795e8', accent: '#815db6', role: '細菌を貪食。死細胞は別の能力で取り込み、炎症を軽減する。', bio: '微生物や死細胞を取り込む。アポトーシスを起こした好中球の処理は、炎症の収束に関わる。', strong: '細菌・死細胞', weak: '感染細胞' },
  nk: { name: 'NK細胞', en: 'NATURAL KILLER', speed: 85, hp: 100, damage: 20, interval: 1.15, range: 40, r: 9, color: '#a9f4ff', shade: '#69b8e5', accent: '#2b789b', role: '感染細胞を攻撃', bio: '自然免疫の一員で、ウイルス感染細胞などを傷害する。', strong: 'ウイルス感染細胞', weak: '細菌・遊離ウイルス' },
  killer: { name: 'キラーT細胞', en: 'KILLER T CELL', speed: 85, hp: 100, damage: 35, interval: .98, range: 40, r: 9, color: '#ffaaa3', shade: '#ef766f', accent: '#a74259', role: '対応する感染細胞を強攻撃', bio: '抗原を提示する標的細胞を特異的に認識して傷害する。', strong: '対応抗原の感染細胞', weak: '遊離ウイルス・非対応抗原' },
  helper: { name: 'ヘルパーT細胞', en: 'HELPER T CELL', speed: 75, hp: 100, range: 61, boost: .25, r: 9, color: '#bbf4a5', shade: '#76c58e', accent: '#3d8d70', role: '範囲内の味方の攻撃間隔 −25%', bio: 'サイトカインなどを通じて、ほかの免疫細胞の応答を調節する。', strong: '味方の集団を支援', weak: '単独での戦闘' },
  plasma: { name: '形質細胞', en: 'PLASMA CELL', speed: 55, hp: 80, interval: 1, r: 9, color: '#ffe58d', shade: '#edb75b', accent: '#a26c38', role: '1秒ごとに抗体を放出', bio: 'B細胞から分化し、抗体を分泌する。', strong: '遊離ウイルス・細菌の貪食支援', weak: '感染細胞への直接攻撃' }
};
export const GERMS = {
  normal: { name: '通常細菌', color: '#91e3aa', ink: '#246858', r: 7, bio: '細菌の多くは細胞分裂で増える。', role: '時間とともに分裂する。', strong: '密集時の負荷', weak: '貪食' },
  capsule: { name: '莢膜細菌', color: '#8be1e7', ink: '#236a79', r: 8, bio: '一部の細菌の莢膜は貪食から身を守る働きを持つ。', role: '貪食能力を2消費する。抗体が結合すると1消費に変わる。', strong: '抗体がない場での持久戦', weak: '抗体と貪食の連携' },
  toxin: { name: '毒素産生細菌', color: '#d5a7ff', ink: '#673f94', r: 8, bio: '一部の細菌は組織に害を与える毒素を作る。', role: '周囲に危険範囲を発生させる。デバッグで出現する。', strong: '範囲内の組織・免疫細胞', weak: '素早い貪食' },
  virus: { name: '遊離ウイルス', color: '#ffb66d', ink: '#8c4958', r: 6, bio: 'ウイルスは宿主細胞のしくみを利用して増える。', role: '組織細胞を感染させる。抗体で中和できる。', strong: '正常細胞', weak: '対応する抗体' },
  infected: { name: '感染細胞', color: '#eb93bd', ink: '#9e446f', r: 17, bio: 'ウイルスに感染した細胞は新しいウイルス粒子を産生することがある。', role: '一定間隔で遊離ウイルスを産生する。', strong: '遊離ウイルスの補充', weak: 'NK細胞・対応するキラーT細胞' }
};
export const SENSITIVITY = { high: [3, 2], normal: [5, 3], low: [8, 5] };