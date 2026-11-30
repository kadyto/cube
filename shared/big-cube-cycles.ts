import { Alg, Move } from 'cubing/alg';
import type { KPattern, KPuzzle } from 'cubing/kpuzzle';
import { CubeInputError, permutationParity } from './cube-solver.ts';
import type { SolverGeometry } from './solver-geometry.ts';

type Cycle = [number, number, number];
type CycleTable = {
  seeds: Map<number, string>;
  parent: Int16Array;
  steps: Uint8Array;
  depth: Uint8Array;
  moves: string[];
};

const faces = ['U', 'R', 'F', 'D', 'L', 'B'];
const opposite: Record<string, string> = { U: 'D', R: 'L', F: 'B', D: 'U', L: 'R', B: 'F' };
const axis: Record<string, [number, number, number]> = {
  R: [1, 0, 0],
  U: [0, 1, 0],
  F: [0, 0, 1],
  L: [-1, 0, 0],
  D: [0, -1, 0],
  B: [0, 0, -1],
};
// Conjugating a commutator by a cube rotation is equivalent to renaming its faces.
const frames = faces.flatMap((up) =>
  faces
    .filter((front) => front !== up && front !== opposite[up])
    .map((front) => {
      const [x, y, z] = axis[up];
      const [a, b, c] = axis[front];
      const right = faces.find((face) => {
        const [r, s, t] = axis[face];
        return r === y * c - z * b && s === z * a - x * c && t === x * b - y * a;
      })!;
      return { U: up, R: right, L: opposite[right] };
    }),
);

function layerTurns(geometry: SolverGeometry): string[] {
  const layers = faces.flatMap((face) => [face, `2${face}`]);
  if (geometry.event === '555') layers.push('3U', '3R', '3F');
  return layers.flatMap((layer) => [layer, `${layer}'`, `${layer}2`]);
}

const wingsCache = new WeakMap<KPuzzle, number[]>();

export function wingOrientations(geometry: SolverGeometry): number[] {
  const cached = wingsCache.get(geometry.model);
  if (cached) return cached;
  const turns = layerTurns(geometry).map(
    (move) => geometry.model.moveToTransformation(move).transformationData.EDGES,
  );
  // A wing can occupy any slot but its two stickers can only face one way there.
  const orientation = new Array<number>(24).fill(-1);
  orientation[0] = 0;
  const queue = [0];
  for (const from of queue) {
    for (const orbit of turns) {
      const to = orbit.permutation.indexOf(from);
      const value = (orientation[from] + orbit.orientationDelta[to]) % 2;
      if (orientation[to] === -1) {
        orientation[to] = value;
        queue.push(to);
      } else if (orientation[to] !== value) {
        throw new Error('La orientación de las alas del modelo ha cambiado.');
      }
    }
  }
  if (queue.length !== 24) throw new Error('El modelo de alas está incompleto.');
  wingsCache.set(geometry.model, orientation);
  return orientation;
}

export function assignCenters(observed: string[], homes: string[]): number[] {
  const pieces = observed.map((face, i) => (face === homes[i] ? i : -1));
  const used = new Set(pieces);
  for (const [i, face] of observed.entries()) {
    if (pieces[i] !== -1) continue;
    const match = homes.findIndex((home, index) => home === face && !used.has(index));
    if (match === -1) throw new CubeInputError('Revisa los colores de los centros en cada cara.');
    pieces[i] = match;
    used.add(match);
  }
  return pieces;
}

// Cyclic rotations of a triple denote the same 3-cycle.
function cycleKey(a: number, b: number, c: number): number {
  if (b < a && b < c) return (b * 24 + c) * 24 + a;
  if (c < a && c < b) return (c * 24 + a) * 24 + b;
  return (a * 24 + b) * 24 + c;
}

const tableCache = new WeakMap<KPuzzle, Map<string, CycleTable>>();

