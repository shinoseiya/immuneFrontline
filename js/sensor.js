import { SENSITIVITY } from './config.js';
const rad=Math.PI/180;
const degrees=1/rad;
const wrap=angle=>((angle+540)%360)-180;

export function tiltAngles(beta,gamma,angle) {
  // Project the gravity direction onto the current screen axes.
  const x=Math.cos(beta*rad)*Math.sin(gamma*rad);
  const y=Math.sin(beta*rad);
  const z=Math.cos(beta*rad)*Math.cos(gamma*rad);
  const c=Math.cos(angle*rad), s=Math.sin(angle*rad);
  const horizontal=c*x+s*y, vertical=-s*x+c*y;
  return [Math.asin(Math.max(-1,Math.min(1,horizontal)))*degrees,Math.atan2(vertical,z)*degrees];
}
export function hysteresis(value,previous,[start,stop]) {
  if (value>=start) return 1;
  if (value<=-start) return -1;
  return Math.sign(value)===previous && Math.abs(value)>stop ? previous : 0;
}
export class TiltSensor {
  constructor() {
    this.sample=null; this.zero=null; this.x=0; this.y=0; this.listening=false;
    this.onSample=this.onSample.bind(this);
  }
  onSample(event) {
    if (!Number.isFinite(event.beta)||!Number.isFinite(event.gamma)) return;
    const angle=screen.orientation?.angle??window.orientation??0;
    this.sample={values:tiltAngles(event.beta,event.gamma,angle),angle,at:performance.now()};
  }
  async start() {
    const api=window.DeviceOrientationEvent;
    if (!window.isSecureContext||!api) return 'この環境では傾斜センサーを利用できません。';
    if (typeof api.requestPermission==='function'&&!this.listening) {
      try {
        if (await api.requestPermission()!=='granted') return 'センサーの利用が許可されませんでした。';
      } catch { return 'センサーの利用を開始できませんでした。'; }
    }
    this.stop();
    this.listening=true;
    window.addEventListener('deviceorientation',this.onSample);
    const start=performance.now();
    while (!this.sample && this.listening && performance.now()-start<1600) {
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    if (this.recenter()) return '';
    this.stop();
    return 'センサーの信号を受信できませんでした。';
  }
  recenter() {
    this.reset();
    if (!this.fresh()) return false;
    this.zero={...this.sample,values:[...this.sample.values]};
    return true;
  }
  fresh() { return this.sample && performance.now()-this.sample.at<650; }
  reset() { this.x=0;this.y=0; }
  stop() {
    window.removeEventListener('deviceorientation',this.onSample);
    this.listening=false;this.sample=null;this.zero=null;this.reset();
  }
  vector(sensitivity) {
    if (!this.fresh()||!this.zero) { this.reset(); return {x:0,y:0}; }
    if (this.sample.angle!==this.zero.angle) this.recenter();
    const thresholds=SENSITIVITY[sensitivity];
    const xAngle=wrap(this.sample.values[0]-this.zero.values[0]);
    const yAngle=wrap(this.sample.values[1]-this.zero.values[1]);
    this.x=hysteresis(xAngle,this.x,thresholds);
    this.y=hysteresis(yAngle,this.y,thresholds);
    const tiltAxis=this.x&&(!this.y||Math.abs(xAngle)>Math.abs(yAngle))?'x':'y';
    return {x:this.x,y:this.y,tiltAxis};
  }
}