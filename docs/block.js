// Console indicators follow verified work. Animating the desktop never starts a batch.
export class Block {
  constructor(box) {
    this.box=box
    this.lights=Array.from({length:30},()=>document.createElement('i'))
    document.querySelector('#lights').replaceChildren(...this.lights)
  }
  set(rows,failures) {
    document.querySelector('#each').textContent=rows.length+' / 30 proofs'
    this.lights.forEach((led,i)=>{
      const p=rows[i]
      led.className=p?(p.sig?'ok':'own'):failures&&i===rows.length?'no':''
      led.title=p?((p.sig?'Finalized':'Local')+' · '+p.hash):led.className?'Verification failed':'Empty'
    })
  }
  spin(active) {
    this.box.classList.toggle('working',active)
    document.querySelector('#motor').textContent='TH-01 · '+(active?'Mining':'Idle')
  }
}
