const tones={eat:[523,660],arrival:[392,523,659],swap:[659,880],win:[523,659,784,1047],lose:[330,262,196]};
// Each loop step is an eighth note. The victory melody plays once.
const tracks={
  escape:{beat:.26, melody:[69,72,76,72,67,71,74,71,65,69,72,69,67,71,74,76],
    bass:[45,43,41,43]},
  fight:{beat:.22, melody:[72,76,79,84,71,74,79,83,69,72,76,81,67,74,77,79],
    bass:[48,43,45,43]},
  boss:{beat:.18,melody:[57,57,64,63,57,57,65,64,55,55,62,61,55,55,65,64],
    bass:[33,34,31,34]}
};
const hz=note=>440*2**((note-69)/12);
function tone(c,destination,shape,frequency,start,duration,level) {
  const oscillator=c.createOscillator(),gain=c.createGain();
  oscillator.type=shape;oscillator.frequency.value=frequency;
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(level,start+.018);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  oscillator.connect(gain);gain.connect(destination);
  oscillator.start(start);oscillator.stop(start+duration+.01);
}
export class Sound {
  constructor() {this.enabled=true;this.musicEnabled=true;this.context=null;this.track=null;}
  unlock() {
    if(!this.enabled&&!this.musicEnabled) return;
    try {
      const Audio=window.AudioContext??window.webkitAudioContext;
      if(!Audio) return;
      this.context??=new Audio();
      if(this.context.state!=='running') this.context.resume().catch(()=>{});
    } catch {this.context=null;}
  }
  stopMusic() {
    this.bus?.disconnect();
    this.bus=null;
    this.track=null;
  }
  music(phase) {
    const track=tracks[phase],c=this.context;
    if(!this.musicEnabled||!track||c?.state!=='running') {this.stopMusic();return;}
    if(track!==this.track) {
      this.stopMusic();
      this.bus=c.createGain();this.bus.gain.value=.55;this.bus.connect(c.destination);
      this.track=track;this.note=0;this.nextNote=c.currentTime+.035;
    }
    if(this.nextNote<c.currentTime) this.nextNote=c.currentTime+.035;
    while(this.nextNote<c.currentTime+.12) {
      const i=this.note%track.melody.length,start=this.nextNote;
      tone(c,this.bus,'triangle',hz(track.melody[i]),start,track.beat*.89,.04);
      if(i%2===0) tone(c,this.bus,'sine',hz(track.bass[Math.floor(i/4)]),start,track.beat*1.68,.048);
      this.note++;this.nextNote+=track.beat;
    }
  }
  victory() {
    this.stopMusic();
    const c=this.context;
    if(!this.musicEnabled||c?.state!=='running') {this.play('win');return;}
    this.bus=c.createGain();this.bus.gain.value=.65;this.bus.connect(c.destination);
    const start=c.currentTime+.03;
    for(const [note,offset,length] of [[67,0,.13],[72,.14,.14],[76,.29,.16],[79,.47,.23],[84,.75,.75]]) {
      tone(c,this.bus,'triangle',hz(note),start+offset,length,.075);
      tone(c,this.bus,'sine',hz(note-12),start+offset,length,.045);
    }
    for(const note of [48,60,64,67]) tone(c,this.bus,'triangle',hz(note),start+.75,.7,.023);
  }
  play(type) {
    if(!this.enabled||this.context?.state!=='running'||!tones[type]) return;
    const c=this.context;
    tones[type].forEach((freq,i)=>{
      tone(c,c.destination,'sine',freq,c.currentTime+i*.085,.14,.09);
    });
  }
}