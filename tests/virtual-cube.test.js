import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Alg } from 'cubing/alg';
import { puzzles } from 'cubing/puzzles';
import { caseGroups, caseGroupsByEvent, getCasePreparation } from '../shared/case-practice.js';
import { EVENTS } from '../shared/domain.js';
import {
  goalReached,
  moveForTurn,
  prepareAlgorithm,
  rotate,
  virtualEvents,
  virtualMoveNames,
  virtualSolvedPattern,
  virtualStickers,
} from '../shared/virtual-cube.ts';
import { puzzleGeometry } from '../src/virtual-cube/puzzleGeometry.ts';

const solved = Object.fromEntries(
  await Promise.all(
    virtualEvents.map(async (event) => [
      event,
      virtualSolvedPattern(await puzzles[EVENTS[event].puzzle].kpuzzle(), event),
    ]),
  ),
);

test('virtual square cubes start yellow up, white down and green in front', () => {
  for (const event of ['333', '222']) {
    const board = virtualStickers(solved[event], event);
    for (const [face, color] of Object.entries({ U: 'yellow', D: 'white', F: 'green' })) {
      assert.deepEqual(board[face], Array(board[face].length).fill(color), `${event} ${face}`);
    }
  }
});

test('virtual exercise prepares custom notation by inversion and validates input', () => {
  for (const [event, input] of [
    ['333', '(R U R′ U′)2 M E S r Fw2 y'],
    ['222', "R U R' U2 x y z"],
    ['pyram', "R B L U' u l r b y"],
  ]) {
    const setup = prepareAlgorithm(solved[event], input, event);
    assert.ok(setup.pattern.applyAlg(new Alg(setup.algorithm)).isIdentical(solved[event]));
    assert.throws(() => prepareAlgorithm(solved[event], 'R Q', event), /notación/);
  }
  assert.throws(() => prepareAlgorithm(solved['222'], 'M', '222'), /notación/);
  assert.throws(() => prepareAlgorithm(solved['333'], ''), /Escribe un algoritmo/);
  assert.throws(() => prepareAlgorithm(solved['333'], 'x R R′'), /cambie la posición/);
  assert.throws(() => prepareAlgorithm(solved.pyram, 'y U U′', 'pyram'), /cambie la posición/);
});

test('all 342 virtual cases start unfinished and meet their goal with the published algorithm', () => {
  let count = 0;
  for (const event of virtualEvents) {
    for (const group of caseGroupsByEvent[event]) {
      const goal = group === 'f2l' || group === 'oll' ? group : 'solve';
      for (const entry of caseGroups[group]) {
        const start = solved[event].applyAlg(getCasePreparation(entry));
        assert.equal(goalReached(start, goal, event), false, entry.id);
        assert.equal(goalReached(start.applyAlg(entry.algorithm), goal, event), true, entry.id);
        count++;
      }
    }
  }
  assert.equal(count, 342);
});

test('phase goals use the puzzle orientation and accept a still unsolved cube', () => {
  const base = solved['333'];
  const oll = base.applyAlg(getCasePreparation(caseGroups.oll[0])).applyAlg("x z'");
  const pll = base.applyAlg(getCasePreparation(caseGroups.pll[0])).applyAlg("z x'");
  assert.ok(goalReached(oll, 'f2l'));
  assert.ok(!goalReached(oll, 'oll'));
  assert.ok(goalReached(pll, 'oll'));
  assert.ok(!goalReached(pll, 'solve'));
  assert.ok(goalReached(base.applyAlg('x y2'), 'solve'));
  assert.ok(goalReached(solved.pyram.applyMove('y'), 'solve', 'pyram'));
  assert.ok(!goalReached(solved.pyram.applyMove('u'), 'solve', 'pyram'));
});

for (const [event, sequence, total] of [
  ['333', "R' F2 D U L' F U' M2 r x y z S' B L2 R", 54],
  ['222', "R U F2 R' D2 F R", 24],
  ['pyram', "L' U B R' b r L u R B'", 36],
]) {
  test(`${event} animations land on the cubing.js facelets in both directions`, () => {
    const scrambled = solved[event].applyAlg(sequence);
    const before = virtualStickers(scrambled, event);
    const { angle, motions, surfaces } = puzzleGeometry[event];
    const tiles = surfaces.filter((surface) => surface.sticker);
    assert.equal(tiles.length, total);
    for (const name of virtualMoveNames[event]) {
      const motion = motions[name];
      for (const amount of [1, -1]) {
        const notation = moveForTurn({ name, amount });
        const after = virtualStickers(scrambled.applyMove(notation), event);
        for (const { sticker, position } of tiles) {
          const destination = motion.includes(position)
            ? rotate(sticker.center, motion.axis, angle * amount)
            : sticker.center;
          const target = tiles.find(
            ({ sticker: { center } }) =>
              Math.hypot(...center.map((value, i) => value - destination[i])) < 1e-6,
          )?.sticker;
          assert.ok(target, `${notation} at ${sticker.face}${sticker.index}`);
          assert.equal(
            before[sticker.face][sticker.index],
            after[target.face][target.index],
            notation,
          );
        }
      }
    }
  });
}
