import { useCallback, useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react';
import { Focus } from 'lucide-react';
import type { KPattern } from 'cubing/kpuzzle';
import type { Stickers } from '../../shared/cube-solver';
import {
  cubeMoveNames,
  cubeTurn,
  virtualStickers,
  type Axis,
  type CubeTurn,
} from '../../shared/virtual-cube';
import {
  drawCube,
  initialCamera,
  pickSticker,
  turnFromDrag,
  type VisibleSticker,
} from './cubeScene';

type Preview = { turn: CubeTurn; angle: number };
export type CubeAnimation = { prior: KPattern; turn: CubeTurn; angle: number };
export type ApplyCubeTurn = (turn: CubeTurn, angle?: number, startedAt?: number) => void;
type Gesture = {
  id: number;
  startX: number;
  startY: number;
  camera: typeof initialCamera;
  sticker?: VisibleSticker;
  axis?: Axis;
  startedAt?: number;
};

const quarterTurn = Math.PI / 2;
const clampPitch = (pitch: number) => Math.max(-1.45, Math.min(1.45, pitch));

export default function CubeViewport({
  pattern,
  animation,
  canTurn,
  descriptionId,
  onTurn,
}: {
  pattern: KPattern;
  animation?: CubeAnimation;
  canTurn: boolean;
  descriptionId: string;
  onTurn: ApplyCubeTurn;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const camera = useRef(initialCamera);
  const drag = useRef<Gesture | null>(null);
  const frame = useRef<number | null>(null);
  const stickers = useRef<VisibleSticker[]>([]);
  const scene = useRef<{ board: Stickers; preview?: Preview } | null>(null);
  const board = useMemo(() => virtualStickers(pattern), [pattern]);

  const paint = useCallback((nextBoard: Stickers, preview?: Preview) => {
    scene.current = { board: nextBoard, preview };
    if (canvas.current)
      stickers.current = drawCube(canvas.current, nextBoard, camera.current, preview);
  }, []);

  const stopAnimation = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  useLayoutEffect(() => {
    const node = canvas.current!;
    const observer = new ResizeObserver(() => {
      if (scene.current) paint(scene.current.board, scene.current.preview);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [paint]);

  useLayoutEffect(() => {
    drag.current = null;
    if (!animation || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paint(board);
      return;
    }
    const prior = virtualStickers(animation.prior);
    const target = animation.turn.direction * quarterTurn;
    const start = performance.now();
    const length = 140 * (1 - 0.55 * Math.min(1, Math.abs(animation.angle) / quarterTurn));
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / length));
      if (progress === 1) {
        frame.current = null;
        paint(board);
        return;
      }
      const angle = animation.angle + (target - animation.angle) * (1 - (1 - progress) ** 3);
      paint(prior, { turn: animation.turn, angle });
      frame.current = requestAnimationFrame(tick);
    };
    tick(start);
    return stopAnimation;
  }, [animation, board, paint, stopAnimation]);

  function pointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || drag.current) return;
    stopAnimation();
    paint(board);
    const rect = event.currentTarget.getBoundingClientRect();
    const sticker = canTurn
      ? pickSticker(stickers.current, { x: event.clientX - rect.left, y: event.clientY - rect.top })
      : undefined;
    drag.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      camera: camera.current,
      sticker,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function trackPointer(event: PointerEvent<HTMLCanvasElement>) {
    const gesture = drag.current;
    if (!gesture || event.pointerId !== gesture.id) return;
    const x = event.clientX - gesture.startX;
    const y = event.clientY - gesture.startY;
    if (!gesture.sticker) {
      camera.current = {
        yaw: gesture.camera.yaw - x * 0.012,
        pitch: clampPitch(gesture.camera.pitch + y * 0.012),
      };
      paint(board);
      return;
    }
    if (!canTurn || (gesture.axis === undefined && Math.hypot(x, y) < 8)) return;
    const choice = turnFromDrag(gesture.camera, gesture.sticker, { x, y }, gesture.axis);
    if (!choice) return;
    gesture.axis = choice.turn.axis;
    gesture.startedAt ??= performance.now();
    const distance = Math.abs(choice.distance);
    const span = Math.min(event.currentTarget.clientWidth, event.currentTarget.clientHeight);
    const angle =
      choice.turn.direction * Math.min(quarterTurn, (distance / (span * 0.22)) * quarterTurn);
    paint(board, { turn: choice.turn, angle });
    return {
      ...choice,
      angle,
      threshold: Math.max(12, span * 0.045),
      startedAt: gesture.startedAt,
    };
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const movement = trackPointer(event);
    drag.current = null;
    if (movement && Math.abs(movement.distance) >= movement.threshold) {
      onTurn(movement.turn, movement.angle, movement.startedAt);
    } else {
      paint(board);
    }
  }

  function cancelDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    paint(board);
  }

  return (
    <div className="vc-stage">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Cubo 3D"
        aria-describedby={descriptionId}
        aria-keyshortcuts="U R F D L B M E S"
        onPointerDown={pointerDown}
        onPointerMove={trackPointer}
        onPointerUp={pointerUp}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={cancelDrag}
        onKeyDown={(event) => {
          if (!canTurn || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
          const key = cubeMoveNames.find((name) => name === event.key.toUpperCase());
          if (!key) return;
          event.preventDefault();
          onTurn(cubeTurn(key, event.shiftKey));
        }}
      />
      <button
        type="button"
        className="vc-camera-reset"
        aria-label="Centrar vista"
        title="Centrar vista"
        onClick={() => {
          camera.current = initialCamera;
          drag.current = null;
          stopAnimation();
          paint(board);
        }}
      >
        <Focus size={19} aria-hidden="true" />
      </button>
    </div>
  );
}
