import { useContext, useEffect, useRef, type PointerEvent } from "react";
import { Crosshair } from "lucide-react";
import { clamp, gridOffsetBounds } from "@/engine";
import { t } from "@/i18n";
import type { Field, Layer } from "@/model";
import { EditContext } from "./controls";

export function CanvasPositionHandle({
  layer,
  field,
  width,
  height,
  displayScale,
  setLayer,
  setField,
  cancel,
}: {
  layer: Layer;
  field?: Field;
  width: number;
  height: number;
  displayScale: number;
  setLayer: (patch: Partial<Layer>) => void;
  setField: (patch: Partial<Field>) => void;
  cancel: () => void;
}) {
  const { begin, end } = useContext(EditContext);
  const handle = useRef<HTMLButtonElement>(null);
  const drag = useRef<{
    pointerId: number;
    move: (clientX: number, clientY: number) => void;
  } | null>(null);
  useEffect(
    () => () => {
      if (drag.current) {
        drag.current = null;
        cancel();
      }
    },
    [cancel],
  );

  const { c, s, min, max } = gridOffsetBounds(layer, width, height);
  const x = field
    ? field.x * width
    : width / 2 + layer.offsetX * c - layer.offsetY * s;
  const y = field
    ? field.y * height
    : height / 2 + layer.offsetX * s + layer.offsetY * c;

  function moveBy(dx: number, dy: number) {
    if (field) {
      setField({
        x: clamp(field.x + dx / width),
        y: clamp(field.y + dy / height),
      });
      return;
    }
    const gridDx = Math.round(dx * c + dy * s);
    const gridDy = Math.round(-dx * s + dy * c);
    setLayer({
      offsetX: clamp(layer.offsetX + gridDx, min.x, max.x),
      offsetY: clamp(layer.offsetY + gridDy, min.y, max.y),
    });
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary || drag.current) return;
    e.preventDefault();
    e.stopPropagation();
    handle.current?.focus({ preventScroll: true });
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const startX = e.clientX,
      startY = e.clientY;
    // Fields also support click-to-place anywhere on the artboard.
    const dx = field ? (startX - rect.left) / displayScale - x : 0;
    const dy = field ? (startY - rect.top) / displayScale - y : 0;
    const move = (clientX: number, clientY: number) =>
      moveBy(
        dx + (clientX - startX) / displayScale,
        dy + (clientY - startY) / displayScale,
      );
    el.setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, move };
    begin();
    if (field) move(startX, startY);
  }
  function finish(el: HTMLDivElement, pointerId: number, abort: boolean) {
    if (drag.current?.pointerId !== pointerId) return;
    drag.current = null;
    if (abort) cancel();
    else end();
    if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
  }
  const label = t(field ? "Move field center" : "Move grid origin");
  return (
    <div
      className="canvas-position-control"
      style={{ pointerEvents: field ? "auto" : "none" }}
      onPointerDown={down}
      onPointerMove={(e) => {
        if (drag.current?.pointerId === e.pointerId)
          drag.current.move(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => finish(e.currentTarget, e.pointerId, false)}
      onPointerCancel={(e) => finish(e.currentTarget, e.pointerId, true)}
      onLostPointerCapture={(e) => finish(e.currentTarget, e.pointerId, true)}
      onKeyDown={(e) => {
        if (drag.current) {
          if (e.key === "Escape") {
            e.preventDefault();
            finish(e.currentTarget, drag.current.pointerId, true);
          }
          return;
        }
        const step = e.shiftKey ? 10 : 1;
        switch (e.key) {
          case "ArrowLeft":
            moveBy(-step, 0);
            break;
          case "ArrowRight":
            moveBy(step, 0);
            break;
          case "ArrowUp":
            moveBy(0, -step);
            break;
          case "ArrowDown":
            moveBy(0, step);
            break;
          default:
            return;
        }
        e.preventDefault();
      }}
    >
      <button
        type="button"
        ref={handle}
        className="field-handle"
        aria-label={label}
        title={label}
        style={{ left: x * displayScale, top: y * displayScale }}
      >
        <Crosshair size={24} aria-hidden="true" />
      </button>
    </div>
  );
}
