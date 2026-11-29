import { Move } from 'cubing/alg';
import { KPattern, type KPatternOrbitData } from 'cubing/kpuzzle';
import { puzzles } from 'cubing/puzzles';

export const faceNames = {
  U: 'Superior',
  L: 'Izquierda',
  F: 'Frontal',
  R: 'Derecha',
  B: 'Trasera',
  D: 'Inferior',
};

export type Face = keyof typeof faceNames;
export const faces: Face[] = ['U', 'L', 'F', 'R', 'B', 'D'];
export const colorNames = {
  white: 'Blanco',
  yellow: 'Amarillo',
  green: 'Verde',
  blue: 'Azul',
  red: 'Rojo',
  orange: 'Naranja',
};

export type Color = keyof typeof colorNames;
export const colors = Object.keys(colorNames) as Color[];
export type Stickers = Record<Face, (Color | null)[]>;
type Centers = Record<Face, Color>;
type Slot = `${Face}${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;

const defaultCenters: Centers = {
  U: 'white',
  L: 'orange',
  F: 'green',
  R: 'red',
  B: 'blue',
  D: 'yellow',
};

// Slots follow cubing.js's orbit and orientation order. Stickers are numbered
// from the top left when looking at each face from outside the cube.
const corners: Slot[][] = [
  ['U9', 'R1', 'F3'],
  ['U3', 'B1', 'R3'],
  ['U1', 'L1', 'B3'],
  ['U7', 'F1', 'L3'],
  ['D3', 'F9', 'R7'],
  ['D1', 'L9', 'F7'],
  ['D7', 'B9', 'L7'],
  ['D9', 'R9', 'B7'],
];
const edges: Slot[][] = [
  ['U8', 'F2'],
  ['U6', 'R2'],
  ['U2', 'B2'],
  ['U4', 'L2'],
  ['D2', 'F8'],
  ['D6', 'R8'],
  ['D8', 'B8'],
  ['D4', 'L8'],
  ['F6', 'R4'],
  ['F4', 'L6'],
  ['B4', 'R6'],
  ['B6', 'L4'],
];

export function createStickers(centers: Centers = defaultCenters): Stickers {
  return Object.fromEntries(
    faces.map((face) => [
      face,
      Array.from({ length: 9 }, (_, i) => (i === 4 ? centers[face] : null)),
    ]),
  ) as Stickers;
}

export class CubeInputError extends Error {}

function readOrbit(
  slots: Slot[][],
  stickers: Stickers,
  homeFace: Map<Color, Face>,
): KPatternOrbitData {
  const pieces: number[] = [];
  const orientation: number[] = [];
  const size = slots[0].length;
  const name = size === 2 ? 'arista' : 'esquina';
  for (const position of slots) {
    const seen = position.map(([face, index]) =>
      homeFace.get(stickers[face as Face][Number(index) - 1] as Color),
    );
    const piece = slots.findIndex((candidate) =>
      candidate.every(([face]) => seen.includes(face as Face)),
    );
    const location = position.map(([face]) => face).join(', ');
    if (piece === -1)
      throw new CubeInputError(`Revisa los colores de la ${name} entre las caras ${location}.`);
    if (pieces.includes(piece)) {
      throw new CubeInputError(
        `La ${name} entre ${location} tiene los mismos colores que otra pieza.`,
      );
    }
    const turn = slots[piece].findIndex((_, shift) =>
      seen.every((face, i) => slots[piece][(i + size - shift) % size][0] === face),
    );
    if (turn === -1) {
      throw new CubeInputError(`Revisa el orden de los colores de la ${name} entre ${location}.`);
    }
    pieces.push(piece);
    orientation.push(turn);
  }
  if (orientation.reduce((sum, turn) => sum + turn, 0) % size !== 0) {
    throw new CubeInputError(
      size === 2
        ? 'La posición tiene un número impar de aristas volteadas. Revisa sus colores.'
        : 'El giro de las esquinas no coincide con una posición posible. Revisa sus colores.',
    );
  }
  return { pieces, orientation };
}

function permutationParity(pieces: number[]): number {
  let parity = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      if (pieces[i] > pieces[j]) parity ^= 1;
    }
  }
  return parity;
}

export async function readCube(
  stickers: Stickers,
): Promise<{ pattern: KPattern; centers: Centers }> {
  const all = faces.flatMap((face) => stickers[face]);
  if (all.includes(null))
    throw new CubeInputError('Colorea las 54 pegatinas para poder calcular la solución.');
  const centers = Object.fromEntries(faces.map((face) => [face, stickers[face][4]])) as Centers;
  const homeFace = new Map(faces.map((face) => [centers[face], face]));
  if (homeFace.size !== faces.length) {
    throw new CubeInputError('Cada centro debe tener un color diferente.');
  }
  if (colors.some((color) => all.filter((sticker) => sticker === color).length !== 9)) {
    throw new CubeInputError('Cada color debe aparecer nueve veces, incluido su centro.');
  }
  const cornerOrbit = readOrbit(corners, stickers, homeFace);
  const edgeOrbit = readOrbit(edges, stickers, homeFace);
  if (permutationParity(cornerOrbit.pieces) !== permutationParity(edgeOrbit.pieces)) {
    throw new CubeInputError(
      'La posición de las piezas no puede obtenerse girando las caras. Revisa las aristas y esquinas.',
    );
  }

  const model = await puzzles['3x3x3'].kpuzzle();
  return {
    centers,
    pattern: new KPattern(model, {
      CORNERS: cornerOrbit,
      EDGES: edgeOrbit,
      CENTERS: model.defaultPattern().patternData.CENTERS,
    }),
  };
}

export function cubeStickers(pattern: KPattern, centers: Centers = defaultCenters): Stickers {
  const stickers = createStickers(centers);
  for (const [slots, orbit] of [
    [corners, pattern.patternData.CORNERS],
    [edges, pattern.patternData.EDGES],
  ] as const) {
    for (const [i, position] of slots.entries()) {
      const source = slots[orbit.pieces[i]];
      const shift = orbit.orientation[i];
      for (const [j, [face, index]] of position.entries()) {
        const [home] = source[(j + source.length - shift) % source.length];
        stickers[face as Face][Number(index) - 1] = centers[home as Face];
      }
    }
  }
  return stickers;
}

export type CubeSolution = { moves: Move[]; states: Stickers[] };

export async function solveCube(stickers: Stickers): Promise<CubeSolution> {
  const { pattern, centers } = await readCube(stickers);
  const solved = pattern.kpuzzle.defaultPattern();
  if (pattern.isIdentical(solved)) return { moves: [], states: [stickers] };

  const { experimentalSolve3x3x3IgnoringCenters, setSearchDebug } = await import('cubing/search');
  if (typeof window !== 'undefined') {
    setSearchDebug({
      allowNodeStyleWorkers: false,
      prioritizeEsbuildWorkaroundForWorkerInstantiation: true,
    });
  }
  const algorithm = await experimentalSolve3x3x3IgnoringCenters(pattern);
  // The dev server can load the search library and the app with distinct Move classes.
  const moves = Array.from(algorithm.expand().childAlgNodes(), (node) => new Move(node.toString()));
  const states = [stickers];
  let next = pattern;
  for (const move of moves) {
    next = next.applyMove(move.toString());
    states.push(cubeStickers(next, centers));
  }
  if (!next.isIdentical(solved)) throw new Error('La solución no deja el cubo resuelto.');
  return { moves, states };
}
