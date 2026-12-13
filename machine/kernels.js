'use strict';

// Small linked routines in the cartridge's native instruction stream.
// Registers carry arguments and results. Routines halt to return to the monitor.
const FieldKernels = (() => {
  const assemble = typeof module !== 'undefined' && module.exports ?
    require('./assembler.js').createFieldAssembler : createFieldAssembler;
  const { op, label, ldi, branch, labels, finish } = assemble();
  // Q8.24 represents speeds, frame time, and the resulting speed increment.
  // The game's maximum 10 units/s and 50ms timestep keep all products and
  // signed differences within 32 bits.
  const fraction = 24, unit = 2 ** fraction;
  label('accelerate');
  ldi(3, 31);
  op(3, 4, 1, 0);                     // signed distance to target
  op(8, 5, 4, 3);
  branch('brake', 5);
  ldi(5, 5); ldi(6, fraction); op(7, 5, 5, 6);
  op(3, 5, 0, 5); op(8, 5, 5, 3);    // old speed below 5?
  ldi(6, 40); branch('advance', 5);
  ldi(6, 27);
  label('advance');
  op(15, 7, 2, 6);
  op(3, 5, 4, 7); op(8, 5, 5, 3);
  branch('arrive', 5);
  op(2, 0, 0, 7); branch('speedDone');
  label('brake');
  branch('brakeRate', 8);
  ldi(6, 80);
  label('brakeRate');
  op(15, 7, 2, 6);
  op(3, 4, 0, 1);                    // remaining braking distance in speed units
  op(3, 5, 4, 7); op(8, 5, 5, 3);
  branch('arrive', 5);
  op(3, 0, 0, 7); branch('speedDone');
  label('arrive');
  op(5, 0, 1, 1);                   // copy goal
  label('speedDone');
  branch('walkStride', 9);
  op(0);

  label('random');
  ldi(3, 16);
  function constant32(reg, n) {
    ldi(reg, n >>> 16); op(7, reg, reg, 3);
    ldi(4, n & 0xffff); op(5, reg, reg, 4);
  }
  constant32(1, 1664525); constant32(2, 1013904223);
  op(15, 0, 0, 1); op(2, 0, 0, 2); op(0);

  // Persistent walk state at 0x100. X and Z are signed Q13.19 and absolute
  // yaw is signed Q16.16. Pace is Q8.24. The fifth word holds the
  // pending candidate until terrain and nearby collision shapes are cleared.
  // The sixth word latches a collision until the next probe.
  const walkBase = 0x100, positionUnit = 2 ** 19, headingUnit = 2 ** 16;
  label('walkSeed');
  ldi(10, walkBase);
  op(10, 0, 10, 0); op(10, 1, 10, 4); op(10, 2, 10, 8); op(10, 3, 10, 12); op(0);

  label('walkTurn');
  // Compare positive magnitudes, apply the supplied turn direction after clamping.
  ldi(10, walkBase); ldi(3, 31);
  op(3, 4, 1, 0); op(8, 4, 4, 3);
  branch('walkTurnLimit', 4); branch('walkTurnApply');
  label('walkTurnLimit');
  op(5, 0, 1, 1);
  label('walkTurnApply');
  op(9, 4, 10, 8);
  branch('walkTurnLeft', 2);
  op(2, 0, 4, 0); branch('walkTurnDone');
  label('walkTurnLeft');
  op(3, 0, 4, 0);
  label('walkTurnDone');
  op(10, 0, 10, 8); op(0);

  label('walkPace');
  ldi(10, walkBase); ldi(9, 1);
  op(9, 0, 10, 12); op(5, 11, 0, 0);
  branch('walkRollBrake', 8);
  branch('accelerate');
  label('walkRollBrake');
  ldi(6, 22); branch('brake');
  label('walkStride');
  op(10, 0, 10, 12);
  // Compute the trapezoid distance. Split Q24 dt into 12-bit limbs
  // to keep the products in one register. Output stride has 25 fraction bits.
  op(2, 11, 11, 0);
  ldi(3, 10); op(8, 11, 11, 3);
  ldi(3, 12); ldi(4, 4095);
  op(4, 4, 12, 4); op(8, 12, 12, 3);
  op(15, 12, 12, 11); op(15, 4, 4, 11);
  ldi(3, 2); op(8, 12, 12, 3);
  ldi(3, 14); op(8, 4, 4, 3);
  op(2, 1, 12, 4); op(0);

  label('walkProbe');
  branch('walkStartProbe');
  // Retain the two entry addresses shared with the earlier walking ROM.
  label('walkRetainPosition');
  op(2, 1, 10, 1); op(9, 0, 1, 0); op(0);
  op(0); op(0);
  label('walkAccept');
  ldi(10, walkBase);
  op(9, 2, 10, 20); branch('walkRetainPosition', 2);
  op(2, 1, 10, 1); op(9, 0, 10, 16); op(10, 0, 1, 0); op(0);

  label('walkStartProbe');
  ldi(10, walkBase);
  ldi(3, 0); op(10, 3, 10, 20);
  op(2, 1, 10, 1); op(9, 2, 1, 0);
  op(2, 0, 0, 2); op(10, 0, 10, 16); op(0);

  // Inputs to box tests are absolute projections on the two local axes.
  // Signed gap comparisons use 18 fractional bits. Curved shapes use normalized
  // Q2.15 coordinates and square only points inside the unit bounding box.
  const gapUnit = 2 ** 18, circleUnit = 2 ** 15;
  label('walkSolidBox');
  ldi(10, 31);
  op(3, 4, 0, 2); op(8, 4, 4, 10);
  op(3, 5, 1, 3); op(8, 5, 5, 10);
  op(4, 4, 4, 5); branch('walkBlocked', 4);
  branch('walkClear');

  label('walkSolidEllipse');
  branch('walkUnitCircle');
  label('walkActorCircle');
  // An already-overlapping actor can be left by increasing center distance.
  // Since the step is on one world axis, compare just that axis's magnitudes.
  ldi(10, 31);
  op(3, 4, 2, 3); op(8, 4, 4, 10);
  branch('walkClear', 4);
  label('walkUnitCircle');
  ldi(10, 31); ldi(11, circleUnit);
  op(3, 4, 0, 11); op(8, 4, 4, 10);
  op(3, 5, 1, 11); op(8, 5, 5, 10);
  op(4, 4, 4, 5); branch('walkCircleDistance', 4);
  branch('walkClear');
  label('walkCircleDistance');
  op(15, 4, 0, 0); op(15, 5, 1, 1); op(2, 4, 4, 5);
  op(15, 5, 11, 11); op(3, 4, 4, 5); op(8, 4, 4, 10);
  branch('walkBlocked', 4);
  branch('walkClear');

  label('walkActorBox');
  ldi(10, 31);
  // Next and current signed gaps from the edge of the oriented footprint.
  op(3, 0, 0, 4); op(3, 1, 1, 5);
  op(3, 2, 2, 4); op(3, 3, 3, 5);
  op(3, 11, 0, 1); op(8, 11, 11, 10);
  branch('walkActorNextLong', 11); branch('walkActorNextGap');
  label('walkActorNextLong');
  op(5, 0, 1, 1);
  label('walkActorNextGap');
  op(3, 11, 0, 6); op(8, 11, 11, 10);
  branch('walkActorInside', 11); branch('walkClear');
  label('walkActorInside');
  op(3, 11, 2, 3); op(8, 11, 11, 10);
  branch('walkActorCurrentLong', 11); branch('walkActorCurrentGap');
  label('walkActorCurrentLong');
  op(5, 2, 3, 3);
  label('walkActorCurrentGap');
  op(3, 11, 2, 0); op(8, 12, 11, 10);
  branch('walkClear', 12); branch('walkBlocked', 11);
  // Equal gaps only permit motion away from the center inside the footprint.
  op(8, 11, 2, 10); branch('walkActorCenterGap', 11);
  branch('walkBlocked');
  label('walkActorCenterGap');
  op(3, 11, 7, 8); op(8, 11, 11, 10);
  branch('walkClear', 11);
  label('walkBlocked');
  ldi(10, walkBase); ldi(4, 1); op(10, 4, 10, 20);
  ldi(0, 0); op(0);
  label('walkClear');
  ldi(0, 1); op(0);

  // Headgate RAM holds the requested draw flag and current Q8.24 lift.
  const headgateBase = 0x120;
  const loadGate = () => ldi(10, headgateBase);
  const clearance = (reg, temp) => {
    ldi(reg, 7); ldi(temp, 21); op(7, reg, reg, temp); // 7/8 lift
  };
  label('headgateSeed');
  loadGate(); ldi(3, fraction);
  op(10, 0, 10, 0); op(7, 0, 0, 3); op(10, 0, 10, 4); op(0);

  // Return -1 missing crank, 0 pose unavailable, 1 fill, or 2 draw.
  label('headgateCommand');
  branch('headgateCrankHeld', 0);
  ldi(0, 0); ldi(1, 1); op(3, 0, 0, 1); op(0);
  label('headgateCrankHeld');
  branch('headgateToggle', 1);
  ldi(0, 0); op(0);
  label('headgateToggle');
  loadGate(); ldi(1, 1); op(9, 0, 10, 0);
  op(6, 0, 0, 1); op(10, 0, 10, 0); op(2, 0, 0, 1); op(0);

  label('headgateStep');
  loadGate(); ldi(3, 31); op(9, 4, 10, 4); op(9, 5, 10, 0);
  // Multiply Q8.24 time by the Q0.16 winding rate in two 12-bit limbs.
  ldi(6, 12); ldi(7, 4095); ldi(8, 55706);
  op(4, 7, 0, 7); op(8, 0, 0, 6);
  op(15, 7, 7, 8); op(15, 0, 0, 8); op(8, 7, 7, 6);
  op(2, 0, 0, 7); ldi(6, 4); op(8, 0, 0, 6);
  branch('headgateRaise', 5);
  op(3, 0, 4, 0);
  // If already traversable, hold at walking clearance while occupied.
  branch('headgateOccupied', 1);
  label('headgateClose');
  op(8, 6, 0, 3); branch('headgateClamp', 6); branch('headgateMotionDone');
  label('headgateOccupied');
  clearance(5, 6);
  op(3, 6, 4, 5); op(8, 6, 6, 3); branch('headgateBelowClearance', 6);
  op(3, 6, 0, 5); op(8, 6, 6, 3); branch('headgateClamp', 6);
  branch('headgateMotionDone');
  label('headgateBelowClearance');
  ldi(5, 0); branch('headgateClose');
  label('headgateRaise');
  op(2, 0, 4, 0); ldi(5, 1); ldi(6, fraction); op(7, 5, 5, 6);
  op(3, 6, 5, 0); op(8, 6, 6, 3); branch('headgateClamp', 6);
  branch('headgateMotionDone');
  label('headgateClamp');
  op(5, 0, 5, 5);
  label('headgateMotionDone');
  op(10, 0, 10, 4); op(0);

  // Absolute local projections and padded extents are Q14.18.
  // A footprint-only query ignores lift for closure occupancy checks.
  label('headgateBlocks');
  ldi(11, 31); branch('headgateFootprint', 4);
  loadGate(); op(9, 5, 10, 4); clearance(6, 7);
  op(3, 5, 5, 6); op(8, 5, 5, 11); branch('headgateFootprint', 5);
  ldi(0, 0); op(0);
  label('headgateFootprint');
  op(3, 0, 0, 2); op(8, 0, 0, 11);
  op(3, 1, 1, 3); op(8, 1, 1, 11);
  op(4, 0, 0, 1); op(0);

  const accelerateEntry = labels.get('accelerate'), randomEntry = labels.get('random');
  function call(cpu, entry) {
    cpu.pc = entry;
    cpu.halted = false;
    if (cpu.run(48) !== 'halt') throw new Error('Cartridge kernel did not return');
    return cpu.r[0];
  }
  return {
    program: finish(),
    accelerate(cpu, old, goal, dt) {
      cpu.r[0] = Math.round(old * unit);
      cpu.r[1] = Math.round(goal * unit);
      cpu.r[2] = Math.round(dt * unit);
      cpu.r[8] = cpu.r[9] = 0;
      const speed = call(cpu, accelerateEntry);
      // Restore exact host endpoints such as guard speed 2.2.
      return speed === cpu.r[1] ? goal : speed / unit;
    },
    random(cpu, seed) {
      cpu.r[0] = seed;
      // The original two-service ROM has a shorter acceleration routine.
      return call(cpu, cpu.program.length === 160 ? 28 : randomEntry);
    },
    headgate(cpu, operation, ...args) {
      const entry = labels.get('headgate' + operation[0].toUpperCase() + operation.slice(1));
      switch (operation) {
        case 'seed':
          cpu.r[0] = Number(args[0]);
          return call(cpu, entry) / unit;
        case 'command':
          cpu.r[0] = Number(args[0]);
          cpu.r[1] = Number(args[1]);
          return call(cpu, entry) | 0;
        case 'step':
          cpu.r[0] = Math.round(args[0] * unit);
          cpu.r[1] = Number(args[1]);
          return call(cpu, entry) / unit;
        case 'blocks':
          for (let i = 0; i < 4; i++) cpu.r[i] = Math.round(args[i] * gapUnit);
          cpu.r[4] = Number(args[4]);
          return !!call(cpu, entry);
        default:
          throw new RangeError('Unknown headgate operation ' + operation);
      }
    },
    walk(cpu, operation, ...args) {
      const entry = labels.get('walk' + operation[0].toUpperCase() + operation.slice(1));
      switch (operation) {
        case 'seed': {
          const [x, z, yaw, speed] = args;
          cpu.r[0] = Math.round(x * positionUnit);
          cpu.r[1] = Math.round(z * positionUnit);
          cpu.r[2] = Math.round(yaw * headingUnit);
          cpu.r[3] = Math.round(speed * unit);
          call(cpu, entry);
          return;
        }
        case 'turn': {
          const [turn, limit] = args;
          cpu.r[0] = Math.round(Math.abs(turn) * headingUnit);
          cpu.r[1] = Math.round(limit * headingUnit);
          cpu.r[2] = turn < 0 ? 1 : 0;
          return (call(cpu, entry) | 0) / headingUnit;
        }
        case 'pace': {
          const [goal, tractionTime, dt, rollingOut] = args;
          cpu.r[1] = Math.round(goal * unit);
          cpu.r[2] = Math.round((rollingOut ? dt : tractionTime) * unit);
          cpu.r[8] = rollingOut ? 1 : 0;
          cpu.r[12] = Math.round(dt * unit);
          const speed = call(cpu, entry);
          return [speed / unit, cpu.r[1] / (2 ** 25)];
        }
        case 'probe':
          cpu.r[0] = Math.round(args[1] * positionUnit);
          cpu.r[1] = args[0] * 4;
          return (call(cpu, entry) | 0) / positionUnit;
        case 'accept':
          cpu.r[1] = args[0] * 4;
          return (call(cpu, entry) | 0) / positionUnit;
        case 'solidBox':
        case 'actorBox':
          for (let i = 0; i < args.length; i++) cpu.r[i] = Math.round(args[i] * gapUnit);
          return !!call(cpu, entry);
        case 'solidEllipse':
        case 'actorCircle':
          for (let i = 0; i < args.length; i++) cpu.r[i] = Math.round(args[i] * circleUnit);
          return !!call(cpu, entry);
        default:
          throw new RangeError('Unknown walk operation ' + operation);
      }
    }
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { FieldKernels };
if (typeof window !== 'undefined') window.FieldKernels = FieldKernels;
