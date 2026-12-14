import {
  Minus,
  Blend,
  Target,
  Waves,
  Orbit,
  Grid2X2,
  Spline,
  CircleDot,
  Image as ImageIcon,
} from "lucide-react";
import type { FieldKind } from "@/model";
import React, { useState } from "react";
import { clamp } from "@/engine";
import { t } from "@/i18n";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
export function ToolButton({
  title,
  onClick,
  children,
  disabled = false,
  className = "",
  pressed,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  className?: string;
  pressed?: boolean;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      title={title}
      aria-label={title}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </Button>
  );
}
export const EditContext = React.createContext({
  begin: () => {},
  end: () => {},
  cancel: () => {},
});
export function ParameterInput({
  id,
  label,
  value,
  min,
  max,
  step,
  integer = false,
  precision = 3,
  disabled,
  onChange,
}: {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  integer?: boolean;
  precision?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const { begin, end, cancel } = React.useContext(EditContext);
  const [draft, setDraft] = useState<string | null>(null);
  const edit = React.useRef<{ min: number; max: number; value: number } | null>(
    null,
  );
  const bounds = edit.current ?? { min, max, value };
  const normalize = (number: number) => (integer ? Math.round(number) : number);

  return (
    <Input
      id={id}
      disabled={disabled}
      aria-label={label}
      type="number"
      value={draft ?? +value.toFixed(precision)}
      min={bounds.min}
      max={bounds.max}
      step={step}
      onFocus={() => {
        edit.current = { min, max, value };
        begin();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape") {
          edit.current = null;
          cancel();
        }
        event.currentTarget.blur();
      }}
      onBlur={(event) => {
        const session = edit.current;
        edit.current = null;
        if (session) {
          const next = clamp(
            normalize(event.currentTarget.valueAsNumber),
            session.min,
            session.max,
          );
          if (
            draft === null ||
            !Number.isFinite(next) ||
            next === session.value
          ) {
            cancel();
          } else {
            onChange(next);
            end();
          }
        }
        setDraft(null);
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        const next = normalize(e.target.valueAsNumber);
        if (Number.isFinite(next) && next >= bounds.min && next <= bounds.max) {
          onChange(next);
        }
      }}
    />
  );
}

export function NumericParameter({
  label,
  value: rawValue,
  min: rawMin,
  max: rawMax,
  step: rawStep = 1,
  onChange: change,
  suffix = "",
  percent = false,
  disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
  suffix?: string;
  percent?: boolean;
  disabled?: boolean;
}) {
  const { begin, end } = React.useContext(EditContext);
  const multiplier = percent ? 100 : 1;
  const value = rawValue * multiplier,
    min = rawMin * multiplier,
    max = rawMax * multiplier,
    step = rawStep * multiplier;
  const onChange = (n: number) => change(n / multiplier);
  const inputId = React.useId();
  return (
    <div className="range-control">
      <div className="control-heading">
        <Label htmlFor={inputId}>{label}</Label>
        <div className="number-wrap">
          <ParameterInput
            id={inputId}
            label={label}
            value={value}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={onChange}
          />
          <span>{percent ? "%" : suffix}</span>
        </div>
      </div>
      <Slider
        thumbLabel={t("{label} slider", { label })}
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onKeyUp={end}
        onBlur={end}
        onValueChange={([next]) => {
          begin();
          onChange(next);
        }}
      />
    </div>
  );
}
export function OptionField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Record<string, string>;
}) {
  return (
    <Label className="select-row">
      <span>{label}</span>
      <NativeSelect
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {Object.entries(options).map(([v, l]) => (
          <NativeSelectOption key={v} value={v}>
            {l}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Label>
  );
}

export const fieldIcons: Record<FieldKind, React.ReactNode> = {
  uniform: <Minus size={17} />,
  linear: <Blend size={17} />,
  radial: <Target size={17} />,
  waves: <Waves size={17} />,
  rings: <Orbit size={17} />,
  noise: <Grid2X2 size={17} />,
  point: <CircleDot size={17} />,
  line: <Spline size={17} />,
  photo: <ImageIcon size={17} />,
};
