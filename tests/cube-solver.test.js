import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KPattern } from 'cubing/kpuzzle';
import { puzzles } from 'cubing/puzzles';
import { EVENTS } from '../shared/domain.js';
import {
  createStickers,
  cubeStickers,
  CubeInputError,
  readCube,
  solveCube,
} from '../shared/cube-solver.ts';
import {
  colorCodes,
  cubeColors,
  pyraminxColors,
  sideEventPositions,
} from './fixtures/solver-positions.js';

const model = await puzzles['3x3x3'].kpuzzle();
const solved = model.defaultPattern();
const full = () => cubeStickers(solved);

// These nets are read face-on from the same unmoving grip, with white up and green front.
const codes = { w: 'white', y: 'yellow', r: 'red', o: 'orange', b: 'blue', g: 'green' };
const fixtures = {
  R: {
    U: 'wwgwwgwwg',
    L: 'ooooooooo',
    F: 'ggyggyggy',
    R: 'rrrrrrrrr',
    B: 'wbbwbbwbb',
    D: 'yybyybyyb',
  },
  F: {
    U: 'wwwwwwooo',
    L: 'ooyooyooy',
    F: 'ggggggggg',
    R: 'wrrwrrwrr',
    B: 'bbbbbbbbb',
    D: 'rrryyyyyy',
  },
};

test('sticker positions and face orientation agree with the physical nets for R and F', async () => {
  for (const [turn, net] of Object.entries(fixtures)) {
    const stickers = Object.fromEntries(
      Object.entries(net).map(([face, values]) => [face, [...values].map((color) => codes[color])]),
    );
    const pattern = solved.applyMove(turn);
    assert.deepEqual(cubeStickers(pattern), stickers);
    assert.ok((await readCube(stickers)).pattern.isIdentical(pattern));
  }
});

test('a complete solved board can use another grip without moving the centers', async () => {
  const centers = { U: 'yellow', L: 'red', F: 'green', R: 'orange', B: 'blue', D: 'white' };
  const stickers = cubeStickers(solved, centers);
  assert.deepEqual(await solveCube(stickers), { moves: [], states: [stickers] });
});

test('incomplete boards, repeated centers, and wrong color counts get separate errors', async () => {
  await assert.rejects(readCube(createStickers()), CubeInputError);
  const badCenters = full();
  badCenters.U[4] = 'yellow';
  await assert.rejects(readCube(badCenters), /Cada centro/);
  const badCount = full();
  badCount.U[0] = 'yellow';
  await assert.rejects(readCube(badCount), /nueve veces/);
});

test('bad, duplicate, and mirrored pieces are rejected with all six color counts correct', async () => {
  const invalid = full();
  [invalid.F[1], invalid.D[1]] = [invalid.D[1], invalid.F[1]];
  await assert.rejects(readCube(invalid), /colores de la arista/);
  const duplicate = full();
  [duplicate.F[1], duplicate.R[7]] = [duplicate.R[7], duplicate.F[1]];
  await assert.rejects(readCube(duplicate), /mismos colores que otra pieza/);
  const mirrored = full();
  [mirrored.R[0], mirrored.F[2]] = [mirrored.F[2], mirrored.R[0]];
  await assert.rejects(readCube(mirrored), /orden de los colores de la esquina/);
});

test('the 3×3 orientation and permutation invariants reject unreachable positions', async () => {
  const flipped = full();
  [flipped.U[7], flipped.F[1]] = [flipped.F[1], flipped.U[7]];
  await assert.rejects(solveCube(flipped), /aristas volteadas/);
  const twisted = full();
  [twisted.U[8], twisted.R[0], twisted.F[2]] = [twisted.F[2], twisted.U[8], twisted.R[0]];
  await assert.rejects(solveCube(twisted), /giro de las esquinas/);
  const swapped = full();
  [swapped.F[1], swapped.R[1]] = [swapped.R[1], swapped.F[1]];
  await assert.rejects(solveCube(swapped), /posición de las piezas/);
});

test('the solver returns the intermediate states and solves a mixed position in its entered grip', async () => {
  const centers = { U: 'yellow', L: 'red', F: 'green', R: 'orange', B: 'blue', D: 'white' };
  const scrambled = solved.applyAlg("R2 U' L2 B2 U F D' R B' L U2 F'");
  const stickers = cubeStickers(scrambled, centers);
  const { moves, states } = await solveCube(stickers);
  assert.ok(moves.length > 0);
  assert.strictEqual(states[0], stickers);
  assert.equal(states.length, moves.length + 1);
  let pattern = scrambled;
  for (const [i, move] of moves.entries()) {
    pattern = pattern.applyMove(move);
    assert.ok((await readCube(states[i + 1])).pattern.isIdentical(pattern));
  }
  assert.deepEqual(states.at(-1), cubeStickers(solved, centers));
});