function cycleTable(geometry: SolverGeometry, orbit: string): CycleTable {
  const { model, event } = geometry;
  const tables = tableCache.get(model) ?? new Map<string, CycleTable>();
  tableCache.set(model, tables);
  const existing = tables.get(orbit);
  if (existing) return existing;

  // Each commutator moves exactly three pieces of its orbit and fixes the rest.
  const base =
    orbit === 'EDGES'
      ? '[R, [U: 2R]]'
      : orbit === 'CENTERS' && event === '555'
        ? '[2R, [U: 3R]]'
        : '[2R, [U: 2L]]';
  const seeds = new Map<number, string>();
  const parent = new Int16Array(24 ** 3).fill(-2);
  const steps = new Uint8Array(parent.length);
  const depth = new Uint8Array(parent.length);
  const queue: Cycle[] = [];
  for (const frame of frames) {
    const alg = new Alg(base.replace(/[URL]/g, (face) => frame[face as keyof typeof frame]));
    for (const start of [alg, alg.invert()]) {
      const forward = model.algToTransformation(start).invert().transformationData[
        orbit
      ].permutation;
      const a = forward.findIndex((piece, i) => piece !== i);
      const b = forward[a];
      const c = forward[b];
      const key = cycleKey(a, b, c);
      if (parent[key] !== -2) continue;
      seeds.set(key, start.expand().toString());
      parent[key] = -1;
      queue.push([a, b, c]);
    }
  }
  const moves = layerTurns(geometry);
  const forwards = moves.map(
    (move) => model.moveToTransformation(move).invert().transformationData[orbit].permutation,
  );
  for (const [a, b, c] of queue) {
    const from = cycleKey(a, b, c);
    for (const [index, move] of forwards.entries()) {
      const x = move[a],
        y = move[b],
        z = move[c];
      const to = cycleKey(x, y, z);
      if (parent[to] !== -2) continue;
      parent[to] = from;
      steps[to] = index;
      depth[to] = depth[from] + 1;
      queue.push([x, y, z]);
    }
  }
  if (queue.length !== 4048) throw new Error('Faltan ciclos legales en el modelo del cubo.');
  const table = { seeds, parent, steps, depth, moves };
  tables.set(orbit, table);
  return table;
}

function sortOrbit(pieces: number[], table: CycleTable): string[] {
  const result: string[] = [];
  let misplaced = pieces.flatMap((piece, i) => (piece === i ? [] : [i]));
  while (misplaced.length) {
    let best: Cycle | undefined;
    let cost = Infinity;
    let gain = 1;
    for (const target of misplaced) {
      const from = pieces.indexOf(target);
      for (const third of misplaced) {
        if (third === from || third === target) continue;
        const nextCost = 8 + 2 * table.depth[cycleKey(from, target, third)];
        const nextGain = 1 + Number(pieces[target] === third) + Number(pieces[third] === from);
        if (nextCost * gain < cost * nextGain) {
          best = [from, target, third];
          cost = nextCost;
          gain = nextGain;
        }
      }
    }
    if (!best) throw new CubeInputError('Revisa la posición de las piezas del cubo.');
    const [a, b, c] = best;
    let key = cycleKey(a, b, c);
    const undo: string[] = [];
    while (table.parent[key] >= 0) {
      undo.push(table.moves[table.steps[key]]);
      key = table.parent[key];
    }
    result.push(
      ...undo.map((move) => new Move(move).invert().toString()),
      table.seeds.get(key)!,
      ...undo.reverse(),
    );
    [pieces[b], pieces[c], pieces[a]] = [pieces[a], pieces[b], pieces[c]];
    misplaced = misplaced.filter((i) => pieces[i] !== i);
  }
  return result;
}

export function solveBigOrbits(initial: KPattern, geometry: SolverGeometry): string[] {
  let current = initial;
  const result: string[] = [];
  const apply = (moves: string[]) => {
    result.push(...moves);
    current = current.applyAlg(moves.join(' '));
  };
  // A quarter turn of a single inner layer changes wing parity while preserving the 3×3 skeleton.
  if (permutationParity(current.patternData.EDGES.pieces)) apply(['2R']);
  apply(sortOrbit([...current.patternData.EDGES.pieces], cycleTable(geometry, 'EDGES')));

  for (const orbit of geometry.event === '444' ? ['CENTERS'] : ['CENTERS', 'CENTERS2']) {
    const homes = geometry.orbits[orbit].map(([slot]) => slot.face);
    const observed = current.patternData[orbit].pieces.map((piece) => homes[piece]);
    const pieces = assignCenters(observed, homes);
    // Equal-color centers are physically indistinguishable. Use an even labeling for the 3-cycles.
    if (permutationParity(pieces)) {
      const a = pieces.findIndex((piece, i) => piece !== i);
      const b = observed.findIndex((face, i) => i !== a && face === observed[a]);
      [pieces[a], pieces[b]] = [pieces[b], pieces[a]];
    }
    apply(sortOrbit(pieces, cycleTable(geometry, orbit)));
  }
  return result;
}
