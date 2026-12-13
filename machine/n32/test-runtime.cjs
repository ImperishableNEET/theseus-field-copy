'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { TheseusN32Runtime, verifyTheseusN32Cartridge } = require('./runtime.js');
const { verifyTheseusKernels } = require('./test-kernel-parity.cjs');
const { verifyTheseusTales } = require('./test-tale-parity.cjs');

const root = path.resolve(__dirname, '../..');
const filename = process.argv[2] || path.join(root, 'theseus.n32');
const cart = fs.readFileSync(filename);
const expected = fs.readFileSync(filename + '.sha256', 'utf8');
const monitor = fs.readFileSync(process.argv[3] || path.join(__dirname, 'system/monitor.rom'));

async function main() {
  const altered = Buffer.from(cart);
  altered[altered.length - 1] ^= 1;
  await assert.rejects(verifyTheseusN32Cartridge(altered, expected), /SHA-256/);
  const approvedDevCart = await verifyTheseusN32Cartridge(cart, expected);
  let pad = 0;
  const devices = {
    read: offset => offset === 0x108 ? pad : undefined,
    write: offset => offset === 0x100 || offset === 0x104
  };
  assert.throws(() => new TheseusN32Runtime({ cart: altered, monitor, devices, approvedDevCart }),
    /requires an approved/);

  function boot() {
    const runtime = new TheseusN32Runtime({ cart, monitor, devices, approvedDevCart });
    for (let frame = 0; frame < 72; frame++) assert.equal(runtime.boot(), false);
    assert.equal(runtime.boot(), true);
    assert.deepEqual(runtime.event, { type: 'mount', frame: 72, input: 0 });
    assert.deepEqual(runtime.serviceCounts, { mount: 1, frame: 0, result: 0, complete: 0, inputEdges: 0 });
    assert.equal(runtime.machine.battery.length, 0x80000);
    assert(runtime.assets.has('machine/n32/scene.js'));
    assert(!runtime.assets.has('machine/tale-firmware.js'));
    assert.equal(runtime.machine.write(0x08000000, 4, 0), false);
    return runtime;
  }

  const runtime = boot();
  assert.equal(runtime.endFrame().overruns, 0);
  pad = 0x4205;
  assert.deepEqual(runtime.beginFrame(0x5078), { type: 'frame', frame: 73, input: 0x4205 });
  pad = 0;
  let commands = 0;
  const kernels = verifyTheseusKernels((op, args) => {
    if (runtime.remainingCycles < 4096) {
      assert.equal(runtime.endFrame().overruns, 0);
      runtime.beginFrame();
    }
    commands++;
    return runtime.command(op, args);
  });
  assert.equal(runtime.serviceCounts.result, commands);
  assert.equal(runtime.endFrame().overruns, 0);
  assert.throws(() => runtime.command(2, [0]), /open frame/);

  const input = boot();
  const tokens = Array.from({ length: 50 }, (_, i) => [0x80100001, 0x80100001, 0x00100000][i % 3]);
  const queue = tokens.slice();
  const delivered = [];
  const deliver = token => {
    delivered.push(token);
    assert.equal(typeof input.command(2, [token]), 'number');
  };
  assert.equal(input.inputEdges(queue, deliver), 48);
  assert.equal(input.inputEdges(queue, deliver), 0);
  assert.deepEqual(queue, tokens.slice(48));
  assert.equal(input.serviceCounts.inputEdges, 4);
  assert.equal(input.endFrame().overruns, 0);
  input.beginFrame();
  assert.equal(input.inputEdges(queue, deliver), 2);
  assert.deepEqual(delivered, tokens);
  assert.deepEqual(queue, []);
  assert.equal(input.serviceCounts.inputEdges, 5);
  assert.equal(input.endFrame().overruns, 0);

  const tales = boot();
  const taleStats = verifyTheseusTales(tales);
  assert.equal(tales.endFrame().overruns, 0);

  const overrun = boot();
  overrun.machine.runCycles(overrun.remainingCycles + 1);
  assert.equal(overrun.machine.overruns, 1);
  assert.throws(() => overrun.endFrame(), /N32 fault/);
  console.log({ kernels, taleStats, services: runtime.serviceCounts });
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
