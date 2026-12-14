import { InspectorSection } from "./navigation";
import { Button } from "@/components/ui/button";
import { CoordinateParameter } from "./coordinate-parameter";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { localizedName, t } from "@/i18n";
import type {
  Field,
  ControllerSettings,
  LineSettings,
  PhotoSettings,
  Project,
} from "@/model";
import { NumericParameter, OptionField } from "./controls";

export function ControllerInspector({
  field,
  project,
  chooseToneSource,
  change,
}: {
  field: Field;
  project: Project;
  chooseToneSource: () => void;
  change: (patch: Partial<Field>) => void;
}) {
  if (field.kind === "photo" && field.photo) {
    const photo = field.photo;
    const images = project.layers.filter((l) => l.kind === "image");
    const missing =
      photo.pictureId && !images.some((l) => l.id === photo.pictureId);
    return (
      <InspectorSection title={t("Image sampling")} defaultOpen>
        <OptionField
          label={t("Tone source")}
          value={photo.pictureId}
          options={{
            "": t("Choose an image"),
            ...(missing && { [photo.pictureId]: t("Image deleted") }),
            ...Object.fromEntries(images.map((l) => [l.id, localizedName(l)])),
          }}
          onChange={(pictureId) => change({ photo: { ...photo, pictureId } })}
        />
        {(!photo.pictureId || missing) && (
          <>
            <p className="control-hint">
              {t("This field is skipped until you choose an image.")}
            </p>
            <Button
              variant="outline"
              className="mt-2 w-full"
              onClick={chooseToneSource}
            >
              {t("Import source image…")}
            </Button>
          </>
        )}
        <OptionField
          label={t("Sample channel")}
          value={photo.channel}
          onChange={(channel) =>
            change({
              photo: { ...photo, channel: channel as PhotoSettings["channel"] },
            })
          }
          options={{
            luma: t("Luminance"),
            red: t("Red"),
            green: t("Green"),
            blue: t("Blue"),
          }}
        />
        <NumericParameter
          label={t("Contrast")}
          value={photo.contrast}
          min={0}
          max={4}
          step={0.05}
          onChange={(contrast) => change({ photo: { ...photo, contrast } })}
        />
      </InspectorSection>
    );
  }
  const line = field.kind === "line" ? field.line : undefined;
  const settings = field.kind === "point" ? field.point : line;
  if (!settings) return null;
  const local = settings.diameter !== undefined;
  const update = (patch: Partial<ControllerSettings>) => {
    if (line) change({ line: { ...line, ...patch } });
    else if (field.point) change({ point: { ...field.point, ...patch } });
  };
  const unit = Math.min(project.width, project.height);
  return (
    <InspectorSection
      title={t(local ? "Local adjustment" : "Line geometry")}
      defaultOpen
    >
      <OptionField
        label={t("Control target")}
        value={settings.target}
        onChange={(v) => update({ target: v as ControllerSettings["target"] })}
        options={{ size: t("Dot size"), rotation: t("Pattern rotation") }}
      />
      <div className={local ? "local-adjustment-values" : undefined}>
        {local && settings.target === "size" && (
          <NumericParameter
            label={t("Target diameter")}
            value={settings.diameter!}
            min={0}
            max={400}
            step={0.5}
            suffix="px"
            onChange={(diameter) => update({ diameter })}
          />
        )}
        {settings.target === "rotation" && (
          <NumericParameter
            label={t(local ? "Target rotation" : "Rotation at line")}
            value={settings.rotation}
            min={-180}
            max={180}
            suffix="°"
            onChange={(rotation) => update({ rotation })}
          />
        )}
        <NumericParameter
          label={t("Influence radius")}
          value={field.scale * unit}
          min={1}
          max={3 * unit}
          suffix="px"
          onChange={(v) => change({ scale: v / unit })}
        />
      </div>
      {line && (
        <>
          <OptionField
            label={t("Affected side")}
            value={line.side ?? "both"}
            options={{
              both: t("Both sides"),
              left: t("Left of line"),
              right: t("Right of line"),
            }}
            onChange={(side) =>
              change({ line: { ...line, side: side as LineSettings["side"] } })
            }
          />
          <Label className="check-row">
            <span>{t("Infinite extension")}</span>
            <Checkbox
              checked={line.infinite ?? false}
              onCheckedChange={(v) =>
                change({ line: { ...line, infinite: v === true } })
              }
            />
          </Label>
        </>
      )}
      <InspectorSection title={t("Coordinates")} nested>
        <CoordinateParameter
          label={t(line ? "Start" : "Center")}
          value={{ x: field.x * project.width, y: field.y * project.height }}
          min={0}
          max={{ x: project.width, y: project.height }}
          unit="px"
          onChange={(axis, value) =>
            change({
              [axis]: value / (axis === "x" ? project.width : project.height),
            })
          }
        />
        {line && (
          <CoordinateParameter
            label={t("End")}
            value={{
              x: line.endX * project.width,
              y: line.endY * project.height,
            }}
            min={0}
            max={{ x: project.width, y: project.height }}
            unit="px"
            onChange={(axis, value) =>
              change({
                line:
                  axis === "x"
                    ? { ...line, endX: value / project.width }
                    : { ...line, endY: value / project.height },
              })
            }
          />
        )}
      </InspectorSection>
    </InspectorSection>
  );
}
