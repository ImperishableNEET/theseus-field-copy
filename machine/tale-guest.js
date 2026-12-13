'use strict';

// The host produces raw observations and reads snapshots for UI and battery I/O.
// Only FieldCPU firmware edits the bank after it is mounted.
const FieldTaleGuest = (() => {
  const isNode = typeof module !== 'undefined' && module.exports;
  const fw = isNode ? require('./tale-firmware.js').FieldTaleFirmware : FieldTaleFirmware;
  const Cpu = isNode ? require('./cpu.js').FieldCPU : FieldCPU;

  return class FieldTaleGuest {
    constructor(cpu = new Cpu(fw.program), program = fw.program) {
      this.cpu = cpu;
      this.program = program;
      this.pending = [];
      this.backlog = [];
      this.active = null;
      this.maxDispatches = 0;
      this.lastDispatches = 0;
      this.totalDispatches = 0;
    }
    mount(bytes) {
      this.cpu.ram.set(bytes, fw.base);
      this.cpu.ram.fill(0, fw.control, fw.ring + fw.ringSize * fw.ringStride);
      this.run('refresh');
    }
    run(entry, argument = 0, task = null, reserve = 0) {
      const { cpu } = this;
      const pc = cpu.pc, program = cpu.program, halted = cpu.halted, saved = cpu.r.slice();
      const existing = cpu.dispatchBudget, budget = existing ?? { remaining: fw.budget };
      const before = budget.remaining;
      cpu.dispatchBudget = budget;
      cpu.program = this.program;
      cpu.pc = task?.pc ?? fw.entries.get(entry);
      cpu.halted = false;
      if (task?.registers) cpu.r.set(task.registers);
      else cpu.r[0] = argument;
      try {
        const result = cpu.run(Math.max(0, Math.min(fw.budget, before - reserve)));
        if (result === 'halt') return true;
        if (!task || result !== 'budget') throw Error('Tale firmware did not return');
        task.pc = cpu.pc;
        task.registers = cpu.r.slice();
        return false;
      } finally {
        this.lastDispatches = before - budget.remaining;
        this.maxDispatches = Math.max(this.lastDispatches, this.maxDispatches);
        this.totalDispatches += this.lastDispatches;
        cpu.pc = pc;
        cpu.program = program;
        cpu.halted = halted;
        cpu.r.set(saved);
        cpu.dispatchBudget = existing;
      }
    }
    get(offset) {
      return this.cpu.data.getUint32(fw.control + offset, true);
    }
    observe(signal, completed) {
      this.backlog.push({ signal, completed });
      this.drain();
    }
    refill() {
      const { data } = this.cpu;
      while (this.backlog.length) {
        const write = this.get(fw.write);
        const next = (write + 1) % fw.ringSize;
        if (next === this.get(fw.read)) return;
        const { signal, completed } = this.backlog.shift();
        const offset = fw.ring + write * fw.ringStride;
        for (let i = 0; i < fw.ringStride / 4; i++) data.setUint32(offset + i * 4, signal[i] ?? 0, true);
        data.setUint32(fw.control + fw.write, next, true);
        this.pending.push(completed);
      }
    }
    drain() {
      // Keep dispatches available for expression and the enclosing station service.
      this.refill();
      while (this.pending.length || this.active) {
        if (this.cpu.dispatchBudget && this.cpu.dispatchBudget.remaining <= 1024) return;
        this.active ??= { completed: this.pending.shift() };
        if (!this.run('observe', 0, this.active, 1024)) return;
        const { completed } = this.active;
        this.active = null;
        completed({ changed: Boolean(this.get(fw.changed)), culled: this.get(fw.culled), uses: this.get(fw.culledUses) });
        this.refill();
      }
    }
    express(index) {
      this.run('express', index);
    }
    snapshot() {
      return this.cpu.ram.slice(fw.base, fw.base + fw.size);
    }
    get model() {
      const votes = { repeat: this.get(fw.repeat), look: this.get(fw.look), return: this.get(fw.familiar) };
      return { votes, total: votes.repeat + votes.look + votes.return, linked: this.get(fw.linked) };
    }
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { FieldTaleGuest };
if (typeof window !== 'undefined') window.makeFieldTaleGuest ??= () => new FieldTaleGuest();
