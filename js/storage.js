const prefix='immune-frontline/';
function read(key,fallback) {
  try {return JSON.parse(localStorage.getItem(prefix+key))??fallback;} catch {return fallback;}
}
function write(key,value) {
  try {localStorage.setItem(prefix+key,JSON.stringify(value));} catch { /* private storage may be disabled */ }
}
export function loadSettings() {
  const data=read('settings',{});
  return {mode:data.mode==='tilt'?'tilt':'buttons',
    sensitivity:['high','normal','low'].includes(data.sensitivity)?data.sensitivity:'normal',
    sound:data.sound!==false,stage:data.stage===1?1:0};
}
export function saveSettings(data) {write('settings',data);}
export function records() {return read('records',{});}
export function saveRecord(stage,result) {
  const history=records(), current=history[stage];
  if (!current || current.scoring!==result.scoring || result.score>current.score ||
      result.score===current.score&&result.time<current.time) {
    history[stage]=result;write('records',history);
  }
}