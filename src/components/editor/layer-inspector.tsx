import { PatternPicker } from "./pattern-picker";
import { shapeNames } from "@/shapes";
import { SelectionList } from "./selection-list";
import { CoordinateParameter } from "./coordinate-parameter";
import { useContext } from "react";
import { t, localizedName } from "@/i18n";
import { gridOffsetBounds } from "@/engine";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  EditContext,
  NumericParameter,
  OptionField,
  ParameterInput,
} from "./controls";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import {
  defaultSpiral,
  gridNames,
  type Asset,
  type Layer,
  type Project,
} from "@/model";
import { Check, Plus, RotateCcw, Shuffle } from "lucide-react";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { InspectorSection } from "./navigation";
import { AssetPreview, AssetThumbnail } from "./previews";

export function LayerInspector({
  active,
  project,
  asset,
  busy,
  setLayer,
  apply,
  crop,
  importPattern,
}: {
  active: Layer;
  project: Project;
  asset: Asset | undefined;
  busy: boolean;
  setLayer: (patch: Partial<Layer>) => void;
  apply: (edit: (draft: Project) => void) => void;
  crop: () => void;
  importPattern: () => void;
}) {
  const { begin, end } = useContext(EditContext);
  const spiral = active.spiral ?? defaultSpiral();
  const patterns = project.assets.filter((item) => item.purpose !== "picture");
  const selectedAsset = active.shape === "custom" ? asset : undefined;
  const patternName = selectedAsset?.name || t(shapeNames[active.shape]);
  const rectangular = active.grid === "square" || active.grid === "hex";
  const offsetBounds = gridOffsetBounds(active, project.width, project.height);
  return (
    <>
      <InspectorSection title={t("Pattern")} summary={patternName} defaultOpen>
        <PatternPicker
          shape={active.shape}
          onSelect={(shape) => setLayer({ shape })}
        />
        <InspectorSection
          nested
          title={t("Pattern library ({count})", { count: patterns.length })}
          action={
            <Button
              variant="ghost"
              size="sm"
              className="pattern-import"
              aria-label={t("Import pattern…")}
              onClick={importPattern}
              disabled={busy}
            >
              <Plus size={14} aria-hidden="true" />
              {t("Import…")}
            </Button>
          }
        >
          {patterns.length ? (
            <SelectionList
              label={t("Pattern library")}
              className="pattern-assets"
              value={selectedAsset?.id ?? ""}
              onSelect={(assetId) => setLayer({ assetId, shape: "custom" })}
            >
              {patterns.map((item) => (
                <ToggleGroupItem
                  key={item.id}
                  value={item.id}
                  data-row-id={item.id}
                  title={item.name || t("Custom")}
                  className="pattern-asset"
                >
                  <AssetThumbnail asset={item} color={active.color} />
                  <span className="truncate">{item.name || t("Custom")}</span>
                  {item.id === selectedAsset?.id && (
                    <Check size={15} aria-hidden="true" />
                  )}
                </ToggleGroupItem>
              ))}
            </SelectionList>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("Import an SVG or transparent PNG.")}
            </p>
          )}
          {active.shape === "custom" && asset && (
            <>
              <AssetPreview asset={asset} color={active.color} />
              <div className="field-reorder">
                <Button variant="outline" disabled={busy} onClick={crop}>
                  {t("Trim transparent padding")}
                </Button>
                {asset.crop && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      apply((p) => {
                        const index = p.assets.findIndex(
                          (a) => a.id === asset.id,
                        );
                        if (index >= 0) {
                          const restored = { ...p.assets[index] };
                          delete restored.crop;
                          p.assets[index] = restored;
                        }
                      })
                    }
                  >
                    {t("Restore")}
                  </Button>
                )}
              </div>
            </>
          )}
        </InspectorSection>
        <NumericParameter
          label={t("Pattern rotation")}
          value={active.rotation}
          min={-180}
          max={180}
          suffix="°"
          onChange={(v) => setLayer({ rotation: v })}
        />
      </InspectorSection>
      <InspectorSection title={t("Grid")} defaultOpen>
        <ToggleGroup
          type="single"
          aria-label={t("Grid")}
          className="grid-picker"
          value={active.grid}
          onValueChange={(grid) => {
            if (grid === "spiral") setLayer({ grid, spiral });
            else if (Object.hasOwn(gridNames, grid))
              setLayer({ grid: grid as Layer["grid"] });
          }}
        >
          {Object.entries(gridNames).map(([value, label]) => (
            <ToggleGroupItem key={value} value={value}>
              {t(label)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {(active.grid === "sunflower" || active.grid === "concentric") && (
          <NumericParameter
            label={t("Radius (% of short side)")}
            value={active.radialRadius ?? 0.45}
            percent
            min={0.05}
            max={0.75}
            step={0.01}
            onChange={(radialRadius) => setLayer({ radialRadius })}
          />
        )}
        {active.grid === "spiral" && (
          <>
            <NumericParameter
              label={t("Turns")}
              value={spiral.turns}
              min={1}
              max={16}
              step={0.25}
              onChange={(turns) => setLayer({ spiral: { ...spiral, turns } })}
            />
            <NumericParameter
              label={t("Radius (% of short side)")}
              value={spiral.radius}
              percent
              min={0.05}
              max={0.75}
              step={0.01}
              onChange={(radius) => setLayer({ spiral: { ...spiral, radius } })}
            />
            <Label className="check-row">
              <span>{t("Follow tangent")}</span>
              <Checkbox
                checked={spiral.followTangent}
                aria-label={t("Follow tangent")}
                onCheckedChange={(v) =>
                  setLayer({ spiral: { ...spiral, followTangent: v === true } })
                }
              />
            </Label>
          </>
        )}
        <NumericParameter
          label={t(rectangular ? "Grid spacing" : "Point spacing")}
          value={active.spacing}
          min={4}
          max={120}
          suffix="px"
          onChange={(v) => setLayer({ spacing: v })}
        />
        <NumericParameter
          label={t(rectangular ? "Grid angle" : "Start angle")}
          value={active.angle}
          min={-180}
          max={180}
          suffix="°"
          onChange={(v) => setLayer({ angle: v })}
        />
        <CoordinateParameter
          label={t("Position offset")}
          value={{ x: active.offsetX, y: active.offsetY }}
          min={offsetBounds.min}
          max={offsetBounds.max}
          unit="px"
          onChange={(axis, value) =>
            setLayer(axis === "x" ? { offsetX: value } : { offsetY: value })
          }
        />
        <Button
          variant="outline"
          className="mt-3 w-full whitespace-normal"
          disabled={!(active.offsetX || active.offsetY)}
          onClick={() => setLayer({ offsetX: 0, offsetY: 0 })}
        >
          <RotateCcw size={13} />
          {t("Reset grid origin")}
        </Button>
      </InspectorSection>
      <InspectorSection title={t("Dot size")} defaultOpen>
        <NumericParameter
          label={t("Minimum size")}
          value={active.min}
          min={0}
          max={120}
          suffix="px"
          onChange={(v) => setLayer({ min: v, max: Math.max(v, active.max) })}
        />
        <NumericParameter
          label={t("Maximum size")}
          value={active.max}
          min={0}
          max={160}
          suffix="px"
          onChange={(v) => setLayer({ max: v, min: Math.min(v, active.min) })}
        />
        <NumericParameter
          label={t("Tone curve")}
          value={active.gamma}
          min={0.1}
          max={4}
          step={0.05}
          onChange={(v) => setLayer({ gamma: v })}
        />
      </InspectorSection>
      <InspectorSection title={t("Appearance")} defaultOpen>
        <Label className="color-row">
          <span>{t("Layer color")}</span>
          <div>
            <Input
              aria-label={t("Layer color")}
              type="color"
              value={active.color}
              onFocus={begin}
              onBlur={end}
              onChange={(e) => setLayer({ color: e.target.value })}
            />
            <code>{active.color.toUpperCase()}</code>
          </div>
        </Label>
        <NumericParameter
          label={t("Opacity")}
          percent
          value={active.opacity}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => setLayer({ opacity: v })}
        />
        <OptionField
          label={t("Layer blend")}
          value={active.blend}
          onChange={(v) => setLayer({ blend: v as Layer["blend"] })}
          options={{
            normal: t("Normal"),
            multiply: t("Multiply"),
            screen: t("Screen"),
          }}
        />
      </InspectorSection>
      <InspectorSection
        title={t("Image contour")}
        defaultOpen={!!active.attachment}
      >
        <Label className="check-row">
          <span>{t("Source image")}</span>
          <NativeSelect
            aria-label={t("Linked image")}
            value={active.attachment?.pictureId ?? ""}
            onChange={(e) =>
              setLayer({
                attachment: e.target.value
                  ? {
                      pictureId: e.target.value,
                      offsetX: active.attachment?.offsetX ?? 0,
                      offsetY: active.attachment?.offsetY ?? 0,
                      mode: active.attachment?.mode ?? "halo",
                      spread: active.attachment?.spread ?? 12,
                      feather: active.attachment?.feather ?? 60,
                    }
                  : undefined,
              })
            }
          >
            <NativeSelectOption value="">{t("None")}</NativeSelectOption>
            {active.attachment &&
              !project.layers.some(
                (l) => l.id === active.attachment!.pictureId,
              ) && (
                <NativeSelectOption value={active.attachment.pictureId}>
                  {t("Image deleted")}
                </NativeSelectOption>
              )}
            {project.layers
              .filter((l) => l.kind === "image")
              .map((l) => (
                <NativeSelectOption key={l.id} value={l.id}>
                  {localizedName(l)}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        </Label>
        {active.attachment && (
          <>
            <Label className="check-row">
              <span>{t("Mode")}</span>
              <NativeSelect
                aria-label={t("Contour mode")}
                value={active.attachment.mode}
                onChange={(e) =>
                  setLayer({
                    attachment: {
                      ...active.attachment!,
                      mode: e.target.value as "inside" | "halo",
                    },
                  })
                }
              >
                <NativeSelectOption value="halo">
                  {t("Outer halo")}
                </NativeSelectOption>
                <NativeSelectOption value="inside">
                  {t("Clip inside")}
                </NativeSelectOption>
              </NativeSelect>
            </Label>
            <CoordinateParameter
              label={t("Contour offset")}
              value={{
                x: active.attachment.offsetX ?? 0,
                y: active.attachment.offsetY ?? 0,
              }}
              min={-4096}
              max={4096}
              unit="px"
              onChange={(axis, value) =>
                setLayer({
                  attachment: {
                    ...active.attachment!,
                    [axis === "x" ? "offsetX" : "offsetY"]: value,
                  },
                })
              }
            />
            <Button
              variant="outline"
              className="mt-3 w-full whitespace-normal"
              disabled={
                !(active.attachment.offsetX || active.attachment.offsetY)
              }
              onClick={() =>
                setLayer({
                  attachment: {
                    ...active.attachment!,
                    offsetX: 0,
                    offsetY: 0,
                  },
                })
              }
            >
              <RotateCcw size={13} />
              {t("Reset contour offset")}
            </Button>
            {active.attachment.mode === "halo" && (
              <>
                <NumericParameter
                  label={t("Spread")}
                  value={active.attachment.spread}
                  min={0}
                  max={300}
                  suffix="px"
                  onChange={(v) =>
                    setLayer({
                      attachment: {
                        ...active.attachment!,
                        spread: v,
                      },
                    })
                  }
                />
                <NumericParameter
                  label={t("Falloff")}
                  value={active.attachment.feather}
                  min={0}
                  max={300}
                  suffix="px"
                  onChange={(v) =>
                    setLayer({
                      attachment: {
                        ...active.attachment!,
                        feather: v,
                      },
                    })
                  }
                />
              </>
            )}
            <p className="control-hint">
              {t(
                "Move the contour independently of the image and grid. Positive X moves right; positive Y moves down, in canvas pixels. Place the layer below the image for a silhouette, or above it for an overlay.",
              )}
            </p>
            {!project.layers.some(
              (l) => l.id === active.attachment!.pictureId,
            ) && (
              <p role="status">
                {t(
                  "The source image was deleted. Relink an image or choose None to show these dots.",
                )}
              </p>
            )}
          </>
        )}
        {!project.layers.some((l) => l.kind === "image") && (
          <p className="control-hint">
            {t("Add a transparent PNG or WebP image to use its contour.")}
          </p>
        )}
      </InspectorSection>
      <InspectorSection
        title={t("Random variation")}
        defaultOpen={active.jitter.enabled}
      >
        <Label className="check-row">
          <span>{t("Enable variation")}</span>
          <Checkbox
            aria-label={t("Enable variation")}

            checked={active.jitter.enabled}
            onCheckedChange={(checked) =>
              setLayer({
                jitter: {
                  ...active.jitter,
                  enabled: checked === true,
                },
              })
            }
          />
        </Label>
        <p className="jitter-help">
          {t(
            "Vary each cell independently. Keep the seed to reproduce the same pattern.",
          )}
        </p>
        <fieldset className="jitter-controls" disabled={!active.jitter.enabled}>
          <NumericParameter
            disabled={!active.jitter.enabled}
            label={t("Rotation variation")}
            value={active.jitter.rotation}
            min={0}
            max={180}
            suffix="±°"
            onChange={(v) =>
              setLayer({
                jitter: { ...active.jitter, rotation: v },
              })
            }
          />
          <NumericParameter
            disabled={!active.jitter.enabled}
            label={t("Position variation")}
            value={active.jitter.position * 100}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) =>
              setLayer({
                jitter: { ...active.jitter, position: v / 100 },
              })
            }
          />
          <NumericParameter
            disabled={!active.jitter.enabled}
            label={t("Size variation")}
            value={active.jitter.size * 100}
            min={0}
            max={100}
            suffix="±%"
            onChange={(v) =>
              setLayer({
                jitter: { ...active.jitter, size: v / 100 },
              })
            }
          />
          <Label className="select-row">
            <span>{t("Variation seed")}</span>
            <ParameterInput
              label={t("Variation seed")}
              value={active.jitter.seed}
              min={0}
              max={2147483647}
              step={1}
              integer
              onChange={(seed) =>
                setLayer({ jitter: { ...active.jitter, seed } })
              }
            />
          </Label>
          <Button
            variant="outline"
            className="mt-3 w-full whitespace-normal"
            onClick={() =>
              setLayer({
                jitter: {
                  ...active.jitter,
                  seed:
                    crypto.getRandomValues(new Uint32Array(1))[0] % 2147483648,
                },
              })
            }
          >
            <Shuffle size={14} />
            {t("Randomize")}
          </Button>
        </fieldset>
        <p className="jitter-help">
          {t(
            "Position uses grid spacing as its radius. Size variation can exceed the maximum dot size. Rotation has no visible effect on circles.",
          )}
        </p>
      </InspectorSection>
    </>
  );
}
