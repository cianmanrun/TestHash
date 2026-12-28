// The block on the first page: the lights on the screen of the large machine, see machine.mjs. One light is one proof on testnet, on
// a busy network it stands for several. Green if it was accepted, red if it failed, blue if it is yours. When all are lit, or a new
// round begins, they go dim and the next block starts at the top. The fan turns while this browser mines, otherwise nothing moves. It does so even where less motion is
// asked for: it is small, starts and stops with the button beside it, and many computers ask for that only to be faster.
import { HIGH, ROWS, WIDE, place } from './lights.js';
const FRAMES = 8, FAST = 42, SLOW = 200; // the fan: how often it is drawn, and for how many ms each drawing is shown at full speed and at the end

export class Block {
  /** `box`: holds the drawing. `changed` is told what is known of the round, see feed.mjs. */
  constructor(box, changed) { Object.assign(this, { box, changed, id: '', rows: [], shown: 0, waiting: [], mine: null, old: [], art: box.querySelector('svg'), field: box.querySelector('#lights'), lights: [...box.querySelectorAll('#lights rect')] }); }
  draw() {
    this.lights.forEach((e, i) => { const r = i < this.shown ? this.rows[i] : null, look = r ? (!r[0] ? 'no' : r[3] && r[3] === this.mine ? 'own' : 'ok') : this.old[i] === undefined ? '' : this.old[i] ? 'was' : 'wasno'; if (e.getAttribute('class') !== look) e.setAttribute('class', look); });
  }
  /** The dim lights under the block: older proofs, as long as no block was full yet. */
  before(list) { if (!list.length || this.faded) return; this.faded = true; this.old = list.slice(-ROWS).map((e) => e.ok); this.draw(); }
  /** `turn`: what the site says about the round. `spread`: over how many ms the new lights go on, 0 for at once. */
  set(turn, spread = 0) {
    const key = (id) => id.split('.').slice(0, 3).join('.'), same = key(turn.id) === key(this.id); for (const t of this.waiting) clearTimeout(t); this.waiting = [];
    if (this.id && !same) { this.old = Array.from({ length: ROWS }, (_, i) => (this.rows[i] ? !!this.rows[i][0] : this.old[i])); this.faded = true; } this.rows = [...(same ? this.rows.slice(0, turn.from) : []), ...turn.rows]; this.id = turn.id; if (!same) this.shown = 0; this.changed(turn); this.shown = Math.min(this.shown, this.rows.length);
    const fresh = this.rows.length - this.shown, gap = spread / Math.max(1, fresh), late = same ? 0 : 500; if (!spread) this.shown = this.rows.length; else for (let k = 0; k < fresh; k++) this.waiting.push(setTimeout(() => { this.shown++; this.draw(); }, late + k * gap)); this.draw();
  }
  /** Whose lights are blue. */
  own(wallet) { if (wallet === this.mine) return; this.mine = wallet; this.draw(); }
  /** Whether the machine runs: its lamp is green and its fan turns. The fan gets faster at the start and runs down at the end. */
  spin(on) {
    this.art.classList.toggle('on', on); this.running = on; if (!on || this.turning) return; let gap = SLOW;
    const step = () => { gap = this.running ? Math.max(FAST, gap * .9) : gap * 1.12; if (gap > SLOW) { this.turning = null; return; } if (!document.hidden && this.box.offsetWidth) this.art.dataset.fan = (Number(this.art.dataset.fan) + 1) % FRAMES; this.turning = setTimeout(step, gap); }; step();
  }
  /** The proof whose light is under the pointer, or null. */
  about({ clientX, clientY }) {
    const b = this.field.getBoundingClientRect(), x = (clientX - b.left) / b.width * WIDE, y = (clientY - b.top) / b.height * HIGH, i = this.lights.findIndex((_, k) => { const [u, v] = place(k); return Math.abs(x - u - 1) <= 1.5 && Math.abs(y - v - 1) <= 1.5; }), r = i >= 0 && i < this.shown ? this.rows[i] : null;
    return r && { ok: !!r[0], signature: r[1], time: r[2], wallet: r[3] };
  }
}
