import React from "react";
import { ChevronDown, Upload } from "lucide-react";
import { t } from "@/i18n";
import { type Asset, type PictureLayer, type Project } from "@/model";
import { clamp } from "@/engine";
import { EditContext, NumericParameter, OptionField } from "./controls";
import { InspectorSection } from "./navigation";
import type { ReplacementSizing } from "@/picture-transform";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
export function PictureInspector({
  layer: l,
  asset,
  project,
  change,
  fit,
  replace,
  busy,
}: {
  layer: PictureLayer;
  asset: Asset;
  project: Project;
  change: (patch: Partial<PictureLayer>) => void;
  fit: (cover: boolean) => void;
  replace: (sizing: ReplacementSizing) => void;
  busy: boolean;
}) {
  const { begin, end } = React.useContext(EditContext);
  return (
    <>
      <InspectorSection title={t("Image")} defaultOpen>
        <div className="picture-preview checker">
          <img src={asset.data} alt={asset.name} />
        </div>
        <p className="jitter-help">
          {t("{width} × {height} px · Original color and alpha", {
            width: asset.width,
            height: asset.height,
          })}
        </p>
        <div className="mt-3 flex">
          <Button
            variant="outline"
            className="flex-1 rounded-r-none"
            title={t("Fit proportionally in current frame")}
            disabled={busy || l.locked}
            onClick={() => replace("fit")}
          >
            <Upload size={14} />
            {t("Replace image")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="rounded-l-none border-l-0"
                aria-label={t("Replacement sizing")}
                title={t("Replacement sizing")}
                disabled={busy || l.locked}
              >
                <ChevronDown size={14} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => replace("fit")}>
                {t("Fit proportionally in current frame")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => replace("keep-dimensions")}>
                {t("Keep current width and height")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <Label className="check-row">
          <span>{t("Lock image")}</span>
          <Checkbox
            aria-label={t("Lock image")}

            checked={l.locked}
            onCheckedChange={(checked) => change({ locked: checked === true })}
          />
        </Label>
        <p className="jitter-help">
          {l.locked
            ? t("Image placement is locked. Other layers are still editable.")
            : t("Drag the selected image or enter an exact position.")}
        </p>
      </InspectorSection>
      <InspectorSection title={t("Transform")} defaultOpen>
        <fieldset className="jitter-controls" disabled={l.locked}>
          <div className="dimension-row">
            {(["x", "y"] as const).map((key) => (
              <Label key={key}>
                <span>{key.toUpperCase()}</span>
                <Input
                  aria-label={t("Image center {axis}", {
                    axis: key.toUpperCase(),
                  })}
                  type="number"
                  value={+l[key].toFixed(2)}
                  min={-1000000}
                  max={1000000}
                  onFocus={begin}
                  onBlur={end}
                  onChange={(e) => {
                    if (
                      e.target.value !== "" &&
                      Number.isFinite(e.target.valueAsNumber)
                    )
                      change({
                        [key]: clamp(e.target.valueAsNumber, -1000000, 1000000),
                      });
                  }}
                />
              </Label>
            ))}
          </div>
          <NumericParameter
            disabled={l.locked}
            label={t("Image scale")}
            value={l.scaleX * 100}
            min={Math.max(0.01, (0.01 * l.scaleX) / l.scaleY)}
            max={Math.min(
              Math.max(1000, Math.ceil(l.scaleX * 100)),
              1000000,
              (1000000 * l.scaleX) / l.scaleY,
            )}
            step={0.1}
            suffix="%"
            onChange={(v) =>
              change({
                scaleX: v / 100,
                scaleY: (l.scaleY * (v / 100)) / l.scaleX,
              })
            }
          />
          <div className="dimension-row picture-dimensions">
            {(["width", "height"] as const).map((axis, i) => (
              <Label key={axis}>
                <span>{i ? t("H") : t("W")}</span>
                <Input
                  aria-label={i ? t("Image height") : t("Image width")}
                  type="number"
                  value={+(asset[axis] * (i ? l.scaleY : l.scaleX)).toFixed(2)}
                  min={Math.max(0.5, asset[axis] * 0.0001)}
                  max={Math.min(1000000, asset[axis] * 10000)}
                  step={1}
                  onFocus={begin}
                  onBlur={end}
                  onChange={(e) => {
                    if (
                      e.target.value !== "" &&
                      Number.isFinite(e.target.valueAsNumber)
                    ) {
                      const size = clamp(
                        e.target.valueAsNumber,
                        Math.max(0.5, asset[axis] * 0.0001),
                        Math.min(1000000, asset[axis] * 10000),
                      );
                      change(
                        i
                          ? { scaleY: size / asset.height }
                          : { scaleX: size / asset.width },
                      );
                    }
                  }}
                />
              </Label>
            ))}
          </div>
          <Button
            variant="outline"
            className="mt-3 w-full whitespace-normal"
            title={t(
              "Restore the original aspect ratio and fit size, keeping position and rotation",
            )}
            onClick={() => {
              const scale = Math.min(
                project.width / asset.width,
                project.height / asset.height,
              );
              change({ scaleX: scale, scaleY: scale });
            }}
          >
            {t("Reset size")}
          </Button>
          <p className="jitter-help">
            {t(
              "Drag an edge to stretch, or a corner to keep proportions. Hold Shift while dragging an edge to keep proportions. Press Esc to cancel. Reset size restores the original ratio and fit without moving the image.",
            )}
          </p>
          <NumericParameter
            disabled={l.locked}
            label={t("Image rotation")}
            value={l.rotation}
            min={-180}
            max={180}
            suffix="°"
            onChange={(v) => change({ rotation: v })}
          />
          <div className="picture-placement">
            <Button
              variant="outline"
              onClick={() =>
                change({ x: project.width / 2, y: project.height / 2 })
              }
            >
              {t("Center image")}
            </Button>
            <Button variant="outline" onClick={() => fit(false)}>
              {t("Fit canvas")}
            </Button>
            <Button variant="outline" onClick={() => fit(true)}>
              {t("Fill canvas")}
            </Button>
          </div>
        </fieldset>
      </InspectorSection>
      <InspectorSection title={t("Appearance and export")} defaultOpen>
        <NumericParameter
          label={t("Image opacity")}
          percent
          value={l.opacity}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => change({ opacity: v })}
        />
        <OptionField
          label={t("Image blend")}
          value={l.blend}
          onChange={(v) => change({ blend: v as PictureLayer["blend"] })}
          options={{
            normal: t("Normal"),
            multiply: t("Multiply"),
            screen: t("Screen"),
          }}
        />
        <Label className="check-row">
          <span>{t("Include in export")}</span>
          <Checkbox
            aria-label={t("Include in export")}

            checked={l.exportEnabled}
            onCheckedChange={(checked) =>
              change({ exportEnabled: checked === true })
            }
          />
        </Label>
        <p className="jitter-help">
          {l.exportEnabled
            ? t(
                "Included in exports when visible. SVG embeds the full-color image.",
              )
            : t(
                "Shown only in the workspace. Excluded from PNG and SVG exports, but kept in the project.",
              )}
        </p>
      </InspectorSection>
    </>
  );
}
