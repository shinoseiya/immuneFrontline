const keyMap={
  arrowup:'up', w:'up', arrowdown:'down', s:'down',
  arrowleft:'left', a:'left', arrowright:'right', d:'right'
};
export class Input {
  constructor({buttons,active,mode,swap,pause,change}) {
    this.keys=new Set();this.pointers=new Map();this.buttons=buttons;this.change=change;
    buttons.forEach(button=>{
      button.addEventListener('pointerdown',event=>{
        if (!active()||mode()!=='buttons'||event.button!==0) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.pointers.set(event.pointerId,button.dataset.dir);
        this.update();
      });
      ['pointerup','pointercancel','lostpointercapture'].forEach(name=>{
        button.addEventListener(name,event=>{this.pointers.delete(event.pointerId);this.update();});
      });
      button.addEventListener('keydown',event=>{
        if (!active()||mode()!=='buttons'||![' ','Enter'].includes(event.key)) return;
        event.preventDefault();event.stopPropagation();
        this.pointers.set('keyboard-'+button.dataset.dir,button.dataset.dir);this.update();
      });
      button.addEventListener('keyup',event=>{
        if (![' ','Enter'].includes(event.key)) return;
        this.pointers.delete('keyboard-'+button.dataset.dir);this.update();
      });
      button.addEventListener('blur',()=>{
        this.pointers.delete('keyboard-'+button.dataset.dir);this.update();
      });
    });
    window.addEventListener('keydown',event=>{
      if (event.key==='Escape'&&!event.repeat&&pause()) {event.preventDefault();return;}
      if (!active()||mode()!=='buttons'||event.altKey||event.ctrlKey||event.metaKey||
          event.target?.closest?.('input,select,textarea,[contenteditable=true]')) return;
      const key=event.key.toLowerCase();
      if (keyMap[key]) {
        this.keys.add(key);this.update();event.preventDefault();
      }
      if (event.code==='Space' && !event.target.closest('button,input,select,a')) {
        if (!event.repeat) swap();
        event.preventDefault();
      }
    });
    window.addEventListener('keyup',event=>{
      if(this.keys.delete(event.key.toLowerCase())) this.update();
    });
    window.addEventListener('blur',()=>this.reset());
  }
  directions() {return new Set([...Array.from(this.keys,k=>keyMap[k]),...this.pointers.values()]);}
  update() {
    const dirs=this.directions();
    this.buttons.forEach(b=>b.classList.toggle('held',dirs.has(b.dataset.dir)));
    this.change?.();
  }
  reset() {this.keys.clear();this.pointers.clear();this.update();}
  vector() {
    const d=this.directions();
    return {x:Number(d.has('right'))-Number(d.has('left')),y:Number(d.has('down'))-Number(d.has('up'))};
  }
}