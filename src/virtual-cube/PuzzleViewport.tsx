import { useCallback, useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react';
import { Focus, Move } from 'lucide-react';
import type { KPattern } from 'cubing/kpuzzle';
import type { Stickers } from '../../shared/cube-solver';
import {
  virtualMoveNames,
  virtualStickers,
  type VirtualEvent,
  type VirtualMoveName,
  type VirtualTurn,
} from '../../shared/virtual-cube';
import { puzzleGeometry, type Camera } from './puzzleGeometry';
import { drawPuzzle, pickSticker, turnFromDrag, type VisibleSticker } from './puzzleScene';
import { PracticeButton } from './PracticeButton';

type Preview = { turn: VirtualTurn; angle: number };
export type PuzzleAnimation = { prior: KPattern; turn: VirtualTurn; angle: number };
export type ApplyPuzzleTurn = (turn: VirtualTurn, angle?: number, startedAt?: number) => void;
type PointerStart = {
  id: number;
  startX: number;
  startY: number;
};
type TurnGesture = PointerStart & {
  sticker: VisibleSticker;
  move?: VirtualMoveName;
  startedAt?: number;
};
type CameraGesture = PointerStart & { camera: Camera; moved: boolean };

const clampPitch = (pitch: number) => Math.max(-1.45, Math.min(1.45, pitch));

export default function PuzzleViewport({
  event,
  pattern,
  animation,
  canTurn,
  descriptionId,
  onTurn,
}: {
  event: VirtualEvent;
  pattern: KPattern;
  animation?: PuzzleAnimation;
  canTurn: boolean;
  descriptionId: string;
  onTurn: ApplyPuzzleTurn;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { camera: initialCamera, angle: turnAngle } = puzzleGeometry[event];
  const camera = useRef(initialCamera);
  const drag = useRef<TurnGesture | null>(null);
  const cameraDrag = useRef<CameraGesture | null>(null);
  const frame = useRef<number | null>(null);
  const stickers = useRef<VisibleSticker[]>([]);
  const scene = useRef<{ board: Stickers; preview?: Preview } | null>(null);
  const board = useMemo(() => virtualStickers(pattern, event), [pattern, event]);

  const paint = useCallback(
    (nextBoard: Stickers, preview?: Preview) => {
      scene.current = { board: nextBoard, preview };
      if (canvas.current)
        stickers.current = drawPuzzle(canvas.current, event, nextBoard, camera.current, preview);
    },
    [event],
  );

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
    const prior = virtualStickers(animation.prior, event);
    const target = animation.turn.amount * turnAngle;
    const start = performance.now();
    const length = 140 * (1 - 0.55 * Math.min(1, Math.abs(animation.angle) / turnAngle));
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
  }, [animation, board, event, paint, stopAnimation, turnAngle]);

  function stickerUnder(pointer: PointerEvent<HTMLCanvasElement>) {
    const rect = pointer.currentTarget.getBoundingClientRect();
    return pickSticker(stickers.current, {
      x: pointer.clientX - rect.left,
      y: pointer.clientY - rect.top,
    });
  }

  function pointerDown(pointer: PointerEvent<HTMLCanvasElement>) {
    if (!canTurn || pointer.button !== 0 || drag.current || cameraDrag.current) return;
    stopAnimation();
    paint(board);
    const sticker = stickerUnder(pointer);
    if (!sticker) return;
    drag.current = {
      id: pointer.pointerId,
      startX: pointer.clientX,
      startY: pointer.clientY,
      sticker,
    };
    pointer.currentTarget.style.cursor = 'grabbing';
    pointer.currentTarget.setPointerCapture(pointer.pointerId);
  }

  function trackPointer(pointer: PointerEvent<HTMLCanvasElement>) {
    const gesture = drag.current;
    if (!gesture || pointer.pointerId !== gesture.id || !canTurn) return;
    const x = pointer.clientX - gesture.startX;
    const y = pointer.clientY - gesture.startY;
    if (!gesture.move && Math.hypot(x, y) < 8) return;
    const choice = turnFromDrag(event, camera.current, gesture.sticker, { x, y }, gesture.move);
    if (!choice) return;
    gesture.move = choice.turn.name;
    gesture.startedAt ??= performance.now();
    const distance = Math.abs(choice.distance);
    const span = Math.min(pointer.currentTarget.clientWidth, pointer.currentTarget.clientHeight);
    const angle = choice.turn.amount * Math.min(turnAngle, (distance / (span * 0.22)) * turnAngle);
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
    event.currentTarget.style.cursor = 'default';
    if (movement && Math.abs(movement.distance) >= movement.threshold) {
      onTurn(movement.turn, movement.angle, movement.startedAt);
    } else {
      paint(board);
    }
  }

  function cancelDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.style.cursor = 'default';
    paint(board);
  }

  function updateCamera(next: Camera) {
    camera.current = { ...next, pitch: clampPitch(next.pitch) };
    stopAnimation();
    paint(board);
  }

  function trackCamera(pointer: PointerEvent<HTMLButtonElement>) {
    const gesture = cameraDrag.current;
    if (!gesture || gesture.id !== pointer.pointerId) return;
    const x = pointer.clientX - gesture.startX;
    const y = pointer.clientY - gesture.startY;
    if (!gesture.moved && Math.hypot(x, y) < 5) return;
    gesture.moved = true;
    updateCamera({ yaw: gesture.camera.yaw - x * 0.012, pitch: gesture.camera.pitch + y * 0.012 });
  }

  const canvasLabel = event === 'pyram' ? 'Pyraminx 3D' : 'Cubo 3D';
  const names: readonly VirtualMoveName[] = virtualMoveNames[event];
  return (
    <div className="vc-stage">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label={canvasLabel}
        aria-describedby={descriptionId}
        aria-keyshortcuts={event === 'pyram' ? 'U L R B 1 2 3 4' : names.join(' ')}
        onPointerDown={pointerDown}
        onPointerMove={(pointer) => {
          if (drag.current) {
            trackPointer(pointer);
          } else if (pointer.pointerType === 'mouse') {
            pointer.currentTarget.style.cursor =
              canTurn && stickerUnder(pointer) ? 'grab' : 'default';
          }
        }}
        onPointerUp={pointerUp}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={cancelDrag}
        onKeyDown={(keyEvent) => {
          if (
            !canTurn ||
            keyEvent.ctrlKey ||
            keyEvent.metaKey ||
            keyEvent.altKey ||
            keyEvent.repeat
          )
            return;
          // On Pyraminx, 1–4 turn the tips in U, L, R, B order.
          const digit = event === 'pyram' ? /^Digit([1-4])$/.exec(keyEvent.code) : null;
          const key = digit
            ? names[3 + Number(digit[1])]
            : names.find((name) => name === keyEvent.key.toUpperCase());
          if (!key) return;
          keyEvent.preventDefault();
          onTurn({ name: key, amount: keyEvent.shiftKey ? -1 : 1 });
        }}
      />
      <div className="vc-camera" role="group" aria-label="Perspectiva">
        <span aria-hidden="true">Vista</span>
        <button
          type="button"
          className="vc-camera-move"
          aria-label="Mover vista"
          title="Arrastra para orientar la vista"
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
          onPointerDown={(pointer) => {
            if (pointer.button !== 0 || drag.current || cameraDrag.current) return;
            cameraDrag.current = {
              id: pointer.pointerId,
              startX: pointer.clientX,
              startY: pointer.clientY,
              camera: camera.current,
              moved: false,
            };
            pointer.currentTarget.setPointerCapture(pointer.pointerId);
          }}
          onPointerMove={trackCamera}
          onPointerUp={(pointer) => {
            if (cameraDrag.current?.id !== pointer.pointerId) return;
            trackCamera(pointer);
            if (!cameraDrag.current.moved)
              updateCamera({ ...camera.current, yaw: camera.current.yaw + Math.PI / 4 });
            cameraDrag.current = null;
          }}
          onPointerCancel={() => {
            cameraDrag.current = null;
          }}
          onLostPointerCapture={() => {
            cameraDrag.current = null;
          }}
          onClick={(click) => {
            if (!click.detail && !drag.current)
              updateCamera({ ...camera.current, yaw: camera.current.yaw + Math.PI / 4 });
          }}
          onKeyDown={(keyEvent) => {
            const step = 0.24;
            const motion = {
              ArrowLeft: [-step, 0],
              ArrowRight: [step, 0],
              ArrowUp: [0, step],
              ArrowDown: [0, -step],
            };
            const direction = motion[keyEvent.key as keyof typeof motion];
            if (!direction || drag.current) return;
            keyEvent.preventDefault();
            updateCamera({
              yaw: camera.current.yaw + direction[0],
              pitch: camera.current.pitch + direction[1],
            });
          }}
        >
          <Move size={19} aria-hidden="true" />
        </button>
        <PracticeButton
          aria-label="Centrar vista"
          title="Centrar vista"
          onActivate={() => {
            drag.current = null;
            updateCamera(initialCamera);
          }}
        >
          <Focus size={19} aria-hidden="true" />
        </PracticeButton>
      </div>
    </div>
  );
}
