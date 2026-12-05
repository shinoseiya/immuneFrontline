import { CELLS, GERMS, RULES } from './config.js';
import { STAGES } from './stages.js';
import { Game } from './game.js';
import { Renderer, paintTitle } from './renderer.js';
import { drawCell, drawGerm } from './characters.js';
import { Input } from './input.js';
import { TiltSensor } from './sensor.js';
import { Sound } from './audio.js';
import { loadSettings, records, saveRecord, saveSettings } from './storage.js';
import { ability, lowCapacity, makeCell, startExhaustion } from './cells.js';
import { spawnGerm } from './pathogens.js';
import { editSupply, supplyRate, supplyState, tickSupply } from './supply.js';
import { battleLog } from './metrics.js';

const $=id=>document.getElementById(id);
const settings=loadSettings(), tilt=new TiltSensor(), sound=new Sound();
const canvas=$('world'), renderer=new Renderer(canvas,$('minimap'));
const title=$('title'), play=$('play'), pauseDialog=$('pause-dialog'), resultDialog=$('result-dialog');
const gameField=$('world');
gameField.tabIndex=-1;
let game=null, state='title', loading=false, speed=1, last=0, accumulator=0, winSince=0;
let processing=0,fps=0,paintedMode='',portraitKey='',hudAt=0;
sound.enabled=settings.sound;
sound.musicEnabled=settings.music;
const debugEnabled=new URLSearchParams(location.search).get('debug')==='1';
const input=new Input({
  buttons:[...document.querySelectorAll('[data-dir]')],
  active:()=>state==='play', mode:()=>settings.mode, swap,
  pause:()=>{
    if (state==='play') {pause();return true;}
    if (state==='pause'&&!loading) {resume();return true;}
    return false;
  }
});
function str(id,text) {const el=$(id);if(el.textContent!==text) el.textContent=text;}
function formatTime(t) {
  if(t===null||t===undefined) return '—';
  const hundredths=Math.round(t*100);
  return Math.floor(hundredths/6000)+':'+String(Math.floor(hundredths/100)%60).padStart(2,'0')+'.'+String(hundredths%100).padStart(2,'0');
}
function notice(id,message) {str(id,message);$(id).hidden=!message;}
function resetInput() {input.reset();tilt.reset();}
window.addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{
  resetInput();
  if(document.hidden) {
    sound.stopMusic();
    if(state==='play') pause();
  }
});
function drawPortrait(target,type,enemy=false,options={}) {
  const ctx=target.getContext('2d'), center=target.width/2;
  ctx.clearRect(0,0,target.width,target.height);
  if(enemy) drawGerm(ctx,type,center,center,center*.57);
  else drawCell(ctx,type,center,center,center*.62,options);
}
const stageButtons=STAGES.map((stage,i)=>{
  const b=document.createElement('button');
  b.type='button';b.className='stage-option';
  b.innerHTML='<canvas width="66" height="66" aria-hidden="true"></canvas><span><small>STAGE 0'+(i+1)+'</small><strong>'+stage.name+'</strong></span>';
  drawPortrait(b.querySelector('canvas'),'normal',true);
  b.onclick=()=>{settings.stage=i;saveSettings(settings);refreshTitle();};
  $('stage-options').append(b);
  return b;
});
function settingPanel(container,paused) {
  container.innerHTML='<div class="modes" role="group" aria-label="操作方式">'+
    '<button class="mode" type="button" data-mode="buttons">ボタン操作</button>'+
    '<button class="mode" type="button" data-mode="tilt">傾斜センサー</button></div>'+
    '<div class="options"><label>傾斜感度 <select aria-label="傾斜感度"><option value="high">高感度</option>'+
    '<option value="normal">標準</option><option value="low">低感度</option></select></label>'+
    '<label><input type="checkbox" data-audio="sound"> 効果音</label>'+
    '<label><input type="checkbox" data-audio="music"> BGM</label></div>';
  container.querySelectorAll('button').forEach(b=>b.onclick=()=>chooseMode(b.dataset.mode,paused));
  container.querySelector('select').onchange=e=>{
    settings.sensitivity=e.target.value;tilt.reset();saveSettings(settings);refreshSettings();
  };
  container.querySelectorAll('[data-audio]').forEach(box=>box.onchange=()=>{
    settings[box.dataset.audio]=box.checked;
    sound.enabled=settings.sound;sound.musicEnabled=settings.music;
    if(!settings.music) sound.stopMusic();
    sound.unlock();saveSettings(settings);refreshSettings();
  });
}
settingPanel($('title-settings'),false);
settingPanel($('pause-settings'),true);
function refreshSettings() {
  for(const panel of [$('title-settings'),$('pause-settings')]) {
    panel.querySelectorAll('button').forEach(b=>{
      b.setAttribute('aria-pressed',String(b.dataset.mode===settings.mode));b.disabled=loading;
    });
    panel.querySelectorAll('[data-audio]').forEach(box=>box.checked=settings[box.dataset.audio]);
    panel.querySelector('select').value=settings.sensitivity;
  }
  $('start').disabled=loading;$('recenter').disabled=settings.mode!=='tilt'||loading;
  $('resume').disabled=loading;
  document.querySelectorAll('[data-home],#retry').forEach(b=>b.disabled=loading);
  str('title-controls-hint',settings.mode==='buttons'
    ?'方向ボタン / 矢印キー・WASD　｜　交代 / Space'
    :'自然に持った姿勢で開始してください。');
  if(paintedMode!==settings.mode) {
    paintedMode=settings.mode;
    $('dpad').hidden=settings.mode==='tilt';
    $('controls').classList.toggle('tilt',settings.mode==='tilt');
  }
}
function refreshTitle() {
  stageButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===settings.stage)));
  const stage=STAGES[settings.stage], best=records()[stage.id];
  str('stage-hint',stage.hint);
  str('best',best?'ベスト '+formatTime(best.time):'');
  refreshSettings();
}
async function enableTilt(status) {
  loading=true;refreshSettings();notice(status,'端末を自然に持ってお待ちください…');
  const error=await tilt.start();
  loading=false;
  if(error) {
    settings.mode='buttons';saveSettings(settings);
    notice(status,error+' ボタン操作に切り替えました。');
  } else {
    settings.mode='tilt';saveSettings(settings);
    notice(status,'傾斜の基準姿勢を設定しました。');
  }
  resetInput();refreshSettings();
  return !error;
}
async function chooseMode(mode,paused) {
  const status=paused?'pause-status':'title-status';
  if(loading) return;
  if(mode==='tilt'&&paused) {await enableTilt(status);return;}
  settings.mode=mode;
  if(mode==='buttons') tilt.stop();
  notice(status,'');resetInput();saveSettings(settings);refreshSettings();
}
function showPlay() {
  title.hidden=true;play.hidden=false;document.body.classList.add('in-battle');
  if(debugEnabled) $('debug').hidden=false;
  gameField.focus({preventScroll:true});
}
function begin(index) {
  if(loading) return;
  for(const dialog of [pauseDialog,resultDialog]) if(dialog.open) dialog.close();
  settings.stage=index;saveSettings(settings);
  speed=1;
  if(debugEnabled) $('debug-speed').value='1';
  game=new Game(0,{sound:type=>sound.play(type),...(debugEnabled?debugValues:{})});
  if(debugEnabled) game.debugLayers={...debugLayers};
  drawSupplyItems();
  $('supply-details').open=false;
  if(debugEnabled) refreshDebugSupply();
  state='play';accumulator=0;hudAt=0;portraitKey='';resetInput();
  str('game-stage',game.stage.name);
  showPlay();refreshSettings();updateHUD();renderer.paint(game);
}
async function launch(index,status) {
  if(loading) return;
  sound.unlock();
  if(settings.mode==='tilt') {
    if(tilt.listening&&tilt.recenter()) notice(status,'');
    else if(!await enableTilt(status)) return;
  }
  begin(index);
}
function home() {
  sound.stopMusic();state='title';resetInput();tilt.stop();game=null;
  for(const dialog of [pauseDialog,resultDialog]) if(dialog.open) dialog.close();
  title.hidden=false;play.hidden=true;$('debug').hidden=true;
  document.body.classList.remove('in-battle');
  notice('title-status','');refreshTitle();$('start').focus();
}
function pause() {
  if(state!=='play') return;
  sound.stopMusic();state='pause';resetInput();notice('pause-status','');refreshSettings();
  pauseDialog.showModal();$('resume').focus();
}
function resume() {
  if(state!=='pause'||loading) return;
  sound.unlock();pauseDialog.close();state='play';accumulator=0;resetInput();
  gameField.focus({preventScroll:true});
}
function swap() {
  if(state!=='play') return;
  if(game.swap()) updateHUD();
}
function drawSupplyItems() {
  $('supply-types').replaceChildren(...game.supply.map(stream=>{
    const item=document.createElement('span');item.dataset.type=stream.type;return item;
  }));
}
function updateSupplyHUD() {
  $('supply-details').hidden=game.phase!=='fight';
  let flowing=0;
  for(const item of $('supply-types').children) {
    const stream=game.supply.find(s=>s.type===item.dataset.type);
    const state=supplyState(game,stream),name=game.defs[stream.type].name,rate=supplyRate(game,stream);
    if(state==='active') flowing++;
    const fight=game.fightAt===null?0:game.time-game.fightAt;
    const ending=Math.max(0,Math.ceil(stream.curve[0][0]-fight));
    const status=state==='waiting'?'あと'+ending+'秒':state==='full'?'上限待ち':rate+'体/秒';
    item.textContent=name+'　'+status;item.dataset.state=state;
  }
  str('supply-summary','継続援軍 · 供給中 '+flowing+'種');
}
function updateHUD() {
  const active=game.player, def=game.defs[active.type], fighting=game.phase==='fight';
  str('stage-number',fighting?'反撃':'逃走');
  str('clock',formatTime(game.time));str('health',Math.ceil(game.health)+'%');
  str('germs',String(game.remaining));str('front-area',(game.front.area*100).toFixed(1)+'%');
  str('phase-metric',fighting?'誘導中':'救援まで');
  str('next-wave',fighting?game.guided+'体':game.phase==='handoff'?'到着':Math.ceil(game.rescueRemaining/10)*10+'px');
  const boss=game.boss&&!game.boss.dead?game.boss:null;
  str('goal-title',fighting?(boss?'傷口のボスを集団で貪食':game.bossAt!==null?'傷口で細菌が集結中':game.remaining<=12?'残存細菌を捜索':'仲間を率いて細菌を駆逐'):
    game.phase==='handoff'?'好中球と交代して反撃':'赤血球で下の救援地点へ');
  str('goal-detail',boss?(boss.engaged?'残り貪食力 '+boss.power+' / '+boss.maxPower:'操作中の好中球・マクロファージで仲間と接近して攻撃開始'):fighting?'反撃 '+formatTime(game.time-game.fightAt)+(game.remaining<=12?' · ミニマップの点を追う':' · 仲間に近づくと自動で誘導'):
    game.phase==='handoff'?'好中球に近づき、交代を押す':'青い通路で細菌を減速 · 操作する赤血球は青い輪');
  updateSupplyHUD();
  notice('arrival',game.messageUntil>game.time?game.message:'');
  $('sensor-warning').hidden=settings.mode!=='tilt'||Boolean(tilt.fresh());
  const exhausted=active.exhaustedUntil!==null,low=lowCapacity(active);
  str('active-cell',def.name);str('ability',ability(active,game));
  $('ability').classList.toggle('exhausted',exhausted);
  $('exhaustion-warning').hidden=!exhausted;
  const gauge=$('capacity');gauge.hidden=def.capacity===undefined;
  if(def.capacity!==undefined) {gauge.max=def.capacity;gauge.value=active.capacity;}
  gauge.classList.toggle('low',low);
  str('hp-text','体力 '+Math.ceil(active.hp)+' / '+def.hp);$('hp').max=def.hp;$('hp').value=active.hp;
  const tired=active.type==='red'||low||active.hp<25;
  const key=active.type+':'+tired+':'+exhausted;
  if(key!==portraitKey) {drawPortrait($('portrait'),active.type,false,{tired,exhausted});portraitKey=key;}
  const candidate=game.nearest,ready=Boolean(candidate&&game.canSwap);
  $('swap').disabled=!ready;$('swap-info').classList.toggle('ready',ready);
  $('swap-info').classList.toggle('risky',Boolean(candidate&&candidate.exhaustedUntil!==null));
  str('swap-info',candidate?game.defs[candidate.type].name+'へ交代 · '+ability(candidate,game):
    fighting?'貪食中も近くの味方へ交代できます':'救援地点で好中球に合流');
  if(debugEnabled) updateDebugMetrics();
}
function end() {
  if(game.result==='win') sound.victory();else sound.stopMusic();
  state='result';winSince=nowSeconds();resetInput();
  const won=game.result==='win', data=game.metrics.totals, peak=game.metrics.peak;
  if(won&&!debugEnabled) saveRecord(game.stage.id,{time:game.time});
  str('result-stage','皮膚の傷 · タイムアタック');
  str('result-label',won?'全域を奪還！':'ゲームオーバー');
  const reason={win:'最後の細菌を排除しました。','escape-loss':'赤血球の体力がなくなりました。',
    'leader-loss':'操作中の免疫細胞が死滅しました。',tissue:'組織健全度が尽きました。'};
  str('reason',reason[game.result]);notice('result-status','');
  $('results').replaceChildren();
  const entries=[[won?'総クリアタイム':'経過時間',formatTime(game.time)],['ベストタイム',formatTime(records()[game.stage.id]?.time)],
    ['逃走時間',formatTime(game.escapeAt??(game.phase==='escape'?game.time:null))],
    ['救援での交代待ち',formatTime(game.escapeAt===null?null:(game.fightAt??game.time)-game.escapeAt)],
    ['反撃時間',formatTime(game.fightAt===null?null:game.time-game.fightAt)],
    ['反撃開始時の細菌',game.fightCount===null?'—':game.fightCount+'体'],['最大細菌数',peak.bacteria+'体'],
    ['累積排除',data.playerCleared+data.aiCleared+'体'],['直接／味方の排除',data.playerCleared+'／'+data.aiCleared+'体'],
    ['免疫細胞の交代',game.swaps+'回'],['最大誘導数',peak.guided+'体'],
    ['最大感染領域',peak.areaPct.toFixed(1)+'%'],['最終組織健全度',game.health.toFixed(1)+'%']];
  for(const [label,value] of entries) {
    const term=document.createElement('dt'), result=document.createElement('dd');
    term.textContent=label;result.textContent=value;$('results').append(term,result);
  }
  resultDialog.showModal();$('retry').focus();
}
function buildBook() {
  const group=$('book-entries');
  for(const [type,def] of Object.entries({...CELLS,...GERMS})) {
    const card=document.createElement('article');
    card.className='book-card';
    const picture=document.createElement('canvas');
    picture.width=106;picture.height=106;picture.setAttribute('aria-hidden','true');
    drawPortrait(picture,type,!CELLS[type]);
    const content=document.createElement('div'), name=document.createElement('h3');
    name.textContent=def.name;content.append(name);
    for(const [label,value] of [['生体内',def.bio],['ゲーム内',def.role]]) {
      const line=document.createElement('p'), term=document.createElement('strong');
      term.textContent=label+'　';line.append(term,value);content.append(line);
    }
    card.append(picture,content);group.append(card);
  }
}
const debugValues={seed:RULES.seed,rules:{},defs:{}};
const debugLayers={signal:false,infection:true,paths:false};
const ruleFields={
  initial:['初期細菌数',1,215,1],division:['分裂間隔',1,60,.5],divisionJitter:['分裂のばらつき',0,25,.5],
  bacteriaSpeed:['通常移動',1,130,1],chaseSpeed:['追跡移動',1,130,1],trackerSpeed:['道追い移動',1,130,1],pursueShare:['追跡割合',0,1,.01],
  spreadSpeed:['拡散移動',1,130,1],localCap:['局所上限',1,30,1],bacteriaLimit:['総細菌上限',1,350,1],
  guideIn:['誘導範囲',10,180,1],guideOut:['解除距離',20,280,1],neutExhaustionTime:['消耗寿命',1,120,1]
};
function refreshDebugSupply() {
  const select=$('debug-cell');
  for(const control of $('debug-rules').elements) if(control.name) control.value=
    control.name==='seed'?game.seed:game.rules[control.name];
  select.onchange=readDebugCell;
  readDebugCell();
}
function readDebugCell() {
  const type=$('debug-cell').value,def=game.defs[type],stream=game.supply.find(s=>s.type===type);
  $('unit-speed').value=def.speed;
  $('unit-capacity').value=def.capacity??0;$('unit-capacity').disabled=def.capacity===undefined;
  $('unit-meal').value=def.mealTime??0;$('unit-meal').disabled=def.mealTime===undefined;
  for(const [id,value] of [['unit-start',stream.curve[0][0]],['unit-rate',stream.curve[0][1]],['unit-cap',stream.cap]]) $(id).value=value;
}
function updateDebugMetrics() {
  const b=game.metrics.current(game),rates=game.metrics.records.at(-1)?.rates;
  const f=value=>(value??0).toFixed(2);
  str('debug-stats','FPS '+Math.round(fps)+' · 更新 '+processing.toFixed(2)+'ms · シード '+game.seed);
  str('debug-rates','細菌 '+b.bacteria+' · 密度 '+b.density+' · 反撃開始時 '+(game.fightCount??'—')+
    '\n分裂 '+f(rates?.division)+'/秒 · 排除 '+f(rates?.clear)+'/秒  ·  累積分裂 '+b.bacteriaBorn+
    '\n貪食供給（名目／実測） '+f(b.nominal)+'／'+f(rates?.capacity)+'/秒 · 累積 '+b.capacitySupplied+
    '\n戦闘可能 '+b.ready+' · 消耗 '+b.exhausted+' · 残り貪食 '+b.capacity+' · 未使用死 '+b.unusedDeaths+
    '\n誘導 '+b.guided+' · 貪食中 '+game.allies.filter(c=>c.meal).length+
    ' · 死細胞 '+game.corpses.length+' · 炎症 '+game.inflammation.toFixed(2)+'%');
}
function debugPanel() {
  const panel=$('debug');
  panel.innerHTML='<details><summary>開発用デバッグ</summary><p id="debug-stats"></p><pre id="debug-rates"></pre>'+
    '<label>速度 <select id="debug-speed"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>'+
    '<button id="debug-reset">リセット</button><button id="debug-phase">即時に反撃へ</button>'+
    '<div><select id="debug-cell" aria-label="免疫細胞"></select><button id="spawn-cell">味方出現</button><button id="debug-wave">次の援軍</button></div>'+
    '<div><select id="debug-germ" aria-label="細菌"></select><button id="spawn-germ">細菌出現</button><button id="exhaust">消耗</button></div>'+
    '<details><summary>調整設定</summary><div class="debug-settings">'+
    '<form id="debug-rules"><fieldset><legend>次のランから</legend><label>シード <input type="number" min="0" max="4294967295" name="seed" required></label><div class="debug-grid">'+
    Object.entries(ruleFields).map(([key,[label,min,max,step]])=>'<label>'+label+' <input type="number" name="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" required></label>').join('')+
    '</div><button>設定して再開</button></fieldset></form>'+
    '<form id="debug-unit"><fieldset><legend>選択細胞の設定</legend><div class="debug-grid">'+
    [['start','開始秒',0,240,1],['rate','体/秒',0,12,.1],['cap','活動上限',1,60,1],
      ['speed','速度',5,180,1],['capacity','貪食容量',1,80,1],['meal','処理秒',.1,9,.05]].map(([key,label,min,max,step])=>
        '<label>'+label+' <input id="unit-'+key+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" required></label>').join('')+
    '</div><button>細胞設定を反映</button></fieldset></form></div></details>'+
    '<label><input type="checkbox" data-layer="signal">誘引</label><label><input type="checkbox" data-layer="infection" checked>感染</label>'+
    '<label><input type="checkbox" data-layer="paths">経路</label><br><a id="debug-export" href="#" download>戦況ログ JSON</a></details>';
  for(const [id,items] of [['debug-cell',Object.fromEntries(Object.entries(CELLS).filter(([k])=>k!=='red'))],['debug-germ',Object.fromEntries(Object.entries(GERMS).filter(([key])=>key!=='boss'))]]) {
    for(const [key,item] of Object.entries(items)) $(id).add(new Option(item.name,key));
  }
  $('debug-rules').onsubmit=e=>{
    e.preventDefault();
    const values=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,Number(v)]));
    debugValues.seed=values.seed;delete values.seed;values.guideOut=Math.max(values.guideOut,values.guideIn+1);
    debugValues.rules=values;begin(0);
  };
  $('debug-unit').onsubmit=e=>{
    e.preventDefault();
    const type=$('debug-cell').value,def=game.defs[type], read=key=>$('unit-'+key).valueAsNumber;
    def.speed=read('speed');
    if(def.capacity!==undefined) {
      const previous=def.capacity;def.capacity=read('capacity');def.mealTime=read('meal');
      for(const cell of game.allies) if(cell.type===type&&cell.exhaustedUntil===null) {
        cell.capacity=Math.max(0,def.capacity-(previous-cell.capacity));startExhaustion(game,cell);
      }
    }
    editSupply(game,game.supply.find(s=>s.type===type),{start:read('start'),rate:read('rate'),cap:read('cap')});
    updateHUD();
  };
  panel.querySelectorAll('[data-layer]').forEach(b=>b.onchange=()=>{
    debugLayers[b.dataset.layer]=b.checked;game.debugLayers[b.dataset.layer]=b.checked;
  });
  $('debug-export').onclick=event=>{
    const a=event.currentTarget,url=URL.createObjectURL(new Blob([JSON.stringify(battleLog(game),null,2)],{type:'application/json'}));
    a.href=url;a.download='immune-frontline-relay.json';setTimeout(()=>URL.revokeObjectURL(url),30000);
  };
  $('debug-reset').onclick=()=>begin(0);
  $('debug-speed').onchange=e=>speed=Number(e.target.value);
  $('debug-wave').onclick=()=>tickSupply(game,game.supply.find(s=>s.type===$('debug-cell').value));
  $('spawn-cell').onclick=()=>makeCell(game,$('debug-cell').value,game.player.x+25,game.player.y);
  $('spawn-germ').onclick=()=>spawnGerm(game,$('debug-germ').value,game.player.x+24,game.player.y-19);
  $('exhaust').onclick=()=>{
    if(game.player.type==='neut') {game.player.capacity=0;startExhaustion(game,game.player);}
  };
  $('debug-phase').onclick=()=>{
    if(game.phase==='fight') return;
    if(game.phase==='escape') {
      Object.assign(game.red,game.nav.open(game.stage.rescue));
      game.tick(1/60);
    }
    game.swap();updateHUD();
  };
}
$('start').onclick=()=>launch(0,'title-status');
$('pause').onclick=pause;$('resume').onclick=resume;$('swap').onclick=swap;
$('retry').onclick=()=>launch(game.index,'result-status');
$('recenter').onclick=async()=>{
  if(settings.mode!=='tilt'||loading) return;
  if(!tilt.recenter()) {await enableTilt('pause-status');return;}
  notice('pause-status','いまの姿勢を基準に設定しました。');
};
document.querySelectorAll('[data-home]').forEach(b=>b.onclick=home);
pauseDialog.addEventListener('cancel',e=>{e.preventDefault();resume();});
resultDialog.addEventListener('cancel',e=>e.preventDefault());
$('open-book').onclick=()=>$('book-dialog').showModal();
$('close-book').onclick=()=>$('book-dialog').close();
let installPrompt=null;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
$('install').onclick=async()=>{
  if(!installPrompt) {$('install-dialog').showModal();return;}
  const prompt=installPrompt;installPrompt=null;
  await prompt.prompt();
};
function nowSeconds() {return performance.now()/1000;}
const step=1/60;
function frame(ms) {
  const now=ms/1000, elapsed=last?Math.min(.12,now-last):0;
  last=now;
  if(elapsed) fps=fps?fps*.94+.06/elapsed:1/elapsed;
  if(state==='play'&&game) {
    const before=performance.now();
    accumulator+=elapsed*speed;
    const vector=settings.mode==='tilt'?tilt.vector(settings.sensitivity):input.vector();
    while(accumulator>=step&&!game.result) {
      game.tick(step,vector);
      accumulator-=step;
    }
    sound.music(game.result||document.hidden?null:game.phase==='fight'?(game.boss&&!game.boss.dead?'boss':'fight'):'escape');
    processing=performance.now()-before;
    if(now>=hudAt||game.result) {hudAt=now+.09;updateHUD();}
    renderer.paint(game);
    if(game.result) end();
  } else if(state==='result'&&game.result==='win'&&now-winSince<2.2) {
    renderer.paint(game,game.time+now-winSince);
  }
  requestAnimationFrame(frame);
}
paintTitle($('title-art'));paintTitle($('title-art-mobile'));buildBook();refreshTitle();
if(debugEnabled) debugPanel();
requestAnimationFrame(frame);
if('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').then(registration=>{
    const pending=()=>{if(registration.waiting&&navigator.serviceWorker.controller) str('offline','更新あり · すべてのゲーム画面を閉じると反映');};
    registration.addEventListener('updatefound',()=>registration.installing?.addEventListener('statechange',pending));
    return navigator.serviceWorker.ready.then(()=>{str('offline','オフライン準備完了');pending();});
  }).catch(()=>str('offline','オフライン準備を完了できませんでした'));
}