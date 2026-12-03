const tones={eat:[523,660],arrival:[392,523,659],swap:[659,880],win:[523,659,784,1047],lose:[330,262,196]};
export class Sound {
  constructor() {this.enabled=true;this.context=null;}
  unlock() {
    if(!this.enabled) return;
    try {
      const Audio=window.AudioContext??window.webkitAudioContext;
      if(!Audio) return;
      this.context??=new Audio();
      if(this.context.state==='suspended') this.context.resume().catch(()=>{});
    } catch {this.context=null;}
  }
  play(type) {
    if(!this.enabled||this.context?.state!=='running'||!tones[type]) return;
    const c=this.context;
    tones[type].forEach((freq,i)=>{
      const oscillator=c.createOscillator(),gain=c.createGain(),start=c.currentTime+i*.085;
      oscillator.type='sine';oscillator.frequency.value=freq;
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(.09,start+.018);
      gain.gain.exponentialRampToValueAtTime(.0001,start+.14);
      oscillator.connect(gain);gain.connect(c.destination);
      oscillator.start(start);oscillator.stop(start+.15);
    });
  }
}