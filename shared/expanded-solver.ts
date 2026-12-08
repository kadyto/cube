import { Alg, Move } from 'cubing/alg';
import { KPattern, type KPatternData } from 'cubing/kpuzzle';
import {
  CubeInputError,
  loadSolverEngine,
  permutationParity,
  readCube,
  solveCube,
  type Color,
  type CubeSolution,
  type Stickers,
} from './cube-solver.ts';
import { assignCenters, solveBigOrbits, wingOrientations } from './big-cube-cycles.ts';
import type { SolverGeometry } from './solver-geometry.ts';

type Scheme = Record<string, Color>;
const ftoOpposites: Record<string, string> = {
  U: 'D',
  D: 'U',
  F: 'B',
  B: 'F',
  R: 'BL',
  BL: 'R',
  L: 'BR',
  BR: 'L',
};
const invalidFto = 'Revisa la posición de las aristas, las esquinas y los centros del FTO.';

function ftoScheme(board: Stickers, geometry: SolverGeometry): Scheme {
  const corners = geometry.orbits.C4RNER;
  const cornerColors = corners.map((slots) => slots.map(({ face, index }) => board[face][index]!));
  const scheme: Scheme = {};
  // Use one corner to choose the solved grip. A color and its opposite never meet at a corner.
  for (const [index, { face }] of corners[0].entries()) {
    const color = cornerColors[0][index];
    const neighbors = new Set(cornerColors.filter((piece) => piece.includes(color)).flat());
    const opposite = geometry.palette.filter((candidate) => !neighbors.has(candidate));
    if (opposite.length !== 1) throw new CubeInputError(invalidFto);
    scheme[face] = color;
    scheme[ftoOpposites[face]] = opposite[0];
  }
  if (new Set(Object.values(scheme)).size !== geometry.faces.length)
    throw new CubeInputError(invalidFto);
  return scheme;
}

async function localFtoSearch(facelets: number[]): Promise<string | null> {
  const { solveFtoFacelets } = await import('./vendor/fto-solver.js');
  return solveFtoFacelets(facelets);
}

function readExpandedPattern(board: Stickers, geometry: SolverGeometry, scheme: Scheme): KPattern {
  const homes = new Map(geometry.faces.map((face) => [scheme[face], face]));
  const data: KPatternData = {};
  for (const [orbit, slots] of Object.entries(geometry.orbits)) {
    const width = slots[0].length;
    const observed = slots.map((piece) =>
      piece.map(({ face, index }) => homes.get(board[face][index]!)!),
    );
    const ordered = slots.map((piece) => piece.map(({ face }) => face));
    if (width === 1) {
      data[orbit] = {
        pieces: assignCenters(
          observed.map(([face]) => face),
          ordered.map(([face]) => face),
        ),
        orientation: new Array(slots.length).fill(0),
        orientationMod: new Array(slots.length).fill(1),
      };
      continue;
    }
    const pieces: number[] = [];
    const orientation: number[] = [];
    const wing = width === 2 && slots.length === 24 ? wingOrientations(geometry, orbit) : null;
    for (const [index, stickers] of observed.entries()) {
      let rotation = -1;
      const home = ordered.findIndex((candidate, i) => {
        rotation = candidate.findIndex(
          (_, shift) =>
            (!wing || (wing[index] + wing[i]) % 2 === shift) &&
            stickers.every((side, j) => candidate[(j + width - shift) % width] === side),
        );
        return rotation !== -1;
      });
      if (home < 0 || pieces.includes(home)) {
        const piece = width > 2 ? 'esquinas' : wing ? 'alas de las aristas' : 'aristas';
        throw new CubeInputError(
          `Revisa los colores de las ${piece} entre las caras ${slots[index].map(({ face }) => face).join(', ')}.`,
        );
      }
      pieces.push(home);
      orientation.push(rotation);
    }
    data[orbit] = { pieces, orientation };
  }
  return new KPattern(geometry.model, data);
}

export function expandedStickers(
  pattern: KPattern,
  geometry: SolverGeometry,
  scheme: Scheme,
): Stickers {
  const board: Stickers = Object.fromEntries(
    geometry.faces.map((face) => [face, new Array(geometry.perFace).fill(null)]),
  );
  for (const [orbit, slots] of Object.entries(geometry.orbits)) {
    const { pieces, orientation } = pattern.patternData[orbit];
    const width = slots[0].length;
    for (const [i, position] of slots.entries()) {
      const home = slots[pieces[i]];
      for (const [j, { face, index }] of position.entries()) {
        board[face][index] = scheme[home[(j + width - (orientation[i] % width)) % width].face];
      }
    }
  }
  return board;
}

function isSolved(board: Stickers, geometry: SolverGeometry): boolean {
  return geometry.faces.every((face) => board[face].every((color) => color === board[face][0]));
}

