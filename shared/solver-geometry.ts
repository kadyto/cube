import { puzzles } from 'cubing/puzzles';
import type { KPuzzle } from 'cubing/kpuzzle';
import { colors, cubeColors, type Color, type Face, type Stickers } from './cube-solver.ts';
import { EVENTS } from './domain.js';

export type ExpandedSolverEvent = '444' | '555' | '666' | 'minx' | 'fto';
export type StickerSlot = { face: string; index: number };
type Point = [number, number];
type Tile = {
  orbit: string;
  piece: number;
  orientation: number;
  points: Point[];
  center: Point;
};
type FaceDrawing = {
  center: number;
  reference: string;
  clips?: string[];
  outline?: string;
  ratio?: number;
};
export type SolverGeometry = {
  event: ExpandedSolverEvent;
  model: KPuzzle;
  faces: string[];
  orbits: Record<string, StickerSlot[][]>;
  drawings: Record<string, FaceDrawing>;
  perFace: number;
  palette: Color[];
};

const cubeFaces: Face[] = ['U', 'L', 'F', 'R', 'B', 'D'];
const topFace: Record<Face, Face> = { U: 'B', L: 'U', F: 'U', R: 'U', B: 'U', D: 'F' };
// Match the FTO solver's two sets of four faces and its facelet numbering.
const ftoFaces = ['U', 'F', 'BR', 'BL', 'D', 'B', 'R', 'L'];
// The model's SVG uses different labels on five of the lower faces.
const minxFaces = {
  U: 'U',
  F: 'F',
  L: 'L',
  BL: 'BL',
  BR: 'BR',
  R: 'R',
  C: 'FR',
  A: 'FL',
  I: 'DL',
  BF: 'B',
  E: 'DR',
  D: 'D',
} as const;
const minxColors: Record<string, Color> = {
  U: 'white',
  F: 'green',
  L: 'purple',
  BL: 'yellow',
  BR: 'blue',
  R: 'red',
  FR: 'cream',
  FL: 'sky',
  DL: 'orange',
  B: 'lime',
  DR: 'pink',
  D: 'gray',
};

function centerOf(points: Point[]): Point {
  return [
    points.reduce((sum, [x]) => sum + x, 0) / points.length,
    points.reduce((sum, [, y]) => sum + y, 0) / points.length,
  ];
}

function readTiles(svg: string, minx: boolean): Record<string, Tile[]> {
  const drawings: Record<string, Tile[]> = {};
  for (const [, name, transform, title, face] of svg.matchAll(
    /<g(?: id="([A-Z]+)" transform="([^"]+)"[^>]*>|><title>(\w+)<\/title>)(.*?)<\/g>/gs,
  )) {
    const label = name ?? title;
    const id = minx ? minxFaces[label as keyof typeof minxFaces] : label;
    // The FTO SVG folds four faces over in its net. Read their local rows as seen from outside.
    const horizontal = transform?.includes('scale(1, -1)') ? -1 : 1;
    const tiles: Tile[] = [];
    for (const [, orbit, piece, orientation, polygon] of face.matchAll(
      /id="([A-Z0-9]+)-l(\d+)-o(\d+)"[^>]*points="([^"]+)"/g,
    )) {
      if (orbit.startsWith('CENTERS') && orientation !== '0') continue;
      const coordinates = polygon.trim().split(/\s+/).map(Number);
      const points: Point[] = [];
      for (let i = 0; i < coordinates.length; i += 2) {
        points.push([coordinates[i] * horizontal, coordinates[i + 1]]);
      }
      tiles.push({
        orbit,
        piece: Number(piece),
        orientation: Number(orientation),
        points,
        center: centerOf(points),
      });
    }
    // Facelets are ordered row by row as when the physical face is read head on.
    drawings[id] = tiles.sort(
      (a, b) =>
        Math.round(a.center[1] * 1000) - Math.round(b.center[1] * 1000) ||
        a.center[0] - b.center[0],
    );
  }
  return drawings;
}

function polygonClips(polygons: Point[][]) {
  const points = polygons.flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const xMin = Math.min(...xs);
  const yMin = Math.min(...ys);
  const width = Math.max(...xs) - xMin;
  const height = Math.max(...ys) - yMin;
  const cssPolygon = (polygon: Point[]) =>
    `polygon(${polygon.map(([x, y]) => `${(((x - xMin) / width) * 100).toFixed(3)}% ${(((y - yMin) / height) * 100).toFixed(3)}%`).join(', ')})`;
  const clips = polygons.map((polygon) => {
    const [cx, cy] = centerOf(polygon);
    return cssPolygon(polygon.map(([x, y]) => [x * 0.97 + cx * 0.03, y * 0.97 + cy * 0.03]));
  });
  return { clips, cssPolygon, ratio: width / height };
}

