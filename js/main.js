import { CELLS, GERMS } from './config.js';
import { STAGES } from './stages.js';
import { Game } from './game.js';
import { Renderer, paintTitle } from './renderer.js';
import { drawCell, drawGerm } from './characters.js';
import { Input } from './input.js';
import { TiltSensor } from './sensor.js';
import { Sound } from './audio.js';
import { loadSettings, records, saveRecord, saveSettings } from './storage.js';
import { ability, cellState, lowCapacity, makeCell, startExhaustion } from './cells.js';
import { spawnGerm } from './pathogens.js';
import { editSupply, supplyState } from './supply.js';
import { battleLog } from './metrics.js';

const $=id=>document.getElementById(id);
const settings=loadSettings(), tilt=new TiltSensor(), sound=new Sound();
const canvas=$('world'), renderer=new Renderer(canvas);
const title=$('title'), play=$('play'), pauseDialog=$('pause-dialog'), resultDialog=$('result-dialog');
const gameField=$('world');
gameField.tabIndex=-1;
let game=null, state='title', loading=false, speed=1, last=0, accumulator=0, winSince=0;
let processing=0,fps=0,paintedMode='',portraitKey='',hudAt=0;
sound.enabled=settings.sound;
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
function formatTime(t) {return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');}
function notice(id,message) {str(id,message);$(id).hidden=!message;}
function resetInput() {input.reset();tilt.reset();}
window.addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{
  resetInput();
  if(document.hidden&&state==='play') pause();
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
  drawPortrait(b.querySelector('canvas'),i===0?'normal':'virus',true);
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
    '<label><input type="checkbox"> 効果音</label></div>';
  container.querySelectorAll('button').forEach(b=>b.onclick=()=>chooseMode(b.dataset.mode,paused));
  container.querySelector('select').onchange=e=>{
    settings.sensitivity=e.target.value;tilt.reset();saveSettings(settings);refreshSettings();
  };
  container.querySelector('input').onchange=e=>{
    settings.sound=e.target.checked;sound.enabled=settings.sound;sound.unlock();
    saveSettings(settings);refreshSettings();
  };
}
settingPanel($('title-settings'),false);
settingPanel($('pause-settings'),true);
function refreshSettings() {
  for(const panel of [$('title-settings'),$('pause-settings')]) {
    panel.querySelectorAll('button').forEach(b=>{
      b.setAttribute('aria-pressed',String(b.dataset.mode===settings.mode));b.disabled=loading;
    });
    panel.querySelector('input').checked=settings.sound;
    panel.querySelector('select').value=settings.sensitivity;
  }
  $('start').disabled=loading;$('recenter').disabled=settings.mode!=='tilt'||loading;
  $('resume').disabled=loading;
  document.querySelectorAll('[data-home],#retry,#next-stage').forEach(b=>b.disabled=loading);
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
  str('best',best?'最高評価 '+best.grade+'　'+formatTime(best.time):'');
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
  game=new Game(index,{sound:type=>sound.play(type)});
  drawSupplyItems();
  $('supply-details').open=false;
  if(debugEnabled) refreshDebugSupply();
  state='play';accumulator=0;hudAt=0;portraitKey='';resetInput();
  str('stage-number','STAGE 0'+(index+1));str('game-stage',game.stage.name);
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
  state='title';resetInput();tilt.stop();game=null;
  for(const dialog of [pauseDialog,resultDialog]) if(dialog.open) dialog.close();
  title.hidden=false;play.hidden=true;$('debug').hidden=true;
  document.body.classList.remove('in-battle');
  notice('title-status','');refreshTitle();$('start').focus();
}
function pause() {
  if(state!=='play') return;
  state='pause';resetInput();notice('pause-status','');refreshSettings();
  pauseDialog.showModal();$('resume').focus();
}
function resume() {
  if(state!=='pause'||loading) return;
  pauseDialog.close();state='play';accumulator=0;resetInput();
  gameField.focus({preventScroll:true});
}
function swap() {
  if(state!=='play') return;
  if(game.swap()) updateHUD();
}
function drawSupplyItems() {
  $('supply-types').replaceChildren(...game.supply.map(stream=>{
    const item=document.createElement('span');item.dataset.type=stream.type;
    return item;
  }));
}
function updateSupplyHUD() {
  const active=[];
  for (const item of $('supply-types').children) {
    const stream=game.supply.find(s=>s.type===item.dataset.type);
    const state=supplyState(game,stream), name=CELLS[stream.type].name;
    if (state==='active'||state==='full') active.push(name);
    const status={waiting:'参戦まで '+Math.ceil(stream.start-game.time)+'秒',full:'上限待ち',active:'供給中',ended:'供給終了'};
    const label=name+'　'+status[state];
    if(item.textContent!==label) item.textContent=label;
    item.dataset.state=state;
  }
  str('supply-summary',active.length?'継続供給 '+active[0]+(active.length>1?' ほか'+(active.length-1)+'種':''):'援軍の供給状況');
}
function updateObjectiveHUD() {
  const data=game.objective, bar=$('goal-progress');
  bar.closest('.objective').classList.toggle('viral',!game.stage.wound);
  if(game.stage.wound) {
    const wound=game.stage.wound;
    const wait=Math.max(0,Math.ceil(wound.plateletStart+wound.plateletTravel-game.time));
    const state=data.sealed?'傷口を封鎖':wait?'血小板到着まで '+wait+'秒':
      data.deep||data.mouth>wound.sealLimit?'細菌を押し返すと封鎖が進行':'血小板が傷口を封鎖中';
    str('health-label','深部防衛');
    str('goal-title',state);
    str('goal-detail','傷口 '+data.mouth+'体（'+wound.sealLimit+'体以下） ・ 深部 '+data.deep+'体 ・ 封鎖 '+Math.floor(data.seal*100)+'%');
    bar.value=data.seal*100;
    bar.setAttribute('aria-label','傷口の封鎖率');
  } else {
    const rules=game.stage.tissueRules;
    const alarm=data.critical>0;
    str('health-label','組織健全度');
    str('goal-title',alarm?'組織が危機｜持ち直すまで '+Math.ceil(rules.criticalTime-data.critical)+'秒':
      game.time<18?'遊離ウイルスを回収し、NK細胞を待つ':'感染細胞を排除すると、周囲の安全な組織が再生');
    str('goal-detail','感染 '+game.infected+' ・ 遊離 '+game.germs.length+' ・ 再生中 '+data.repairing+' ・ 再生済 '+data.restored);
    bar.value=data.critical/rules.criticalTime*100;
    bar.setAttribute('aria-label','組織の危機進行度');
  }
}
function updateHUD() {
  const active=game.player, def=CELLS[active.type];
  str('clock',formatTime(game.time));str('health',Math.ceil(game.health)+'%');
  $('health').title='炎症 '+Math.round(game.inflammation)+'%';
  str('germs',String(game.remaining));
  str('front-area',(game.front.area*100).toFixed(1)+'%');
  const next=game.nextSupply;
  const remainingStreams=game.supply.some(s=>s.end===undefined||game.time<s.end);
  str('next-wave',next?'あと'+Math.max(0,Math.ceil(next.next-game.time))+'秒':remainingStreams?'空き待ち':'終了');
  updateSupplyHUD();updateObjectiveHUD();
  const waiting=!game.remaining && game.incursions.length;
  notice('incursion',!game.stage.wound&&waiting?'次の感染波まで '+Math.ceil(game.incursions[0][0]-game.time)+'秒':'');
  const arrival=game.arrivalUntil>game.time;
  $('arrival').hidden=!arrival;
  if(arrival) str('arrival','援軍到着　'+game.arrivalNames.join('・'));
  $('sensor-warning').hidden=settings.mode!=='tilt'||Boolean(tilt.fresh());
  const exhausted=cellState(active)==='exhausted', low=lowCapacity(active);
  str('active-cell',def.name);
  str('ability',exhausted?'貪食能力限界｜死滅まで '+Math.ceil(active.exhaustedUntil-game.time)+'秒':ability(active,game.stage));
  $('ability').classList.toggle('exhausted',exhausted);
  $('exhaustion-warning').hidden=!exhausted;
  const gauge=$('capacity');gauge.hidden=def.capacity===undefined;
  if (def.capacity!==undefined) {gauge.max=def.capacity;gauge.value=active.capacity;}
  gauge.classList.toggle('low',low);
  str('hp-text','体力 '+Math.ceil(active.hp)+' / '+def.hp);
  $('hp').max=def.hp;$('hp').value=active.hp;
  const tired=low||active.hp<25, key=active.type+':'+tired+':'+exhausted;
  if(key!==portraitKey) {drawPortrait($('portrait'),active.type,false,{tired,exhausted});portraitKey=key;}
  const candidate=game.nearest, ready=Boolean(candidate&&game.canSwap);
  $('swap').disabled=!ready;
  $('swap-info').classList.toggle('ready',ready);
  const risky=candidate&&cellState(candidate)==='exhausted';
  $('swap-info').classList.toggle('risky',Boolean(risky));
  if(candidate) {
    const d=CELLS[candidate.type];
    str('swap-info',(ready?'交代可能　':'交代準備中　')+d.name+'　体力 '+Math.ceil(candidate.hp)+' / '+d.hp+
      '　'+(risky?'消耗・死滅まで '+Math.ceil(candidate.exhaustedUntil-game.time)+'秒':ability(candidate,game.stage)));
  } else str('swap-info',active.dead&&game.stage.wound?'操作できる援軍を待っています':
    game.replacementUntil>game.time?'次の免疫細胞を操作中':'味方に近づくと交代できます');
  if(debugEnabled) {
    str('debug-stats','FPS '+Math.round(fps)+' / 更新 '+processing.toFixed(2)+'ms / 味方 '+game.alive+
      ' / 病原体 '+game.remaining+' / 死細胞 '+game.corpses.length+' / 炎症 '+Math.round(game.inflammation)+'%');
    updateDebugMetrics();
  }
}
function end() {
  state='result';winSince=nowSeconds();resetInput();
  const won=game.result==='win', health=Math.ceil(game.health);
  const score=game.score;
  const grade=won?(score>=78?'S':score>=52?'A':score>=25?'B':'C'):'—';
  if(won&&!debugEnabled) saveRecord(game.stage.id,{grade,score,time:game.time,scoring:3});
  notice('result-status','');
  str('result-stage','STAGE 0'+(game.index+1)+'　'+game.stage.name);
  str('result-label',won?'ステージクリア！':'ゲームオーバー');
  const reason=won?(game.stage.wound?'血小板が傷口を塞ぎ、細菌の侵入を止めました。':'遊離ウイルスと感染細胞を排除しました。'):
    game.result==='deep'?'細菌が真皮深部へ広がり、防衛ラインが崩れました。':
      game.result==='cell'?'操作中の免疫細胞が力尽きました。':'感染による組織の機能低下が続きました。';
  str('reason',reason);
  $('results').replaceChildren();
  const entries=[['経過時間',formatTime(game.time)],[game.stage.wound?'最終深部防衛':'最終組織健全度',health+'%'],['排除した病原体',game.kills+'体'],
    ['交代回数',game.swaps+'回'],['味方の生存数',game.alive+'体'],['残った死細胞',game.corpses.length+'体'],
    ['炎症',Math.round(game.inflammation)+'%'],['総合評価',won?grade+'（'+score+'点）':grade]];
  if(!game.stage.wound) entries.splice(2,0,['再生した組織',game.objective.restored+'区画']);
  for(const [title,value] of entries) {
    const dt=document.createElement('dt'), dd=document.createElement('dd');
    dt.textContent=title;dd.textContent=value;$('results').append(dt,dd);
  }
  $('next-stage').hidden=!won||game.index+1>=STAGES.length;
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
    for(const [label,value] of [['生体内',def.bio],['ゲーム内',def.role],['得意',def.strong],['苦手',def.weak]]) {
      const line=document.createElement('p'), term=document.createElement('strong');
      term.textContent=label+'　';line.append(term,value);content.append(line);
    }
    card.append(picture,content);group.append(card);
  }
}
function refreshDebugSupply() {
  const select=$('debug-supply-type');
  select.replaceChildren(...game.supply.map(s=>new Option(CELLS[s.type].name,s.type)));
  readDebugSupply();
}
function readDebugSupply() {
  const stream=game.supply.find(s=>s.type===$('debug-supply-type').value);
  for(const key of ['start','interval','count','cap']) $('supply-'+key).value=stream[key];
}
function updateDebugMetrics() {
  const snapshot=game.metrics.current(game), latest=game.metrics.records.at(-1);
  const rates=latest?.rates, rate=key=>rates?rates[key].toFixed(2):'—';
  const types=Object.entries(snapshot.byType);
  str('debug-rates','貪食供給/秒　理論 '+snapshot.nominal.toFixed(2)+'　上限考慮 '+snapshot.available.toFixed(2)+
    '　実測 '+rate('capacity')+'\n排除 '+rate('elimination')+'/秒　細菌分裂 '+rate('bacteriaBirths')+
    '/秒\n感染細胞 発生 '+rate('infections')+'/秒　排除 '+rate('infectedClear')+'/秒\n病原体純増減 '+rate('net')+
    '/秒　前線 '+rate('front')+'px/秒\n残り貪食 '+snapshot.capacity+'　戦闘・支援可 '+snapshot.ready+
    '　消耗 '+snapshot.exhausted+'\nAI排除 '+snapshot.aiCleared+'　プレイヤー排除 '+snapshot.playerCleared+
    '\n'+types.map(([type,t])=>CELLS[type].name+' 生存'+t.alive+'／死滅'+t.died).join('　'));
}
function exportMetrics(event) {
  const link=event.currentTarget;
  const json=JSON.stringify(battleLog(game),null,2);
  const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  link.href=url;link.download='immune-frontline-'+game.stage.id+'.json';
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function debugPanel() {
  const panel=$('debug');
  panel.innerHTML='<details><summary>開発用デバッグ</summary><p id="debug-stats"></p>'+
    '<div><select id="debug-cell" aria-label="免疫細胞"></select><button id="spawn-cell">味方出現</button></div>'+
    '<div><select id="debug-germ" aria-label="病原体"></select><button id="spawn-germ">病原体出現</button></div>'+
    '<div><button id="debug-wave">次の援軍</button><button id="exhaust">消耗させる</button></div>'+
    '<label>速度 <select id="debug-speed"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>'+
    '<button id="debug-reset">リセット</button>'+
    '<details><summary>援軍設定・戦況ログ</summary><pre id="debug-rates"></pre>'+
    '<form id="debug-supply-form"><fieldset><legend>供給設定</legend>'+
    '<select id="debug-supply-type" aria-label="供給する細胞"></select><div class="debug-grid">'+
    '<label>開始秒 <input id="supply-start" type="number" min="0" max="600" required></label>'+
    '<label>間隔秒 <input id="supply-interval" type="number" min="1" max="120" step="0.1" required></label>'+
    '<label>供給数 <input id="supply-count" type="number" min="1" max="12" required></label>'+
    '<label>上限 <input id="supply-cap" type="number" min="1" max="24" required></label>'+
    '</div><button>設定を反映</button></fieldset></form>'+
    '<a id="debug-export" href="#" download>戦況ログをJSONで保存</a></details></details>';
  for(const [id,items] of [['debug-cell',CELLS],['debug-germ',GERMS]]) {
    for(const [key,item] of Object.entries(items)) $(id).add(new Option(item.name,key));
  }
  const near=()=>({x:game.player.x+19,y:game.player.y+6});
  $('spawn-cell').onclick=()=>{const p=near();makeCell(game,$('debug-cell').value,p.x,p.y,true);updateHUD();};
  $('spawn-germ').onclick=()=>{const p=near();spawnGerm(game,$('debug-germ').value,p.x,p.y);updateHUD();};
  $('debug-wave').onclick=()=>{game.unleashWave();updateHUD();};
  $('exhaust').onclick=()=>{
    if(game.player.capacity!==undefined) game.player.capacity=0;
    if(game.player.type==='neut') startExhaustion(game,game.player);
    else game.player.hp=Math.min(game.player.hp,Math.ceil(CELLS[game.player.type].hp*.24));
    updateHUD();
  };
  $('debug-speed').onchange=e=>speed=Number(e.target.value);
  $('debug-reset').onclick=()=>begin(game.index);
  $('debug-supply-type').onchange=readDebugSupply;
  $('debug-supply-form').onsubmit=event=>{
    event.preventDefault();
    const stream=game.supply.find(s=>s.type===$('debug-supply-type').value);
    const settings=Object.fromEntries(['start','interval','count','cap'].map(k=>[k,$('supply-'+k).valueAsNumber]));
    editSupply(game,stream,settings);updateHUD();
  };
  $('debug-export').onclick=exportMetrics;
}
$('start').onclick=()=>launch(settings.stage,'title-status');
$('pause').onclick=pause;$('resume').onclick=resume;$('swap').onclick=swap;
$('retry').onclick=()=>launch(game.index,'result-status');
$('next-stage').onclick=()=>launch(game.index+1,'result-status');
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