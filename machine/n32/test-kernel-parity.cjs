'use strict';

const assert = require('node:assert/strict');
const { FieldCPU } = require('../cpu.js');
const { FieldKernels } = require('../kernels.js');
const { createTheseusKernels } = require('./kernels.js');

function verifyTheseusKernels(invoke) {
  const cpu = new FieldCPU(FieldKernels.program);
  const native = createTheseusKernels(invoke);
  let compared = 0;
  function equal(method, ...args) {
    const actual = native[method](...args);
    const expected = FieldKernels[method](cpu, ...args);
    assert.deepStrictEqual(actual, expected, [method, ...args].join(' '));
    compared++;
    return actual;
  }

  let seed = 0xfffffe11;
  for (let i = 0; i < 8192; i++) seed = equal('random', seed);
  for (const old of [0, 0.03, 2.2, 4.999, 5, 5.001, 7, 10]) {
    for (const goal of [0, 2.2, 5, 7, 10]) {
      for (const dt of [0, 0.001, 1 / 60, 1 / 30, 0.05]) equal('accelerate', old, goal, dt);
    }
  }

  for (const initial of [[-0.5, 0.5, -0.03, 0], [-4095.9, 4095.9, 32767.95, 5.3],
                         [-8192.125, 8192.75, 33000.25, 4.2]]) {
    equal('walk', 'seed', ...initial);
    for (let i = 0; i < 240; i++) {
      const dt = [0, 1 / 120, 1 / 60, 0.05][i % 4];
      const goal = [0, 2.2, 5, 10][(i >> 3) % 4];
      equal('walk', 'turn', [0, -0.2, 0.2, -0.001, 0.001][i % 5], dt * 5);
      const [, stride] = equal('walk', 'pace', goal, dt * 0.37, dt, i % 7 === 0);
      const axis = i % 2;
      equal('walk', 'probe', axis, i % 5 ? stride : -stride);

      // Touching the edge is clear. A subsequent clear shape cannot unlatch a collision.
      equal('walk', 'solidBox', 0.5, i % 3 ? 0.25 : 0.249, 0.75, 0.25);
      equal('walk', 'solidEllipse', 0.6, i % 5 ? 0.8 : 1);
      equal('walk', 'actorCircle', 0.1, 0.15, i % 5 ? 0.2 : 0.1, 0.15);
      const prior = [0.04, 0.1, 0.16][i % 3];
      equal('walk', 'actorBox', 0.1, 0.3, prior, 0.3, 0.41, 1.18,
        0.28, i % 4 ? 0.22 : 0.27, 0.27);
      equal('walk', 'solidBox', 0.75, 0.25, 0.75, 0.25);
      equal('walk', 'accept', axis);
    }
  }

  for (const drawn of [false, true]) {
    equal('headgate', 'seed', drawn);
    equal('headgate', 'command', false, true);
    equal('headgate', 'command', true, false);
    equal('headgate', 'command', true, true);
    for (let i = 0; i < 160; i++) {
      if (i === 42 || i === 87 || i === 90) equal('headgate', 'command', true, true);
      const occupied = i < 22 || (i > 65 && i < 80);
      equal('headgate', 'step', [0.001, 0.05, 0, 0.017, 0.031][i % 5], occupied);
      equal('headgate', 'blocks', 0.1, 0.2, 1.2, 0.4, false);
      equal('headgate', 'blocks', 0.1, 0.2, 1.2, 0.4, true);
      equal('headgate', 'blocks', 1.2, 0.2, 1.2, 0.4, false);
      equal('headgate', 'blocks', 0.1, 0.4, 1.2, 0.4, true);
    }
  }
  return compared;
}

// The caller supplies a booted station with its mount or tick frame open.
function verifyTheseusKernelsOnStation(runtime) {
  let commands = 0, maximumCycles = 0;
  const compared = verifyTheseusKernels((op, args) => {
    if (runtime.remainingCycles < 2048) {
      runtime.endFrame();
      runtime.beginFrame();
    }
    const start = runtime.machine.cpu.cycles;
    const result = runtime.command(op, args);
    maximumCycles = Math.max(maximumCycles, runtime.machine.cpu.cycles - start);
    commands++;
    return result;
  });
  assert.ok(maximumCycles > 0);
  assert.equal(runtime.machine.overruns, 0);
  return { compared, commands, maximumCycles };
}

module.exports = { verifyTheseusKernels, verifyTheseusKernelsOnStation };
