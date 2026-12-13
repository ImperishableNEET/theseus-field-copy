'use strict';

/** @param {(op: number, args: number[]) => number} invoke */
function createTheseusKernels(invoke) {
  // Keep operation numbers in sync with kernels.c.
  const ops = {
    accelerate: 1, random: 2,
    walkSeed: 3, walkTurn: 4, walkPace: 5, walkProbe: 6, walkAccept: 7,
    solidBox: 8, solidEllipse: 9, actorBox: 10, actorCircle: 11,
    gateSeed: 12, walkStride: 13, gateCommand: 14, gateStep: 15, gateBlocks: 16
  };
  const speedUnit = 2 ** 24, strideUnit = 2 ** 25, positionUnit = 2 ** 19;
  const headingUnit = 2 ** 16, gapUnit = 2 ** 18, circleUnit = 2 ** 15;
  /** @param {number} value @param {number} unit */
  const quantize = (value, unit) => Math.round(value * unit) >>> 0;

  return {
    /** @param {number} old @param {number} goal @param {number} dt */
    accelerate(old, goal, dt) {
      const target = quantize(goal, speedUnit);
      const speed = invoke(ops.accelerate, [quantize(old, speedUnit), target, quantize(dt, speedUnit)]) >>> 0;
      return speed === target ? goal : speed / speedUnit;
    },
    /** @param {number} seed */
    random(seed) {
      return invoke(ops.random, [seed >>> 0]) >>> 0;
    },
    /** @param {string} operation @param {...(number|boolean)} args */
    headgate(operation, ...args) {
      switch (operation) {
        case 'seed':
          return (invoke(ops.gateSeed, [Number(args[0]) >>> 0]) >>> 0) / speedUnit;
        case 'command':
          return invoke(ops.gateCommand, [Number(args[0]) >>> 0, Number(args[1]) >>> 0]) | 0;
        case 'step':
          return (invoke(ops.gateStep, [quantize(Number(args[0]), speedUnit), Number(args[1]) >>> 0]) >>> 0) / speedUnit;
        case 'blocks':
          return !!invoke(ops.gateBlocks, [
            ...args.slice(0, 4).map(value => quantize(Number(value), gapUnit)),
            Number(args[4]) >>> 0
          ]);
        default:
          throw new RangeError('Unknown headgate operation ' + operation);
      }
    },
    /** @param {string} operation @param {...(number|boolean)} args */
    walk(operation, ...args) {
      switch (operation) {
        case 'seed': {
          const [x, z, yaw, speed] = args.map(Number);
          invoke(ops.walkSeed, [
            quantize(x, positionUnit), quantize(z, positionUnit),
            quantize(yaw, headingUnit), quantize(speed, speedUnit)
          ]);
          return;
        }
        case 'turn': {
          const [turn, limit] = args.map(Number);
          const heading = invoke(ops.walkTurn, [
            quantize(Math.abs(turn), headingUnit), quantize(limit, headingUnit), turn < 0 ? 1 : 0
          ]);
          return (heading | 0) / headingUnit;
        }
        case 'pace': {
          const [goal, tractionTime, dt] = args.map(Number);
          const rollingOut = args[3] ? 1 : 0;
          const speed = invoke(ops.walkPace, [
            quantize(goal, speedUnit), quantize(rollingOut ? dt : tractionTime, speedUnit),
            quantize(dt, speedUnit), rollingOut
          ]) >>> 0;
          return [speed / speedUnit, (invoke(ops.walkStride, []) >>> 0) / strideUnit];
        }
        case 'probe':
          return (invoke(ops.walkProbe, [Number(args[0]) >>> 0, quantize(Number(args[1]), positionUnit)]) | 0) / positionUnit;
        case 'accept':
          return (invoke(ops.walkAccept, [Number(args[0]) >>> 0]) | 0) / positionUnit;
        case 'solidBox':
        case 'actorBox':
          return !!invoke(ops[operation], args.map(value => quantize(Number(value), gapUnit)));
        case 'solidEllipse':
        case 'actorCircle':
          return !!invoke(ops[operation], args.map(value => quantize(Number(value), circleUnit)));
        default:
          throw new RangeError('Unknown walk operation ' + operation);
      }
    }
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createTheseusKernels };
if (typeof window !== 'undefined') window.createTheseusKernels = createTheseusKernels;