for (const { event, name, setup, colors, faces } of sideEventPositions) {
  test(`${name} renders and solves the expected physical sticker position`, async () => {
    const model = await puzzles[EVENTS[event].puzzle].kpuzzle();
    let physical = model.defaultPattern().applyAlg(setup);
    const entered = {
      ...createStickers(event),
      ...Object.fromEntries(
        Object.entries(faces).map(([face, values]) => [
          face,
          [...values].map((color) => colorCodes[color]),
        ]),
      ),
    };
    assert.deepEqual(cubeStickers(physical, colors, event), entered);

    const result = await solveCube(entered, event);
    assert.ok(result.moves.length > 0);
    for (const [i, move] of result.moves.entries()) {
      physical = physical.applyMove(move);
      assert.deepEqual(result.states[i + 1], cubeStickers(physical, colors, event));
    }
    if (event === 'pyram') assert.ok(result.moves.some((move) => move.quantum.family === 'r'));
    for (const face of Object.keys(faces))
      assert.equal(new Set(result.states.at(-1)[face]).size, 1);
  });
}

test('solved and scrambled positions work from rotated grips and alternate color arrangements', async () => {
  for (const [event, colors, rotation, algorithm] of [
    [
      '222',
      { U: 'yellow', F: 'red', R: 'blue', B: 'orange', L: 'green', D: 'white' },
      "x y'",
      "R U R' U2 F L2 B'",
    ],
    ['pyram', { L: 'yellow', F: 'white', R: 'orange', D: 'blue' }, 'Rv Uv', "L R' B U L' r b'"],
    ['skewb', cubeColors, "y z'", "R' U B R L' U' B' L"],
  ]) {
    const solved = (await puzzles[EVENTS[event].puzzle].kpuzzle())
      .defaultPattern()
      .applyAlg(rotation);
    const solvedBoard = cubeStickers(solved, colors, event);
    assert.deepEqual(await solveCube(solvedBoard, event), { moves: [], states: [solvedBoard] });
    const mixed = solved.applyAlg(algorithm);
    const board = cubeStickers(mixed, colors, event);
    const result = await solveCube(board, event);
    const final = mixed.applyAlg(result.moves.join(' '));
    assert.deepEqual(result.states.at(-1), cubeStickers(final, colors, event));
    assert.ok(Object.values(result.states.at(-1)).every((values) => new Set(values).size <= 1));
  }
});

test('2×2 rejects a lone twisted corner', async () => {
  const model = await puzzles['2x2x2'].kpuzzle();
  const data = structuredClone(model.defaultPattern().patternData);
  data.CORNERS.orientation[1] = 1;
  const entered = cubeStickers(new KPattern(model, data), cubeColors, '222');
  await assert.rejects(solveCube(entered, '222'), /giro de las esquinas/);
});

test('Pyraminx rejects mismatched tips, a flipped edge and an odd edge permutation', async () => {
  const model = await puzzles.pyraminx.kpuzzle();
  const board = (data) => cubeStickers(new KPattern(model, data), pyraminxColors, 'pyram');
  const tips = structuredClone(model.defaultPattern().patternData);
  tips.CORNERS2.pieces = [1, 0, 2, 3];
  await assert.rejects(solveCube(board(tips), 'pyram'), /punta coincidan con los de su eje/);
  const edges = structuredClone(model.defaultPattern().patternData);
  edges.EDGES.orientation[0] = 1;
  await assert.rejects(solveCube(board(edges), 'pyram'), /aristas volteadas/);
  edges.EDGES.orientation[0] = 0;
  [edges.EDGES.pieces[0], edges.EDGES.pieces[1]] = [1, 0];
  await assert.rejects(solveCube(board(edges), 'pyram'), /posición de las piezas/);
});

test('Skewb rejects an unreachable corner and center combination even with valid individual pieces', async () => {
  const model = await puzzles.skewb.kpuzzle();
  const data = structuredClone(model.defaultPattern().patternData);
  data.CORNERS.orientation[1] = 1;
  const entered = cubeStickers(new KPattern(model, data), cubeColors, 'skewb');
  await assert.rejects(solveCube(entered, 'skewb'), /combinación de centros y esquinas/);
});
