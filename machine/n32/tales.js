'use strict';

// Only the observation ring and initial battery image are host-writable.
// Commands run the cull, evidence scan, append and expression on the N32.
function createTheseusTales(runtime) {
  const base = 0x60000, size = 1314, control = 0x60580, ring = 0x60600;
  const ringSize = 32, stride = 32;
  // Leaves time for the largest evidence slice plus expression and station work.
  const sliceReserve = 8192;
  const ram = runtime.machine.ram;
  const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength);
  const get = offset => view.getUint32(control + offset, true);
  const backlog = [], pending = [];
  let active = null;
  function refill() {
    while (backlog.length) {
      const write = get(4), next = (write + 1) % ringSize;
      if (next === get(0)) return;
      const { signal, completed } = backlog.shift();
      for (let i = 0; i < 8; i++) view.setUint32(ring + stride * write + 4 * i, signal[i] ?? 0, true);
      view.setUint32(control + 4, next, true);
      pending.push(completed);
    }
  }
  function drain() {
    refill();
    while (runtime.remainingCycles >= sliceReserve && (active || pending.length)) {
      const op = active ? 103 : 101;
      active ??= pending.shift();
      if (runtime.command(op, [])) continue;
      const completed = active;
      active = null;
      completed({ changed: Boolean(get(8)), culled: get(12), uses: get(16) });
      refill();
    }
  }
  return {
    mount(bytes) {
      if (bytes.length !== size) throw new RangeError('Invalid tale bank size');
      ram.set(bytes, base);
      ram.fill(0, control, ring + ringSize * stride);
      active = null;
      backlog.length = pending.length = 0;
      let more = runtime.command(100, []);
      while (more) more = runtime.command(103, []);
    },
    observe(signal, completed) {
      backlog.push({ signal, completed });
      drain();
    },
    drain,
    express(index) { runtime.command(102, [index]); },
    snapshot() { return ram.slice(base, base + size); },
    get busy() { return Boolean(active || pending.length || backlog.length); },
    get model() {
      const votes = { repeat: get(64), look: get(68), return: get(72) };
      return { votes, total: votes.repeat + votes.look + votes.return, linked: get(76) };
    }
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { createTheseusTales };
if (typeof window !== 'undefined') window.createTheseusTales = createTheseusTales;
