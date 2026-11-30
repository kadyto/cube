import { Move } from 'cubing/alg';
import { KPattern, type KPatternData, type KPatternOrbitData } from 'cubing/kpuzzle';
import { puzzles } from 'cubing/puzzles';
import { EVENTS } from './domain.js';

export const faceNames = {
  U: 'Superior',
  L: 'Izquierda',
  F: 'Frontal',
  R: 'Derecha',
  B: 'Trasera',
  D: 'Inferior',
};

export type Face = keyof typeof faceNames;
const cubeFaces: Face[] = ['U', 'L', 'F', 'R', 'B', 'D'];
export const colorNames = {
  white: 'Blanco',
  yellow: 'Amarillo',
  green: 'Verde',
  blue: 'Azul',
  red: 'Rojo',
  orange: 'Naranja',
  purple: 'Morado',
  cream: 'Crema',
  sky: 'Azul claro',
  lime: 'Verde lima',
  pink: 'Rosa',
  gray: 'Gris',
};

export type Color = keyof typeof colorNames;
export const colors: Color[] = ['white', 'yellow', 'green', 'blue', 'red', 'orange'];
export type Stickers = Record<string, (Color | null)[]>;
export type SmallSolverEvent = '333' | '222' | 'pyram' | 'skewb';
type FaceColors = Partial<Record<Face, Color>>;
type Slot = `${Face}${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;
type OrbitName = 'CORNERS' | 'EDGES' | 'CENTERS' | 'CORNERS2';

export const cubeColors: Record<Face, Color> = {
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

type SolverLayout = {
  faces: Face[];
  perFace: number;
  orbits: { CORNERS: Slot[][] } & Partial<Record<Exclude<OrbitName, 'CORNERS'>, Slot[][]>>;
};

export const solverLayouts: Record<SmallSolverEvent, SolverLayout> = {
  333: {
    faces: cubeFaces,
    perFace: 9,
    orbits: { CORNERS: corners, EDGES: edges },
  },
  222: {
    faces: cubeFaces,
    perFace: 4,
    orbits: {
      CORNERS: [
        ['U4', 'R1', 'F2'],
        ['U2', 'B1', 'R2'],
        ['U1', 'L1', 'B2'],
        ['U3', 'F1', 'L2'],
        ['D2', 'F4', 'R3'],
        ['D1', 'L4', 'F3'],
        ['D3', 'B4', 'L3'],
        ['D4', 'R4', 'B3'],
      ],
    },
  },
  pyram: {
    faces: ['L', 'F', 'R', 'D'],
    perFace: 9,
    orbits: {
      CORNERS: [
        ['F3', 'L4', 'R2'],
        ['D7', 'R4', 'L2'],
        ['D4', 'F8', 'R7'],
        ['D2', 'L7', 'F6'],
      ],
      CORNERS2: [
        ['F1', 'L5', 'R1'],
        ['D9', 'R5', 'L1'],
        ['D5', 'F9', 'R9'],
        ['D1', 'L9', 'F5'],
      ],
      EDGES: [
        ['L8', 'F2'],
        ['R3', 'L3'],
        ['D3', 'F7'],
        ['R8', 'D8'],
        ['D6', 'L6'],
        ['F4', 'R6'],
      ],
    },
  },
  skewb: {
    faces: cubeFaces,
    perFace: 5,
    orbits: {
      CORNERS: [
        ['U3', 'F1', 'L2'],
        ['U2', 'B1', 'R2'],
        ['D2', 'F4', 'R3'],
        ['U4', 'R1', 'F2'],
        ['D1', 'L4', 'F3'],
        ['D4', 'R4', 'B3'],
        ['U1', 'L1', 'B2'],
        ['D3', 'B4', 'L3'],
      ],
      CENTERS: [['F5'], ['R5'], ['D5'], ['U5'], ['L5'], ['B5']],
    },
  },
};

export function createStickers(event: SmallSolverEvent = '333'): Stickers {
  const layout = solverLayouts[event];
  return Object.fromEntries(
    cubeFaces.map((face) => [
      face,
      Array.from({ length: layout.faces.includes(face) ? layout.perFace : 0 }, (_, i) =>
        event === '333' && i === 4 ? cubeColors[face] : null,
      ),
    ]),
  ) as Stickers;
}

export class CubeInputError extends Error {}

function stickerAt(stickers: Stickers, slot: Slot): Color {
  return stickers[slot[0] as Face][Number(slot[1]) - 1] as Color;
}

const opposite = { U: 'D', D: 'U', F: 'B', B: 'F', L: 'R', R: 'L' } as const;
const orbitLabels = { CORNERS: 'esquina', EDGES: 'arista', CENTERS: 'centro', CORNERS2: 'punta' };

function colorScheme(
  event: SmallSolverEvent,
  stickers: Stickers,
  activeColors: Color[],
): FaceColors {
  const layout = solverLayouts[event];
  if (event === '333') {
    return Object.fromEntries(cubeFaces.map((face) => [face, stickers[face][4]])) as FaceColors;
  }

  const positions = layout.orbits.CORNERS;
  const triples = positions.map((slots) => slots.map((slot) => stickerAt(stickers, slot)));
  const scheme: FaceColors = {};
  if (event === 'pyram') {
    // Each axle turns in place. Its three colors identify the opposite face.
    for (const [i, slots] of positions.entries()) {
      const face = layout.faces.find((face) => !slots.some((slot) => slot[0] === face))!;
      const missing = activeColors.filter((color) => !triples[i].includes(color));
      if (missing.length !== 1)
        throw new CubeInputError('Revisa los tres colores alrededor de cada punta.');
      scheme[face] = missing[0];
    }
  } else {
    // Use one entered corner as the orientation, and infer opposite colors
    // from the colors that never share any corner with each of its stickers.
    for (const [i, slot] of positions[0].entries()) {
      const face = slot[0] as Face;
      const color = triples[0][i];
      const matching = triples.filter((triple) => triple.includes(color)).flat();
      const missing = activeColors.filter((candidate) => !matching.includes(candidate));
      if (missing.length !== 1)
        throw new CubeInputError('Revisa qué colores comparten las esquinas.');
      scheme[face] = color;
      scheme[opposite[face]] = missing[0];
    }
  }
  if (new Set(Object.values(scheme)).size !== layout.faces.length) {
    throw new CubeInputError('Los colores de las piezas no corresponden a una posición posible.');
  }
  return scheme;
}

function readOrbit(
  slots: Slot[][],
  stickers: Stickers,
  homeFace: Map<Color, Face>,
  orbitName: OrbitName,
): KPatternOrbitData {
  const pieces: number[] = [];
  const orientation: number[] = [];
  const size = slots[0].length;
  const name = orbitLabels[orbitName];
  for (const position of slots) {
    const seen = position.map((slot) => homeFace.get(stickerAt(stickers, slot)));
    const piece = slots.findIndex((candidate) =>
      candidate.every(([face]) => seen.includes(face as Face)),
    );
    const location = position.map(([face]) => face).join(', ');
    if (piece === -1)
      throw new CubeInputError(
        `Revisa los colores de ${orbitName === 'CENTERS' ? 'el centro' : `la ${name}`} en ${location}.`,
      );
    if (pieces.includes(piece)) {
      if (orbitName === 'CENTERS')
        throw new CubeInputError('Cada centro debe tener un color diferente.');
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
  return { pieces, orientation };
}

export function permutationParity(pieces: number[]): number {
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
  event: SmallSolverEvent = '333',
): Promise<{ pattern: KPattern; centers: FaceColors; solved: KPattern }> {
  const layout = solverLayouts[event];
  const all = layout.faces.flatMap((face) => stickers[face]);
  if (layout.faces.some((face) => stickers[face].length !== layout.perFace) || all.includes(null))
    throw new CubeInputError(
      `Colorea las ${layout.faces.length * layout.perFace} pegatinas para poder calcular la solución.`,
    );
  if (event === '333' && new Set(cubeFaces.map((face) => stickers[face][4])).size !== 6) {
    throw new CubeInputError('Cada centro debe tener un color diferente.');
  }
  const activeColors = colors.filter((color) => all.includes(color));
  if (
    activeColors.length !== layout.faces.length ||
    activeColors.some(
      (color) => all.filter((sticker) => sticker === color).length !== layout.perFace,
    )
  ) {
    const message =
      event === '333'
        ? 'Cada color debe aparecer nueve veces, incluido su centro.'
        : `Usa ${layout.faces.length} colores con ${layout.perFace} pegatinas de cada color.`;
    throw new CubeInputError(message);
  }
  const centers = colorScheme(event, stickers, activeColors);
  const homeFace = new Map(layout.faces.map((face) => [centers[face]!, face]));
  const model = await puzzles[EVENTS[event].puzzle].kpuzzle();
  const target = { ...model.defaultPattern().patternData };
  if (event === 'skewb') {
    // Center stickers are solid colors, so their rotation is unobservable.
    target.CENTERS = { ...target.CENTERS, orientationMod: new Array(6).fill(1) };
  }
  const patternData: KPatternData = { ...target };
  for (const [name, slots] of Object.entries(layout.orbits)) {
    patternData[name] = readOrbit(slots, stickers, homeFace, name as OrbitName);
  }
  if (event === 'skewb') patternData.CENTERS.orientationMod = target.CENTERS.orientationMod;

  const { CORNERS: cornerOrbit, EDGES: edgeOrbit, CORNERS2: tipOrbit } = patternData;
  if (
    (event === '333' || event === '222') &&
    cornerOrbit.orientation.reduce((sum, turn) => sum + turn, 0) % 3 !== 0
  ) {
    throw new CubeInputError(
      'El giro de las esquinas no coincide con una posición posible. Revisa sus colores.',
    );
  }
  if (edgeOrbit && edgeOrbit.orientation.reduce((sum, turn) => sum + turn, 0) % 2 !== 0) {
    throw new CubeInputError(
      'La posición tiene un número impar de aristas volteadas. Revisa sus colores.',
    );
  }
  if (event === 'pyram' && tipOrbit.pieces.some((piece, i) => piece !== i)) {
    throw new CubeInputError(
      'Comprueba que los tres colores de cada punta coincidan con los de su eje.',
    );
  }
  const badPermutation =
    (event === '333' &&
      permutationParity(cornerOrbit.pieces) !== permutationParity(edgeOrbit.pieces)) ||
    (event === 'pyram' && permutationParity(edgeOrbit.pieces)) ||
    (event === 'skewb' && permutationParity(cornerOrbit.pieces));
  if (badPermutation) {
    throw new CubeInputError(
      'La posición de las piezas no puede obtenerse con giros. Revisa los colores.',
    );
  }
  return {
    centers,
    pattern: new KPattern(model, patternData),
    solved: new KPattern(model, target),
  };
}

export function cubeStickers(
  pattern: KPattern,
  centers: FaceColors = cubeColors,
  event: SmallSolverEvent = '333',
): Stickers {
  const stickers = createStickers(event);
  if (event === '333') {
    for (const face of cubeFaces) stickers[face][4] = centers[face]!;
  }
  for (const [name, slots] of Object.entries(solverLayouts[event].orbits)) {
    const orbit = pattern.patternData[name];
    for (const [i, position] of slots.entries()) {
      const source = slots[orbit.pieces[i]];
      const shift = orbit.orientation[i];
      for (const [j, [face, index]] of position.entries()) {
        const [home] = source[(j + source.length - shift) % source.length];
        stickers[face as Face][Number(index) - 1] = centers[home as Face]!;
      }
    }
  }
  return stickers;
}

export type CubeSolution = { moves: Move[]; states: Stickers[] };

export async function loadSolverEngine() {
  const search = await import('cubing/search');
  if (typeof window !== 'undefined') {
    search.setSearchDebug({
      allowNodeStyleWorkers: false,
      prioritizeEsbuildWorkaroundForWorkerInstantiation: true,
    });
  }
  return search;
}

export async function solveCube(
  stickers: Stickers,
  event: SmallSolverEvent = '333',
): Promise<CubeSolution> {
  const { pattern, centers, solved } = await readCube(stickers, event);
  if (pattern.isIdentical(solved)) return { moves: [], states: [stickers] };

  const search = await loadSolverEngine();
  const solve = {
    333: search.experimentalSolve3x3x3IgnoringCenters,
    222: search.experimentalSolve2x2x2,
    pyram: search.solvePyraminx,
    skewb: search.solveSkewb,
  }[event];
  const algorithm = await solve(pattern).catch((error: unknown) => {
    if (
      event === 'skewb' &&
      error instanceof Error &&
      /Missing algorithm in sgs|SGS search failed/.test(error.message)
    ) {
      throw new CubeInputError(
        'La combinación de centros y esquinas del Skewb no se puede obtener con giros.',
      );
    }
    throw error;
  });
  // The dev server can load the search library and the app with distinct Move classes.
  const moves = Array.from(algorithm.expand().childAlgNodes(), (node) => new Move(node.toString()));
  const states = [stickers];
  let next = pattern;
  for (const move of moves) {
    next = next.applyMove(move.toString());
    states.push(cubeStickers(next, centers, event));
  }
  if (!next.isIdentical(solved)) throw new Error('La solución no deja el cubo resuelto.');
  return { moves, states };
}
