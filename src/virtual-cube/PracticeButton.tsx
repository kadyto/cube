import { useRef, type ComponentProps } from 'react';

type Props = Omit<ComponentProps<'button'>, 'onClick' | 'type'> & {
  onActivate: () => void;
};

// A stationary tap can still receive pointerup when Chromium suppresses the click after a drag.
export function PracticeButton({ onActivate, ...props }: Props) {
  const press = useRef<{ id: number; x: number; y: number } | null>(null);
  const handledTap = useRef(false);
  return (
    <button
      {...props}
      type="button"
      onPointerDown={(event) => {
        handledTap.current = false;
        press.current =
          event.pointerType === 'touch'
            ? { id: event.pointerId, x: event.clientX, y: event.clientY }
            : null;
      }}
      onPointerCancel={() => {
        press.current = null;
      }}
      onPointerUp={(event) => {
        const start = press.current;
        press.current = null;
        if (props.disabled || start?.id !== event.pointerId) return;
        const { clientX: x, clientY: y } = event;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          Math.hypot(x - start.x, y - start.y) > 8 ||
          x < bounds.left ||
          x > bounds.right ||
          y < bounds.top ||
          y > bounds.bottom
        )
          return;
        handledTap.current = true;
        onActivate();
      }}
      onClick={(event) => {
        if (!event.detail || !handledTap.current) onActivate();
        handledTap.current = false;
      }}
    />
  );
}
