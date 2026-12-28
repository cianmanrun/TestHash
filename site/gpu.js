// The mining worker for graphics cards (WebGPU). Same messages as worker.js, so web/miner.js treats it like one more worker.
// First message: { ready, name } or { ready: false } where the browser or the card cannot do it.
import { K, IV, midstate, proofHash, zeroBits } from './pow.js';

const lit = (x) => `${x >>> 0}u`, add = (...x) => `(${x.join(' + ')})`, turn = (x, n) => ((x >>> n) | (x << (32 - n))) | 0;
/** One round of SHA-256 written out. `w`: 16 words, a number where the word is always the same, else a name. */
function compress(state, w, id) {
  const out = [], v = [...'abcdefgh'].map((c) => c + id); w = [...w]; v.forEach((n, i) => out.push(`var ${n} = ${state[i]};`));
  for (let i = 0; i < 64; i++) {
    if (i >= 16) {
      const p = (k) => w[(i - k) & 15], fixed = [], live = [];
      for (const [x, a, b, c] of [[p(15), 7, 18, 3], [p(2), 17, 19, 10]]) if (typeof x === 'number') fixed.push(turn(x, a) ^ turn(x, b) ^ (x >>> c)); else live.push(`(r(${x}, ${a}u) ^ r(${x}, ${b}u) ^ (${x} >> ${c}u))`);
      for (const x of [p(16), p(7)]) (typeof x === 'number' ? fixed : live).push(x);
      const sum = fixed.reduce((a, b) => (a + b) | 0, 0); if (!live.length) w[i & 15] = sum; else { out.push(`let w${id}_${i} = ${add(...live, ...(sum ? [lit(sum)] : []))};`); w[i & 15] = `w${id}_${i}`; }
    }
    const [a, b, c, d, e, f, g, h] = v, x = w[i & 15];
    out.push(`${h} += (r(${e}, 6u) ^ r(${e}, 11u) ^ r(${e}, 25u)) + (${g} ^ (${e} & (${f} ^ ${g}))) + ${typeof x === 'number' ? lit(K[i] + x) : `${lit(K[i])} + ${x}`};`, `${d} += ${h};`, `${h} += (r(${a}, 2u) ^ r(${a}, 13u) ^ r(${a}, 22u)) + ((${a} & ${b}) | (${c} & (${a} | ${b})));`);
    v.unshift(v.pop());
  }
  return { code: out.join('\n'), result: v.map((n, i) => add(n, state[i])) };
}
const ROW = 1 << 18, first = compress(Array.from({ length: 8 }, (_, i) => `job.mid[${i >> 2}][${i & 3}]`), ['n0', 'n1', 0x80000000 | 0, ...Array(12).fill(0), 576], 1), second = compress([...IV].map(lit), [...Array.from({ length: 8 }, (_, i) => `x${i}`), 0x80000000 | 0, ...Array(6).fill(0), 256], 2);
const code = `struct Job { mid: array<vec4<u32>, 2>, hi: u32, lo: u32, mask0: u32, mask1: u32 }
@group(0) @binding(0) var<uniform> job: Job;
@group(0) @binding(1) var<storage, read_write> found: atomic<u32>;
fn r(x: u32, n: u32) -> u32 { return (x >> n) | (x << (32u - n)); }
fn swap(x: u32) -> u32 { return (r(x, 8u) & 0xff00ff00u) | (r(x, 24u) & 0x00ff00ffu); }
@compute @workgroup_size(256) fn main(@builtin(global_invocation_id) g: vec3<u32>) {
let i = g.x + g.y * ${ROW}u; let n0 = swap(job.lo + i); let n1 = swap(job.hi);
${first.code}
${first.result.map((x, i) => `let x${i} = ${x};`).join('\n')}
${second.code}
if ((${second.result[0]} & job.mask0) == 0u && (${second.result[1]} & job.mask1) == 0u) { atomicMin(&found, i); }
}`;

let job = null, wake = null, rows = 1;
self.onmessage = ({ data: m }) => { job = m && { id: m.id, challenge: m.challenge, miner: m.miner, bits: m.bits, mid: midstate(m.challenge, m.miner), hi: crypto.getRandomValues(new Uint32Array(1))[0], lo: 0 }; wake?.(); };
try {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); if (!adapter) throw new Error('none');
  const device = await adapter.requestDevice(); device.lost.then(() => self.postMessage({ gone: true }));
  const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
  const U = GPUBufferUsage, slot = () => { const make = (size, usage) => device.createBuffer({ size, usage }), uniform = make(48, U.UNIFORM | U.COPY_DST), out = make(4, U.STORAGE | U.COPY_SRC | U.COPY_DST), back = make(4, U.MAP_READ | U.COPY_DST); return { uniform, out, back, group: device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniform } }, { binding: 1, resource: { buffer: out } }] }) }; };
  const mask = (bits) => [bits >= 32 ? 0xffffffff : ~(0xffffffff >>> bits), bits <= 32 ? 0 : bits >= 64 ? 0xffffffff : ~(0xffffffff >>> (bits - 32))];
  async function piece(s, j, count) {
    if (j.lo + count * ROW > 2 ** 32) { j.lo = 0; j.hi = (j.hi + 1) >>> 0; } const { hi, lo } = j; j.lo += count * ROW;
    device.queue.writeBuffer(s.uniform, 0, new Uint32Array([...j.mid, hi, lo, ...mask(j.bits)])); device.queue.writeBuffer(s.out, 0, new Uint32Array([0xffffffff]));
    const e = device.createCommandEncoder(), pass = e.beginComputePass(); pass.setPipeline(pipeline); pass.setBindGroup(0, s.group); pass.dispatchWorkgroups(ROW / 256, count); pass.end(); e.copyBufferToBuffer(s.out, 0, s.back, 0, 4); device.queue.submit([e.finish()]);
    await s.back.mapAsync(GPUMapMode.READ); const i = new Uint32Array(s.back.getMappedRange())[0]; s.back.unmap(); return { s, count, nonce: i === 0xffffffff ? null : (BigInt(hi) << 32n) | BigInt(lo + i) };
  }
  const free = [slot(), slot()]; self.postMessage({ ready: true, name: adapter.info?.description || adapter.info?.vendor || '' });
  for (;;) {
    if (!job) { await new Promise((ok) => { wake = ok; }); wake = null; continue; }
    const j = job, running = []; let hashes = 0, told = 0, before = performance.now();
    while (job === j || running.length) {
      while (job === j && free.length) { const p = piece(free.pop(), j, rows); p.catch(() => {}); running.push(p); }
      const { s, count, nonce } = await running.shift(), now = performance.now(), took = now - before; before = now; free.push(s); if (job !== j) continue;
      hashes += count * ROW;
      // Checked once more on the processor before it is sent anywhere.
      if (nonce !== null && zeroBits(proofHash(j.challenge, j.miner, nonce)) >= j.bits) { self.postMessage({ id: j.id, hashes, nonce: nonce.toString() }); job = null; continue; }
      if (now - told > 250) { self.postMessage({ id: j.id, hashes }); hashes = 0; told = now; }
      if (took < 7 && rows < 8192) rows *= 2; else if (took > 20 && rows > 1) rows >>= 1;
    }
  }
} catch (e) { self.postMessage({ ready: false, gone: true, why: e.message }); }
