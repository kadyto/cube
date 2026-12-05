import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KPattern } from 'cubing/kpuzzle';
import { randomScrambleForEvent } from 'cubing/scramble';
import { cubeColors, CubeInputError, permutationParity } from '../shared/cube-solver.ts';
import { expandedStickers, solveExpanded } from '../shared/expanded-solver.ts';
import { createExpandedStickers, loadSolverGeometry } from '../shared/solver-geometry.ts';

function preset(geometry) {
  if (geometry.event !== 'minx') return cubeColors;
  const board = createExpandedStickers(geometry);
  return Object.fromEntries(
    geometry.faces.map((face) => [face, board[face][geometry.drawings[face].center]]),
  );
}

async function checkReplay(geometry, pattern, scheme) {
  const input = expandedStickers(pattern, geometry, scheme);
  const { moves, states } = await solveExpanded(input, geometry);
  assert.strictEqual(states[0], input);
  assert.ok(moves.length > 0);
  let physical = pattern;
  for (const [step, move] of moves.entries()) {
    physical = physical.applyMove(move);
    assert.deepEqual(states[step + 1], expandedStickers(physical, geometry, scheme));
  }
  for (const face of geometry.faces) assert.equal(new Set(states.at(-1)[face]).size, 1);
  return moves;
}

for (const [event, size] of [
  ['444', 4],
  ['555', 5],
  ['666', 6],
]) {
  test(`${event} square facelets follow the physical inner slice and solve it in one turn`, async () => {
    const g = await loadSolverGeometry(event);
    await assert.rejects(solveExpanded(createExpandedStickers(g), g), CubeInputError);
    const changed = g.model.defaultPattern().applyMove('2R');
    const board = expandedStickers(changed, g, cubeColors);
    const replacement = { U: 'green', F: 'yellow', D: 'blue', B: 'white' };
    for (const face of g.faces) {
      assert.deepEqual(
        board[face],
        Array.from({ length: size ** 2 }, (_, i) =>
          i % size === (face === 'B' ? 1 : size - 2) && Object.hasOwn(replacement, face)
            ? replacement[face]
            : cubeColors[face],
        ),
      );
    }
    const moves = await checkReplay(g, changed, cubeColors);
    assert.equal(moves.length, 1);
  });

  test(
    `${event} replays complete solutions including odd wing parity and generated scrambles`,
    { timeout: 30000 },
    async () => {
      const g = await loadSolverGeometry(event);
      const start = g.model.defaultPattern();
      const parity = start.applyAlg("y F' 2R U2 R D B' L U");
      assert.equal(permutationParity(parity.patternData.EDGES.pieces), 1);
      const alternativeColors = {
        U: 'yellow',
        F: 'red',
        R: 'blue',
        B: 'orange',
        L: 'green',
        D: 'white',
      };
      await checkReplay(g, parity, alternativeColors);
      await checkReplay(g, start.applyAlg(await randomScrambleForEvent(event)), cubeColors);
    },
  );
}

test('6×6 handles the two wing parities independently and three-layer wide turns', async () => {
  const geometry = await loadSolverGeometry('666');
  const solved = geometry.model.defaultPattern();
  for (const [slice, parities] of [
    ['3R', [0, 1]],
    ['2R 3R', [1, 1]],
    ['2R2 3R2', [0, 0]],
  ]) {
    const pattern = solved.applyAlg(`y F' ${slice} U2 R D B' L U`);
    assert.deepEqual(
      ['EDGES', 'EDGES2'].map((orbit) => permutationParity(pattern.patternData[orbit].pieces)),
      parities,
    );
    await checkReplay(geometry, pattern, cubeColors);
  }
  const wide = await checkReplay(geometry, solved.applyMove('3Rw'), cubeColors);
  assert.equal(wide.length, 1);
});

test('large cubes reject duplicate wings and incorrect center orbit colors with valid overall counts', async () => {
  const g4 = await loadSolverGeometry('444');
  const g5 = await loadSolverGeometry('555');
  const g6 = await loadSolverGeometry('666');
  for (const [geometry, orbit] of [
    [g4, 'EDGES'],
    [g6, 'EDGES2'],
  ]) {
    const flip = structuredClone(geometry.model.defaultPattern().patternData);
    flip[orbit].orientation[0] = 1;
    await assert.rejects(
      solveExpanded(
        expandedStickers(new KPattern(geometry.model, flip), geometry, cubeColors),
        geometry,
      ),
      /alas/,
    );
  }

  for (const [geometry, first, second] of [
    [g5, 'CENTERS', 'CENTERS2'],
    [g6, 'CENTERS3', 'CENTERS4'],
  ]) {
    const board = expandedStickers(geometry.model.defaultPattern(), geometry, cubeColors);
    const [a] = geometry.orbits[first][0];
    const [b] = geometry.orbits[second].find(([slot]) => slot.face !== a.face);
    [board[a.face][a.index], board[b.face][b.index]] = [
      board[b.face][b.index],
      board[a.face][a.index],
    ];
    await assert.rejects(solveExpanded(board, geometry), /colores de los centros/);
  }
});

test(
  'Megaminx solves a full scramble from the twelve faces and rejects a single flipped edge',
  { timeout: 30000 },
  async () => {
    const g = await loadSolverGeometry('minx');
    const base = g.model.defaultPattern();
    await checkReplay(g, base.applyAlg(await randomScrambleForEvent('minx')), preset(g));
    const flip = structuredClone(base.patternData);
    flip.EDGES.orientation[0] = 1;
    const invalid = expandedStickers(new KPattern(g.model, flip), g, preset(g));
    await assert.rejects(solveExpanded(invalid, g), /la posición de las aristas o esquinas/i);
  },
);
