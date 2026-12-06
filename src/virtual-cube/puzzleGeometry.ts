import { solverLayouts, type Face } from '../../shared/cube-solver.ts';
import {
  cubeFrames,
  dot,
  stickerIndex,
  type Vector,
  type VirtualEvent,
  type VirtualMoveName,
} from '../../shared/virtual-cube.ts';

export type Camera = { yaw: number; pitch: number };
export type Sticker = {
  face: Face;
  index: number;
  center: Vector;
  corners: Vector[];
  moves: VirtualMoveName[];
};
type Surface = { position: Vector; normal: Vector; corners: Vector[]; sticker?: Sticker };
type Motion = { axis: Vector; includes: (position: Vector) => boolean };
type Geometry = {
  camera: Camera;
  angle: number;
  surfaces: Surface[];
  motions: Partial<Record<VirtualMoveName, Motion>>;
};

const axes = [0, 1, 2] as const;
const cubeLayers = [
  ['L', 'M', 'R'],
  ['D', 'E', 'U'],
  ['B', 'S', 'F'],
] as const;
const cubeFaces = Object.keys(cubeFrames) as Face[];

function average(points: Vector[]): Vector {
  return axes.map(
    (axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length,
  ) as Vector;
}

function tangentQuad(
  position: Vector,
  { axis, side, right, down }: (typeof cubeFrames)[Face],
  depth: number,
  half: number,
): Vector[] {
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([col, row]) => {
    const point = axes.map((i) => position[i] + half * (col * right[i] + row * down[i])) as Vector;
    point[axis] += side * depth;
    return point;
  });
}

function cubeGeometry(size: 2 | 3): Geometry {
  const centers = size === 2 ? [-0.75, 0.75] : [-1, 0, 1];
  const half = 1.5 / size;
  const motions: Geometry['motions'] = {};
  for (const [axis, moves] of cubeLayers.entries()) {
    for (const [i, name] of moves.entries()) {
      if (size === 2 && i === 1) continue;
      const direction: Vector = [0, 0, 0];
      // The middle slices follow L, D and F respectively.
      direction[axis] = i === 2 || name === 'S' ? -1 : 1;
      motions[name] = {
        axis: direction,
        includes: (position) => Math.sign(position[axis]) === i - 1,
      };
    }
  }
  const surfaces = centers.flatMap((x) =>
    centers.flatMap((y) =>
      centers.flatMap((z) => {
        if (!x && !y && !z) return [];
        const position: Vector = [x, y, z];
        return cubeFaces.map((face) => {
          const frame = cubeFrames[face];
          const normal: Vector = [0, 0, 0];
          normal[frame.axis] = frame.side;
          const corners = tangentQuad(position, frame, half * 0.964, half * 0.964);
          if (position[frame.axis] !== centers[frame.side === 1 ? centers.length - 1 : 0]) {
            return { position, normal, corners };
          }
          const stickerCorners = tangentQuad(position, frame, half * 0.978, half * 0.836);
          const moves = axes
            .filter((axis) => axis !== frame.axis)
            .map((axis) => cubeLayers[axis][Math.sign(position[axis]) + 1]);
          return {
            position,
            normal,
            corners,
            sticker: {
              face,
              index: stickerIndex(face, position, size),
              center: average(stickerCorners),
              corners: stickerCorners,
              moves,
            },
          };
        });
      }),
    ),
  );
  return { camera: { yaw: 0.57, pitch: 0.53 }, angle: Math.PI / 2, surfaces, motions };
}

const pyramidVertices = [
  { name: 'U', opposite: 'D', axis: [0, 1, 0] },
  { name: 'L', opposite: 'R', axis: [-Math.sqrt(2 / 3), -1 / 3, Math.sqrt(2) / 3] },
  { name: 'R', opposite: 'L', axis: [Math.sqrt(2 / 3), -1 / 3, Math.sqrt(2) / 3] },
  { name: 'B', opposite: 'F', axis: [0, -1 / 3, -Math.sqrt(8) / 3] },
] satisfies { name: VirtualMoveName; opposite: Face; axis: Vector }[];
const pyramidRadius = 2.26;
type Orbit = 'CORNERS' | 'CORNERS2' | 'EDGES';
type Cell = { points: number[][]; orbit?: Orbit };

