import type { Color, Stickers } from '../../shared/cube-solver';
import {
  dot,
  rotate,
  type Vector,
  type VirtualEvent,
  type VirtualMoveName,
  type VirtualTurn,
} from '../../shared/virtual-cube';
import { puzzleGeometry, type Camera, type Sticker } from './puzzleGeometry';

type Point = { x: number; y: number };
export type VisibleSticker = Pick<Sticker, 'center' | 'moves'> & { polygon: Point[] };
type TurnPreview = { turn: VirtualTurn; angle: number };

const pigments: Record<string, [number, number, number]> = {
  white: [250, 249, 242],
  yellow: [255, 215, 54],
  green: [20, 169, 97],
  blue: [43, 114, 226],
  red: [237, 61, 71],
  orange: [255, 134, 43],
};

function projection(width: number, height: number, { yaw, pitch }: Camera) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const p = Math.sin(pitch);
  const q = Math.cos(pitch);
  const right: Vector = [c, 0, -s];
  const up: Vector = [-s * p, q, -c * p];
  const forward: Vector = [s * q, p, c * q];
  const scale = Math.min(width, height) * 0.18;
  return {
    forward,
    project: (point: Vector) => ({
      x: width / 2 + dot(point, right) * scale,
      y: height * 0.47 - dot(point, up) * scale,
    }),
  };
}

export function projectSticker(
  width: number,
  height: number,
  view: Camera,
  sticker: Pick<Sticker, 'center'>,
) {
  return projection(width, height, view).project(sticker.center);
}

export function turnFromDrag(
  event: VirtualEvent,
  view: Camera,
  sticker: Pick<Sticker, 'center' | 'moves'>,
  change: Point,
  lockedMove?: VirtualMoveName,
) {
  const { project } = projection(1, 1, view);
  const start = project(sticker.center);
  let best: { turn: VirtualTurn; distance: number } | null = null;
  for (const name of sticker.moves) {
    if (lockedMove && name !== lockedMove) continue;
    const motion = puzzleGeometry[event].motions[name]!;
    const after = project(rotate(sticker.center, motion.axis, 0.02));
    const x = after.x - start.x;
    const y = after.y - start.y;
    const length = Math.hypot(x, y);
    if (length < 0.00001) continue;
    const distance = (x * change.x + y * change.y) / length;
    if (best && Math.abs(best.distance) >= Math.abs(distance)) continue;
    best = {
      turn: { name, amount: distance < 0 ? -1 : 1 },
      distance,
    };
  }
  return best;
}

function roundedPolygon(context: CanvasRenderingContext2D, points: Point[], inset: number) {
  context.beginPath();
  for (const [index, corner] of points.entries()) {
    const before = points[(index + points.length - 1) % points.length];
    const after = points[(index + 1) % points.length];
    const startX = corner.x + (before.x - corner.x) * inset;
    const startY = corner.y + (before.y - corner.y) * inset;
    if (index === 0) context.moveTo(startX, startY);
    else context.lineTo(startX, startY);
    context.quadraticCurveTo(
      corner.x,
      corner.y,
      corner.x + (after.x - corner.x) * inset,
      corner.y + (after.y - corner.y) * inset,
    );
  }
  context.closePath();
}

export function pickSticker(stickers: VisibleSticker[], point: Point) {
  for (let index = stickers.length - 1; index >= 0; index--) {
    const { polygon } = stickers[index];
    const sides = polygon.map((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
    });
    if (sides.every((side) => side >= 0) || sides.every((side) => side <= 0))
      return stickers[index];
  }
}

function paintSticker(
  context: CanvasRenderingContext2D,
  polygon: Point[],
  color: Color | null,
  light: number,
) {
  const pigment = pigments[color ?? 'white'];
  const top = Math.min(...polygon.map(({ y }) => y));
  const bottom = Math.max(...polygon.map(({ y }) => y));
  const tone = (lighting: number) =>
    `rgb(${pigment.map((channel) => Math.round(channel * lighting)).join(',')})`;
  const finish = context.createLinearGradient(0, top, 0, bottom);
  finish.addColorStop(0, tone(light));
  finish.addColorStop(1, tone(light * 0.91));
  roundedPolygon(context, polygon, 0.1);
  context.fillStyle = finish;
  context.fill();
}

export function drawPuzzle(
  canvas: HTMLCanvasElement,
  event: VirtualEvent,
  board: Stickers,
  view: Camera,
  preview?: TurnPreview,
): VisibleSticker[] {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const context = canvas.getContext('2d');
  if (!context || !width || !height) return [];
  const pixels = Math.min(2, window.devicePixelRatio || 1);
  if (
    canvas.width !== Math.round(width * pixels) ||
    canvas.height !== Math.round(height * pixels)
  ) {
    canvas.width = Math.round(width * pixels);
    canvas.height = Math.round(height * pixels);
  }
  context.setTransform(pixels, 0, 0, pixels, 0, 0);
  context.clearRect(0, 0, width, height);
  context.save();
  context.translate(width * 0.5, height * 0.87);
  context.scale(1, 0.2);
  const radius = Math.min(width, height) * 0.41;
  const shadow = context.createRadialGradient(0, 0, 0, 0, 0, radius);
  shadow.addColorStop(0, 'rgba(24,43,33,0.22)');
  shadow.addColorStop(1, 'rgba(24,43,33,0)');
  context.fillStyle = shadow;
  context.fillRect(-radius, -radius, radius * 2, radius * 2);
  context.restore();

  const { forward, project } = projection(width, height, view);
  const { surfaces, motions } = puzzleGeometry[event];
  const motion = preview && motions[preview.turn.name];
  const visible = surfaces
    .flatMap((surface) => {
      const transform =
        motion && motion.includes(surface.position)
          ? (point: Vector) => rotate(point, motion.axis, preview!.angle)
          : (point: Vector) => point;
      const normal = transform(surface.normal);
      if (dot(normal, forward) <= 0.0001) return [];
      const corners = surface.corners.map(transform);
      const depth = corners.reduce((sum, corner) => sum + dot(corner, forward), 0) / corners.length;
      return [{ surface, normal, corners, depth, transform }];
    })
    .sort((a, b) => a.depth - b.depth);

  const hitAreas: VisibleSticker[] = [];
  for (const { surface, normal, corners, transform } of visible) {
    const light = 0.82 + Math.max(0, dot(normal, [-0.2, 0.72, 0.58])) * 0.18;
    roundedPolygon(context, corners.map(project), 0.065);
    context.fillStyle = `rgb(${Math.round(light * 30)},${Math.round(light * 35)},${Math.round(light * 32)})`;
    context.fill();
    if (surface.sticker) {
      const { face, index, center, moves } = surface.sticker;
      const polygon = surface.sticker.corners.map(transform).map(project);
      paintSticker(context, polygon, board[face][index], light);
      hitAreas.push({ center, moves, polygon });
    }
  }
  return hitAreas;
}
