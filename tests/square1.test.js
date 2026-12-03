import assert from 'node:assert/strict';
import { test } from 'node:test';
import { puzzles } from 'cubing/puzzles';
import { solveSquare1, square1Layer } from '../shared/square1.ts';

const model = await puzzles.square1.kpuzzle();
const solved = model.defaultPattern();
const cornerStarts = new Set([0, 3, 6, 9, 13, 16, 19, 22]);
const boundaries = [
  [5, 6],
  [11, 0],
  [17, 18],
  [23, 12],
];

function state(pattern) {
  return {
    wedges: pattern.patternData.WEDGES.pieces,
    flipped: pattern.patternData.EQUATOR.orientation[1] !== 0,
  };
}

function assertSliceIsLegal(pattern) {
  const { wedges } = state(pattern);
  for (const [left, right] of boundaries) {
    assert.ok(
      !cornerStarts.has(wedges[left]) || wedges[left] + 1 !== wedges[right],
      'A slice must not separate the two wedges of a corner',
    );
  }
}

test('Square-1 piece entry represents a shape change, turned layers and a flipped middle', async () => {
  const input = {
    wedges: [
      ...square1Layer([10, 0, 1, 2, 3, 15, 8, 9], 1),
      ...square1Layer([5, 6, 7, 11, 12, 13, 14, 4], 1),
    ],
    flipped: true,
  };
  assert.deepEqual(input, state(solved.applyAlg('(0, 2) / (2, -1)')));
  const result = await solveSquare1(input);
  assert.deepEqual(result.states.at(-1), state(solved));
});

test('Square-1 handles the solved state and a single turn away from the slice', async () => {
  const input = state(solved);
  assert.deepEqual(await solveSquare1(input), { moves: [], states: [input] });
  const rotated = state(solved.applyAlg('(0, 1)'));
  const result = await solveSquare1(rotated);
  assert.deepEqual(result.moves.map(String), ['(0, -1)']);
});

test('Square-1 solutions replay every cut legally and restore both layers and the middle', async () => {
  for (const scramble of [
    '/',
    '(0, 2) / (2, -1)',
    '(3, -4) / (0, 3) / (-5, -5) / (5, 2) / (0, 3) / (-3, 0) / (-2, -3) / (3, 0) / (0, 3) /',
    '(-3, -4) / (3, 0) / (-5, -2) / (-4, 5) / (0, -3) / (3, 0) / (0, -2) / (-3, 0) / (-2, -1) / (-4, 3) / (-2, 0) / (-4, 0) / (-2, 0) / (-2, 0)',
  ]) {
    let pattern = solved.applyAlg(scramble);
    const result = await solveSquare1(state(pattern));
    for (const [index, node] of result.moves.entries()) {
      const move = node.toString();
      if (move === '/') assertSliceIsLegal(pattern);
      pattern = pattern.applyAlg(move);
      assert.deepEqual(result.states[index + 1], state(pattern));
    }
    assert.ok(pattern.isIdentical(solved), scramble);
  }
});

test('Square-1 rejects missing pieces and separated corner wedges', async () => {
  const empty = { wedges: new Array(24).fill(null), flipped: false };
  await assert.rejects(solveSquare1(empty), /Coloca las 16 piezas/);

  const split = { wedges: state(solved).wedges.slice(), flipped: false };
  [split.wedges[0], split.wedges[1]] = [split.wedges[1], split.wedges[0]];
  await assert.rejects(solveSquare1(split), /Revisa las esquinas/);
});