function pyramidGeometry(): Geometry {
  const vertices = pyramidVertices.map((_, i) => pyramidVertices.map((__, j) => (i === j ? 1 : 0)));
  const edgePairs = vertices.flatMap((a, i) =>
    vertices.slice(i + 1).map((b) => a.map((value, j) => value + b[j])),
  );
  const cells: Cell[] = [
    // At division three, the four tips and six edges are tetrahedra on the lattice.
    ...vertices.map((vertex) => ({
      points: vertices.map((offset) => vertex.map((value, i) => 2 * value + offset[i])),
      orbit: 'CORNERS2' as const,
    })),
    ...edgePairs.map((edge) => ({
      points: vertices.map((offset) => edge.map((value, i) => value + offset[i])),
      orbit: 'EDGES' as const,
    })),
    // The four axial pieces are octahedra. One inverted tetrahedron closes the core.
    ...vertices.map((vertex) => ({
      points: edgePairs.map((offset) => vertex.map((value, i) => value + offset[i])),
      orbit: 'CORNERS' as const,
    })),
    { points: vertices.map((vertex) => vertex.map((value) => 1 - value)) },
  ];

  const motions: Geometry['motions'] = {};
  for (const { name, axis } of pyramidVertices) {
    const clockwise = axis.map((value) => -value) as Vector;
    // These cuts lie one and two thirds of the way from the opposite face to the apex.
    motions[name] = {
      axis: clockwise,
      includes: (position) => dot(axis, position) > pyramidRadius / 9,
    };
    motions[name.toLowerCase() as VirtualMoveName] = {
      axis: clockwise,
      includes: (position) => dot(axis, position) > (5 * pyramidRadius) / 9,
    };
  }
  const pointFor = (weights: number[]) =>
    axes.map(
      (axis) =>
        (pyramidVertices.reduce((sum, vertex, i) => sum + weights[i] * vertex.axis[axis], 0) *
          pyramidRadius) /
        3,
    ) as Vector;
  const surfaces = cells.flatMap(({ points, orbit }): Surface[] => {
    const position = average(points.map(pointFor));
    const outside = pyramidVertices.filter((_, i) => points.filter((p) => p[i] === 0).length === 3);
    const slots =
      orbit &&
      solverLayouts.pyram.orbits[orbit]!.find(
        (candidate) =>
          candidate.length === outside.length &&
          candidate.every(([face]) => outside.some((vertex) => vertex.opposite === face)),
      );
    if (orbit && !slots) throw new Error('No se pudo alinear la geometría del Pyraminx.');
    const moves = pyramidVertices
      .map(({ name }) => (orbit === 'CORNERS2' ? (name.toLowerCase() as VirtualMoveName) : name))
      .filter((name) => motions[name]!.includes(position));
    return pyramidVertices.flatMap(({ opposite, axis }, vertex) => {
      const levels = points.map((point) => point[vertex]);
      return ([-1, 1] as const).flatMap((side): Surface[] => {
        const level = side === -1 ? Math.min(...levels) : Math.max(...levels);
        const triangle = points.filter((point) => point[vertex] === level);
        if (triangle.length !== 3) return [];
        const normal = axis.map((value) => value * side) as Vector;
        const corners = triangle.map(
          (weights) =>
            pointFor(weights).map(
              (value, coordinate) => position[coordinate] + (value - position[coordinate]) * 0.965,
            ) as Vector,
        );
        const slot = level === 0 && slots ? slots.find(([face]) => face === opposite) : undefined;
        if (!slot) return [{ position, normal, corners }];
        const center = average(corners);
        const stickerCorners = corners.map(
          (point) =>
            point.map(
              (value, i) => center[i] + (value - center[i]) * 0.87 + normal[i] * 0.008,
            ) as Vector,
        );
        return [
          {
            position,
            normal,
            corners,
            sticker: {
              face: opposite,
              index: Number(slot[1]) - 1,
              center: average(stickerCorners),
              corners: stickerCorners,
              moves,
            },
          },
        ];
      });
    });
  });
  return { camera: { yaw: 0.49, pitch: 0.17 }, angle: (2 * Math.PI) / 3, surfaces, motions };
}

export const puzzleGeometry: Record<VirtualEvent, Geometry> = {
  333: cubeGeometry(3),
  222: cubeGeometry(2),
  pyram: pyramidGeometry(),
};
