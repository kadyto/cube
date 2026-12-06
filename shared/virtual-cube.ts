import { Alg } from 'cubing/alg';
import type { KPattern } from 'cubing/kpuzzle';
import { cubeColors, cubeStickers, type Face } from './cube-solver.ts';

export type Vector = [number, number, number];
export type Axis = 0 | 1 | 2;
type Direction = -1 | 1;
type Layer = -1 | 0 | 1;
export type CubeTurn = { axis: Axis; layer: Layer; direction: Direction };
export type PracticeGoal = 'solve' | 'f2l' | 'oll';

type Frame = { axis: Axis; side: Direction; right: Vector; down: Vector };
export const cubeFrames: Record<Face, Frame> = {
  U: { axis: 1, side: 1, right: [1, 0, 0], down: [0, 0, 1] },
  L: { axis: 0, side: -1, right: [0, 0, 1], down: [0, -1, 0] },
  F: { axis: 2, side: 1, right: [1, 0, 0], down: [0, -1, 0] },
  R: { axis: 0, side: 1, right: [0, 0, -1], down: [0, -1, 0] },
  B: { axis: 2, side: -1, right: [-1, 0, 0], down: [0, -1, 0] },
  D: { axis: 1, side: -1, right: [1, 0, 0], down: [0, 0, -1] },
};

const faces = Object.keys(cubeFrames) as Face[];

export function stickerIndex(face: Face, position: Vector) {
  const { right, down } = cubeFrames[face];
  return (dot(position, down) + 1) * 3 + dot(position, right) + 1;
}

export function dot(a: Vector, b: Vector) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function rotate(vector: Vector, axis: Axis, radians: number): Vector {
  const first = (axis + 1) % 3;
  const second = (axis + 2) % 3;
  const result: Vector = [...vector];
  const sine = Math.sin(radians);
  const cosine = Math.cos(radians);
  result[first] = vector[first] * cosine - vector[second] * sine;
  result[second] = vector[first] * sine + vector[second] * cosine;
  return result;
}

// Directions are right-handed about the positive world axes. M follows L, E follows D and S follows F.
const notation = {
  U: { axis: 1, layer: 1, direction: -1 },
  R: { axis: 0, layer: 1, direction: -1 },
  F: { axis: 2, layer: 1, direction: -1 },
  D: { axis: 1, layer: -1, direction: 1 },
  L: { axis: 0, layer: -1, direction: 1 },
  B: { axis: 2, layer: -1, direction: 1 },
  M: { axis: 0, layer: 0, direction: 1 },
  E: { axis: 1, layer: 0, direction: 1 },
  S: { axis: 2, layer: 0, direction: -1 },
} satisfies Record<Face | 'M' | 'E' | 'S', CubeTurn>;

export const cubeMoveNames = Object.keys(notation) as (keyof typeof notation)[];
export function cubeTurn(name: keyof typeof notation, inverse: boolean): CubeTurn {
  const turn = notation[name];
  return inverse ? inverseTurn(turn) : turn;
}

export function inverseTurn(turn: CubeTurn): CubeTurn {
  return { ...turn, direction: turn.direction === 1 ? -1 : 1 };
}

export function moveForTurn(turn: CubeTurn): string {
  const name = cubeMoveNames.find((key) => {
    const candidate = notation[key];
    return candidate.axis === turn.axis && candidate.layer === turn.layer;
  })!;
  return turn.direction === notation[name].direction ? name : `${name}'`;
}

export function virtualStickers(pattern: KPattern) {
  const board = cubeStickers(pattern);
  // The resolved colors of solid centers move with rotations, wide and middle-layer turns.
  for (const [index, home] of pattern.patternData.CENTERS.pieces.entries()) {
    board[faces[index]][4] = cubeColors[faces[home]];
  }
  return board;
}

export function goalReached(pattern: KPattern, goal: PracticeGoal): boolean {
  if (goal === 'solve') {
    return pattern.experimentalIsSolved({
      ignorePuzzleOrientation: true,
      ignoreCenterOrientation: true,
    });
  }
  const board = virtualStickers(pattern);
  const last = faces.find((face) => board[face][4] === 'yellow')!;
  const { axis, side } = cubeFrames[last];
  return faces.every((face) => {
    const frame = cubeFrames[face];
    return board[face].every((color, index) => {
      if (color === board[face][4]) return true;
      const position =
        frame.axis === axis
          ? frame.side
          : frame.right[axis] * ((index % 3) - 1) + frame.down[axis] * (Math.floor(index / 3) - 1);
      return position === side && (goal === 'f2l' || face !== last);
    });
  });
}

export function prepareAlgorithm(solved: KPattern, input: string) {
  if (!input.trim() || input.length > 500) {
    throw new Error('Escribe un algoritmo de hasta 500 caracteres.');
  }
  let algorithm: Alg;
  let pattern: KPattern;
  try {
    algorithm = Alg.fromString(input.trim().replace(/[′’]/g, "'"));
    pattern = solved.applyAlg(algorithm.invert());
  } catch {
    throw new Error('Revisa la notación del 3×3. Por ejemplo, R U R′ U′.');
  }
  if (goalReached(pattern, 'solve')) {
    throw new Error('Elige un algoritmo que cambie la posición del cubo.');
  }
  return { algorithm: algorithm.toString(), pattern };
}
