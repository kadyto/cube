import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Alg } from 'cubing/alg';
import { puzzles } from 'cubing/puzzles';
import { caseGroups, caseGroupsByEvent, getCasePreparation } from '../shared/case-practice.js';
import {
  cubeFrames,
  cubeMoveNames,
  cubeTurn,
  goalReached,
  moveForTurn,
  prepareAlgorithm,
  rotate,
  stickerIndex,
  virtualStickers,
} from '../shared/virtual-cube.ts';

const solved = (await puzzles['3x3x3'].kpuzzle()).defaultPattern();
const faces = Object.keys(cubeFrames);

test('virtual exercise prepares custom notation by inversion and validates input', () => {
  const setup = prepareAlgorithm(solved, '(R U R′ U′)2 M E S r Fw2 y');
  assert.ok(setup.pattern.applyAlg(new Alg(setup.algorithm)).isIdentical(solved));
  assert.throws(() => prepareAlgorithm(solved, 'R Q'), /notación/);
  assert.throws(() => prepareAlgorithm(solved, ''), /Escribe un algoritmo/);
  assert.throws(() => prepareAlgorithm(solved, 'x R R′'), /cambie la posición/);
});

test('the 119 Cube cases start unfinished and meet their goal with the published algorithm', () => {
  let count = 0;
  for (const group of caseGroupsByEvent['333']) {
    const goal = group === 'pll' ? 'solve' : group;
    for (const entry of caseGroups[group]) {
      const start = solved.applyMove('z2').applyAlg(getCasePreparation(entry));
      assert.equal(goalReached(start, goal), false, entry.id);
      assert.equal(goalReached(start.applyAlg(entry.algorithm), goal), true, entry.id);
      count++;
    }
  }
  assert.equal(count, 119);
});

test('phase goals use the puzzle orientation and accept a still unsolved cube', () => {
  const base = solved.applyMove('z2');
  const oll = base.applyAlg(getCasePreparation(caseGroups.oll[0])).applyAlg("x z'");
  const pll = base.applyAlg(getCasePreparation(caseGroups.pll[0])).applyAlg("z x'");
  assert.ok(goalReached(oll, 'f2l'));
  assert.ok(!goalReached(oll, 'oll'));
  assert.ok(goalReached(pll, 'oll'));
  assert.ok(!goalReached(pll, 'solve'));
  assert.ok(goalReached(base.applyAlg('x y2'), 'solve'));
});

test('all animated slice directions settle on the sticker positions of the cubing.js model', () => {
  const scrambled = solved.applyAlg("R' F2 D U L' F U' M2 r x y z S' B L2 R");
  const before = virtualStickers(scrambled);
  for (const move of cubeMoveNames) {
    for (const inverse of [false, true]) {
      const turn = cubeTurn(move, inverse);
      const notation = `${move}${inverse ? "'" : ''}`;
      assert.equal(moveForTurn(turn), notation);
      const after = virtualStickers(scrambled.applyMove(notation));
      for (const face of faces) {
        const frame = cubeFrames[face];
        const normal = [0, 0, 0];
        normal[frame.axis] = frame.side;
        for (let index = 0; index < 9; index++) {
          let point = normal.map(
            (n, axis) =>
              n +
              frame.right[axis] * ((index % 3) - 1) +
              frame.down[axis] * (Math.floor(index / 3) - 1),
          );
          let destination = normal;
          if (point[turn.axis] === turn.layer) {
            const radians = (turn.direction * Math.PI) / 2;
            point = rotate(point, turn.axis, radians).map(Math.round);
            destination = rotate(normal, turn.axis, radians).map(Math.round);
          }
          const to = faces.find(
            (key) => destination[cubeFrames[key].axis] === cubeFrames[key].side,
          );
          assert.equal(before[face][index], after[to][stickerIndex(to, point)], notation);
        }
      }
    }
  }
});