function pentagon(tiles: Tile[], center: Tile, top: Tile) {
  const [cx, cy] = center.center;
  const [tx, ty] = top.center;
  const angle = -Math.PI / 2 - Math.atan2(ty - cy, tx - cx);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const polygons = tiles.map((tile) =>
    tile.points.map(
      ([x, y]): Point => [(x - cx) * cos - (y - cy) * sin, (x - cx) * sin + (y - cy) * cos],
    ),
  );
  const points = polygons.flat();
  const { clips, cssPolygon, ratio } = polygonClips(polygons);
  // The five outermost points form the actual outline, including its rotation.
  const radius = Math.max(...points.map(([x, y]) => Math.hypot(x, y)));
  const rim = points
    .filter(([x, y]) => radius - Math.hypot(x, y) < 1e-5)
    .sort(([ax, ay], [bx, by]) => Math.atan2(ay, ax) - Math.atan2(by, bx));
  return { clips, outline: cssPolygon(rim), ratio };
}

function triangle(tiles: Tile[]) {
  const polygons = tiles.map(({ orbit, points }) => {
    if (orbit !== 'CENTERS') return points;
    // The SVG stores an upright template and flips each center within its row.
    const ys = points.map(([, y]) => y);
    const reflection = Math.min(...ys) + Math.max(...ys);
    return points.map(([x, y]): Point => [x, reflection - y]);
  });
  const { clips } = polygonClips(polygons);
  return { clips, outline: 'polygon(50% 0, 100% 100%, 0 100%)', ratio: 2 / Math.sqrt(3) };
}

const geometryCache = new Map<ExpandedSolverEvent, Promise<SolverGeometry>>();

export function loadSolverGeometry(event: ExpandedSolverEvent): Promise<SolverGeometry> {
  const cached = geometryCache.get(event);
  if (cached) return cached;
  const load = (async (): Promise<SolverGeometry> => {
    const loader = puzzles[EVENTS[event].puzzle];
    const [model, svg] = await Promise.all([loader.kpuzzle(), loader.svg()]);
    const minx = event === 'minx';
    const tilesByFace = readTiles(svg, minx);
    const faces = minx ? Object.values(minxFaces) : event === 'fto' ? ftoFaces : cubeFaces;
    const perFace = minx ? 11 : event === 'fto' ? 9 : Number(event[0]) ** 2;
    const orbits: SolverGeometry['orbits'] = {};
    for (const face of faces) {
      const tiles = tilesByFace[face];
      if (tiles?.length !== perFace)
        throw new Error('El dibujo del puzzle tiene una forma desconocida.');
      for (const [index, { orbit, piece, orientation }] of tiles.entries()) {
        const pieces = (orbits[orbit] ??= []);
        (pieces[piece] ??= [])[orientation] = { face, index };
      }
    }
    const drawings: SolverGeometry['drawings'] = {};
    for (const face of faces) {
      if (minx) {
        const tiles = tilesByFace[face];
        const center = tiles.find((tile) => tile.orbit === 'CENTERS')!;
        const up = tiles.find((tile) => tile.orbit === 'EDGES')!;
        const reference = orbits.EDGES[up.piece].find((slot) => slot.face !== face)!.face;
        drawings[face] = {
          center: tiles.indexOf(center),
          reference,
          ...pentagon(tiles, center, up),
        };
      } else if (event === 'fto') {
        const tiles = tilesByFace[face];
        const base = tiles[6];
        const reference = orbits.EDGES[base.piece].find((slot) => slot.face !== face)!.face;
        drawings[face] = { center: -1, reference, ...triangle(tiles) };
      } else {
        drawings[face] = { center: event === '555' ? 12 : -1, reference: topFace[face as Face] };
      }
    }
    return {
      event,
      model,
      faces,
      orbits,
      drawings,
      perFace,
      palette: minx
        ? Object.values(minxColors)
        : event === 'fto'
          ? [...colors, 'purple', 'gray']
          : colors,
    };
  })();
  geometryCache.set(event, load);
  void load.catch(() => geometryCache.delete(event));
  return load;
}

export function createExpandedStickers(geometry: SolverGeometry): Stickers {
  const preset = geometry.event === 'minx' ? minxColors : cubeColors;
  return Object.fromEntries(
    geometry.faces.map((face) => [
      face,
      Array.from({ length: geometry.perFace }, (_, i) =>
        i === geometry.drawings[face].center ? preset[face as Face] : null,
      ),
    ]),
  );
}
