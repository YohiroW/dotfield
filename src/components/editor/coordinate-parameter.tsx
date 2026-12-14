import { useContext, useEffect, useRef } from "react";
import { clamp } from "@/engine";
import { t } from "@/i18n";
import { EditContext, ParameterInput } from "./controls";

type Axis = "x" | "y";
type Coordinates = Record<Axis, number>;

export function CoordinateParameter({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: {
  label: string;
  value: Coordinates;
  min: number | Coordinates;
  max: number | Coordinates;
  step?: number;
  unit?: string;
  onChange: (axis: Axis, value: number) => void;
}) {
  const { begin, end } = useContext(EditContext);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startValue?: number;
    finish?: () => void;
  } | null>(null);

  function finishDrag() {
    drag.current?.finish?.();
    drag.current = null;
  }
  useEffect(() => finishDrag, []);

  return (
    <div
      className="coordinate-row"
      role="group"
      aria-label={unit ? `${label} (${unit})` : label}
    >
      <div className="coordinate-values">
        <span className="coordinate-name">{label}</span>
        {(["x", "y"] as const).map((axis) => {
          const axisName = axis.toUpperCase();
          const lower = typeof min === "number" ? min : min[axis];
          const upper = typeof max === "number" ? max : max[axis];
          return (
            <div className="coordinate-field" key={axis}>
              <span
                className="coordinate-handle"
                aria-hidden="true"
                title={t("Drag left or right to adjust {axis}", {
                  axis: axisName,
                })}
                onPointerDown={(event) => {
                  if (!event.isPrimary || event.button !== 0 || drag.current)
                    return;
                  event.preventDefault();
                  // Commit any typed edit before opening a separate drag transaction.
                  if (document.activeElement instanceof HTMLElement)
                    document.activeElement.blur();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  drag.current = {
                    pointerId: event.pointerId,
                    startX: event.clientX,
                  };
                }}
                onPointerMove={(event) => {
                  const gesture = drag.current;
                  if (!gesture || gesture.pointerId !== event.pointerId) return;
                  const delta = Math.round(event.clientX - gesture.startX);
                  if (gesture.startValue === undefined) {
                    if (delta === 0) return;
                    gesture.startValue = value[axis];
                    gesture.finish = end;
                    begin();
                  }
                  onChange(
                    axis,
                    clamp(gesture.startValue + delta * step, lower, upper),
                  );
                }}
                onLostPointerCapture={(event) => {
                  if (drag.current?.pointerId === event.pointerId) finishDrag();
                }}
              >
                {axisName}
              </span>
              <ParameterInput
                label={`${label} ${axisName}`}
                value={value[axis]}
                min={lower}
                max={upper}
                step={step}
                onChange={(next) => onChange(axis, next)}
              />
            </div>
          );
        })}
        {unit && <span className="coordinate-unit">{unit}</span>}
      </div>
    </div>
  );
}
