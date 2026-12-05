import test from 'node:test';
import assert from 'node:assert/strict';
import { Sound } from '../js/audio.js';

test('BGM changes with the phase and can stop independently of effects',()=>{
  const pitches=[];
  const node=()=>({gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},
    frequency:{},connect(){},disconnect(){this.disconnected=true;},
    start(){pitches.push(this.frequency.value);},stop(){}});
  const audio=new Sound();
  audio.context={state:'running',currentTime:0,destination:node(),createOscillator:node,createGain:node};
  audio.enabled=false;
  audio.music('escape');
  const first=audio.bus;
  assert.ok(pitches.length>0);
  const escapePitch=pitches[0],beforeFight=pitches.length;
  audio.music('fight');
  assert.ok(first.disconnected);
  assert.notEqual(pitches[beforeFight],escapePitch);
  const fight=audio.bus,beforeBoss=pitches.length;
  audio.music('boss');
  assert.ok(fight.disconnected&&pitches.length>beforeBoss);
  const boss=audio.bus,beforeVictory=pitches.length;
  audio.victory();
  assert.ok(boss.disconnected&&pitches.length>=beforeVictory+10);
  const fanfare=audio.bus;
  audio.music(null);
  assert.ok(fanfare.disconnected);
  audio.musicEnabled=false;audio.enabled=true;
  const beforeEffect=pitches.length;
  audio.music('escape');
  assert.equal(pitches.length,beforeEffect);
  audio.play('eat');
  assert.ok(pitches.length>beforeEffect);
});