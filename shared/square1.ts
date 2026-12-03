import { Alg, Grouping, Move } from 'cubing/alg';
import { KPattern } from 'cubing/kpuzzle';
import { puzzles } from 'cubing/puzzles';
import { CubeInputError, type Face } from './cube-solver.ts';

type Pole = 'U' | 'D';
type Side = Exclude<Face, Pole>;

// Each corner occupies two 30° wedges. The two side stickers are stored in the
// order they are seen clockwise from outside the layer, as in cubing.js.
const solvedSides = {
  U: [['F', 'L'], ['L'], ['L', 'B'], ['B'], ['B', 'R'], ['R'], ['R', 'F'], ['F']],
  D: [['F'], ['F', 'R'], ['R'], ['R', 'B'], ['B'], ['B', 'L'], ['L'], ['L', 'F']],
} satisfies Record<Pole, Side[][]>;

let nextWedge = 0;
export const square1Pieces = (['U', 'D'] as const).flatMap((pole) =>
  solvedSides[pole].map((sides) => ({ pole, sides, wedges: sides.map(() => nextWedge++) })),
);
export const square1Wedges = square1Pieces.flatMap(({ sides }, piece) =>
  sides.map((side, part) => ({ piece, side, part })),
);

export type Square1State = { wedges: (number | null)[]; flipped: boolean };
export type Square1Move = Grouping | Move;
type Square1Solution = { moves: Square1Move[]; states: Square1State[] };

const layerSize = 12;
const wrap = (index: number) => (index + layerSize) % layerSize;

export function square1Layer(pieceIds: readonly number[], rotation: number) {
  const layer: (number | null)[] = new Array(layerSize).fill(null);
  let slot = rotation;
  for (const id of pieceIds) {
    for (const wedge of square1Pieces[id].wedges) {
      layer[wrap(slot++)] = wedge;
    }
  }
  return layer;
}

function layerCanSlice(wedges: readonly number[], offset: number, turn = 0) {
  const pieceAt = (slot: number) => square1Wedges[wedges[offset + wrap(slot - turn)]].piece;
  return pieceAt(5) !== pieceAt(6) && pieceAt(11) !== pieceAt(0);
}

function square1State(pattern: KPattern): Square1State {
  return {
    wedges: pattern.patternData.WEDGES.pieces,
    flipped: pattern.patternData.EQUATOR.orientation[1] === 3,
  };
}

function startingTurns(wedges: number[]) {
  const amounts = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6];
  return [0, layerSize].map((offset) => {
    const turn = amounts.find((amount) => layerCanSlice(wedges, offset, amount));
    if (turn === undefined) {
      throw new CubeInputError(
        'Revisa la forma de las capas. Una de ellas nunca permite el corte.',
      );
    }
    return turn;
  });
}

// sq12phase numbers each physical piece once and reads each half in reverse
// wedge order. The order and signs in its (a, b) notation match cubing.js.
const solverHome = [
  0, 1, 1, 2, 3, 3, 4, 5, 5, 6, 7, 7, 9, 9, 8, 11, 11, 10, 13, 13, 12, 15, 15, 14,
];
const reverseHalf = (index: number) => Math.floor(index / 6) * 6 + (5 - (index % 6));
const signedTurn = (amount: number) => ((amount + 17) % 12) - 5;

export async function solveSquare1(state: Square1State): Promise<Square1Solution> {
  const { wedges, flipped } = state;
  if (
    wedges.length !== square1Wedges.length ||
    wedges.some((wedge) => wedge === null) ||
    new Set(wedges).size !== square1Wedges.length
  ) {
    throw new CubeInputError(
      'Coloca las 16 piezas, una vez cada una, para completar las dos capas.',
    );
  }
  const pieceWedges = wedges as number[];
  if (
    pieceWedges.some((wedge, slot) => {
      const location = square1Wedges[wedge];
      if (!location) return true;
      if (location.part !== 0 || square1Pieces[location.piece].wedges.length === 1) return false;
      const next = slot - (slot % layerSize) + wrap(slot + 1);
      return pieceWedges[next] !== wedge + 1;
    })
  ) {
    throw new CubeInputError(
      'Revisa las esquinas. Las dos partes de cada una deben seguir juntas.',
    );
  }

  const model = await puzzles.square1.kpuzzle();
  const solved = model.defaultPattern();
  const pattern = new KPattern(model, {
    WEDGES: { ...solved.patternData.WEDGES, pieces: pieceWedges },
    EQUATOR: { ...solved.patternData.EQUATOR, orientation: [0, flipped ? 3 : 0] },
  });
  if (pattern.isIdentical(solved)) return { moves: [], states: [state] };

  const [top, bottom] = startingTurns(pieceWedges);
  const alignment = top || bottom ? `(${top}, ${bottom})` : '';
  const aligned = pattern.applyAlg(alignment).patternData.WEDGES.pieces;
  const { square1ScrambleForPosition } = await import('./vendor/sq12phase.js');
  const scramble = square1ScrambleForPosition(
    aligned.map((_, slot) => solverHome[reverseHalf(aligned[reverseHalf(slot)])]),
    flipped,
  );
  if (typeof scramble !== 'string') {
    throw new CubeInputError('Revisa el orden de las piezas y la posición de la franja central.');
  }

  const steps = Array.from(new Alg(scramble).invert().childAlgNodes());
  if (alignment) {
    const first = steps[0];
    const tuple = first instanceof Grouping ? first.experimentalAsSquare1Tuple() : null;
    if (tuple) steps.shift();
    const a = signedTurn(top + (tuple?.[0].amount ?? 0));
    const b = signedTurn(bottom + (tuple?.[1].amount ?? 0));
    if (a || b) steps.unshift(...new Alg(`(${a}, ${b})`).childAlgNodes());
  }
  const moves: Square1Move[] = [];
  const states = [state];
  let current = pattern;
  for (const move of steps) {
    if (!(move instanceof Grouping || move instanceof Move)) continue;
    if (
      move instanceof Move &&
      ![0, layerSize].every((offset) => layerCanSlice(current.patternData.WEDGES.pieces, offset))
    ) {
      throw new Error('La solución intenta hacer un corte en medio de una pieza.');
    }
    current = current.applyAlg(move.toString());
    moves.push(move);
    states.push(square1State(current));
  }
  if (!current.isIdentical(solved)) throw new Error('La secuencia no deja el Square-1 resuelto.');
  return { moves, states };
}