function oneTurnSolution(
  pattern: KPattern,
  geometry: SolverGeometry,
  scheme: Scheme,
): string | undefined {
  for (const face of geometry.faces) {
    const layers = [face, `2${face}`, `${face}w`];
    if (geometry.event === '555' || geometry.event === '666') layers.push(`3${face}`, `3${face}w`);
    for (const layer of layers) {
      for (const turn of [layer, `${layer}'`, `${layer}2`]) {
        if (isSolved(expandedStickers(pattern.applyMove(turn), geometry, scheme), geometry))
          return turn;
      }
    }
  }
}

export async function solveExpanded(
  board: Stickers,
  geometry: SolverGeometry,
  searchFto = localFtoSearch,
): Promise<CubeSolution> {
  const { faces, event, perFace, palette, drawings } = geometry;
  const all = faces.flatMap((face) => board[face]);
  if (all.includes(null) || faces.some((face) => board[face].length !== perFace)) {
    throw new CubeInputError(
      `Colorea las ${faces.length * perFace} pegatinas para poder calcular la solución.`,
    );
  }
  if (palette.some((color) => all.filter((sticker) => sticker === color).length !== perFace)) {
    throw new CubeInputError(
      `Usa ${perFace} pegatinas de cada uno de los ${palette.length} colores.`,
    );
  }
  if (isSolved(board, geometry)) return { moves: [], states: [board] };

  let pattern: KPattern;
  let scheme: Scheme;
  let algorithm: Alg;
  if (event === 'minx') {
    scheme = Object.fromEntries(faces.map((face) => [face, board[face][drawings[face].center]!]));
    if (new Set(Object.values(scheme)).size !== faces.length) {
      throw new CubeInputError('Cada centro del Megaminx debe tener un color diferente.');
    }
    pattern = readExpandedPattern(board, geometry, scheme);
    const { CORNERS, EDGES } = pattern.patternData;
    if (
      permutationParity(CORNERS.pieces) ||
      permutationParity(EDGES.pieces) ||
      CORNERS.orientation.reduce((sum, turn) => sum + turn, 0) % 3 ||
      EDGES.orientation.reduce((sum, turn) => sum + turn, 0) % 2
    ) {
      throw new CubeInputError(
        'La posición de las aristas o esquinas del Megaminx es imposible. Revisa sus colores.',
      );
    }
    const search = await loadSolverEngine();
    algorithm = await search.solveMegaminx(pattern).catch((error: unknown) => {
      if (
        error instanceof Error &&
        /Missing algorithm in sgs|SGS search failed/.test(error.message)
      ) {
        throw new CubeInputError(
          'El Megaminx tiene una combinación de piezas que no se puede obtener con giros.',
        );
      }
      throw error;
    });
  } else if (event === 'fto') {
    scheme = ftoScheme(board, geometry);
    const colorIndices = new Map(faces.map((face, index) => [scheme[face], index]));
    const facelets = all.map((color) => colorIndices.get(color!)!);
    // Every face turn preserves the two checkerboard sets of sticker positions.
    const matchesColorSets = facelets.every((home, index) => {
      const stickerSet = Math.floor(index / (4 * perFace));
      const colorSet = Math.floor(home / 4);
      return stickerSet === colorSet;
    });
    if (!matchesColorSets) throw new CubeInputError(invalidFto);
    pattern = readExpandedPattern(board, geometry, scheme);
    const solution = await searchFto(facelets);
    if (solution === null) throw new CubeInputError(invalidFto);
    algorithm = new Alg(solution);
  } else {
    // The middle edges and fixed centers of the 5×5 form a 3×3. Even cubes use the corner 2×2.
    const size = Math.sqrt(perFace);
    const small = event === '555' ? '333' : '222';
    const positions = event === '555' ? [0, 2, 4] : [0, size - 1];
    const projection: Stickers = Object.fromEntries(
      faces.map((face) => [
        face,
        positions.flatMap((row) => positions.map((col) => board[face][row * size + col])),
      ]),
    );
    const { centers } = await readCube(projection, small);
    scheme = centers as Scheme;
    pattern = readExpandedPattern(board, geometry, scheme);
    const single = oneTurnSolution(pattern, geometry, scheme);
    if (single) {
      return {
        moves: [new Move(single)],
        states: [board, expandedStickers(pattern.applyMove(single), geometry, scheme)],
      };
    }
    const core = (await solveCube(projection, small)).moves.map((move) => move.toString());
    const outer = core.join(' ');
    const inner = solveBigOrbits(pattern.applyAlg(outer), geometry);
    algorithm = new Alg([outer, ...inner].join(' ')).experimentalSimplify({
      cancel: { directional: 'any-direction', puzzleSpecificModWrap: 'canonical-centered' },
      puzzleSpecificSimplifyOptions: { quantumMoveOrder: () => 4 },
    });
  }
  const moves = Array.from(algorithm.expand().childAlgNodes(), (node) => new Move(node.toString()));
  const states = [board];
  let next = pattern;
  for (const move of moves) {
    next = next.applyMove(move.toString());
    states.push(expandedStickers(next, geometry, scheme));
  }
  if (!isSolved(states.at(-1)!, geometry)) {
    if (event === 'fto') throw new CubeInputError(invalidFto);
    throw new Error('La secuencia no deja el puzzle resuelto.');
  }
  return { moves, states };
}
