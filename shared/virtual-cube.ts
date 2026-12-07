import { Alg } from 'cubing/alg';
import type { KPattern, KPuzzle } from 'cubing/kpuzzle';
import { cubeColors, cubeStickers, solverLayouts, type Color, type Face } from './cube-solver.ts';

export type Vector = [number, number, number];
export type Axis = 0 | 1 | 2;
type Direction = -1 | 1;
export type PracticeGoal = 'solve' | 'f2l' | 'oll';
export const virtualEvents = ['333', '222', 'pyram'] as const;
export type VirtualEvent = (typeof virtualEvents)[number];
const faceMoves = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export const virtualMoveNames = {
  333: [...faceMoves, 'M', 'E', 'S'],
  222: faceMoves,
  pyram: ['U', 'L', 'R', 'B', 'u', 'l', 'r', 'b'],
} as const;
export type VirtualMoveName = (typeof virtualMoveNames)[VirtualEvent][number];
export type VirtualTurn = { name: VirtualMoveName; amount: Direction };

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

export function stickerIndex(face: Face, position: Vector, size: 2 | 3 = 3) {
  const { right, down } = cubeFrames[face];
  const index = (distance: number) => Math.round((distance * size) / 3 + (size - 1) / 2);
  return index(dot(position, down)) * size + index(dot(position, right));
}

export function dot(a: Vector, b: Vector) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function rotate(vector: Vector, axis: Vector, radians: number): Vector {
  const sine = Math.sin(radians);
  const cosine = Math.cos(radians);
  const parallel = dot(axis, vector) * (1 - cosine);
  const [x, y, z] = vector;
  const [i, j, k] = axis;
  return [
    x * cosine + (j * z - k * y) * sine + i * parallel,
    y * cosine + (k * x - i * z) * sine + j * parallel,
    z * cosine + (i * y - j * x) * sine + k * parallel,
  ];
}

export function inverseTurn(turn: VirtualTurn): VirtualTurn {
  return { name: turn.name, amount: turn.amount === 1 ? -1 : 1 };
}

export function moveForTurn({ name, amount }: VirtualTurn): string {
  return amount === 1 ? name : `${name}'`;
}

const pyramidColors = { F: 'green', L: 'red', R: 'blue', D: 'yellow' } satisfies Partial<
  Record<Face, Color>
>;

export function virtualStickers(pattern: KPattern, event: VirtualEvent = '333') {
  const board = cubeStickers(pattern, event === 'pyram' ? pyramidColors : cubeColors, event);
  // The resolved colors of solid centers move with rotations, wide and middle-layer turns.
  if (event === '333') {
    for (const [index, home] of pattern.patternData.CENTERS.pieces.entries()) {
      board[faces[index]][4] = cubeColors[faces[home]];
    }
  }
  return board;
}

export function goalReached(
  pattern: KPattern,
  goal: PracticeGoal,
  event: VirtualEvent = '333',
): boolean {
  if (event === 'pyram') {
    const board = virtualStickers(pattern, event);
    return solverLayouts.pyram.faces.every((face) =>
      board[face].every((color) => color === board[face][0]),
    );
  }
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

export function virtualSolvedPattern(model: KPuzzle, event: VirtualEvent): KPattern {
  const solved = model.defaultPattern();
  // Match the square-cube case tables: yellow up and green facing forward.
  return event === 'pyram' ? solved : solved.applyMove('z2');
}

export function prepareAlgorithm(solved: KPattern, input: string, event: VirtualEvent = '333') {
  if (!input.trim() || input.length > 500) {
    throw new Error('Escribe un algoritmo de hasta 500 caracteres.');
  }
  let algorithm: Alg;
  let pattern: KPattern;
  try {
    algorithm = Alg.fromString(input.trim().replace(/[′’]/g, "'"));
    pattern = solved.applyAlg(algorithm.invert());
  } catch {
    throw new Error(
      event === 'pyram'
        ? 'Revisa la notación del Pyraminx. Prueba con R U R′ u.'
        : 'Revisa la notación del cubo. Prueba con R U R′ U′.',
    );
  }
  if (goalReached(pattern, 'solve', event)) {
    throw new Error('Elige un algoritmo que cambie la posición del puzzle.');
  }
  return { algorithm: algorithm.toString(), pattern };
}
