import { useContext } from "react";
import { t } from "@/i18n";
import { clamp } from "@/engine";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { EditContext, OptionField } from "./controls";
import { MAX_CANVAS_SIZE, type Project } from "@/model";
import { InspectorSection } from "./navigation";

export function CanvasInspector({
  project,
  apply,
}: {
  project: Project;
  apply: (edit: (draft: Project) => void) => void;
}) {
  const { begin, end } = useContext(EditContext);
  return (
    <>
      <InspectorSection title={t("Canvas size")} defaultOpen>
        <div className="dimension-row">
          {(["width", "height"] as const).map((key, i) => (
            <Label key={key}>
              <span>{i ? t("H") : t("W")}</span>
              <Input
                aria-label={i ? t("Canvas height") : t("Canvas width")}
                type="number"
                min={64}
                max={MAX_CANVAS_SIZE}
                value={project[key]}
                onFocus={begin}
                onBlur={end}
                onChange={(e) => {
                  if (e.target.value)
                    apply((p) => {
                      p[key] = Math.round(
                        clamp(+e.target.value, 64, MAX_CANVAS_SIZE),
                      );
                    });
                }}
              />
            </Label>
          ))}
        </div>
        <OptionField
          label={t("Aspect ratio")}
          value={
            Math.abs(project.width / project.height - 1) < 0.001
              ? "1200x1200"
              : Math.abs(project.width / project.height - 0.75) < 0.001
                ? "1200x1600"
                : Math.abs(project.width / project.height - 16 / 9) < 0.001
                  ? "1920x1080"
                  : ""
          }
          onChange={(v) => {
            if (!v) return;
            const [w, h] = v.split("x").map(Number);
            apply((p) => {
              p.width = w;
              p.height = h;
            });
          }}
          options={{
            "": t("Custom"),
            "1200x1200": t("1:1 Square"),
            "1200x1600": t("3:4 Portrait"),
            "1920x1080": t("16:9 Landscape"),
          }}
        />
      </InspectorSection>
      <InspectorSection title={t("Background")} defaultOpen>
        <Label className="color-row">
          <span>{t("Background color")}</span>
          <div>
            <Input
              aria-label={t("Background color")}
              type="color"
              value={project.background}
              onFocus={begin}
              onBlur={end}
              onChange={(e) =>
                apply((p) => {
                  p.background = e.target.value;
                })
              }
            />
            <code>{project.background.toUpperCase()}</code>
          </div>
        </Label>
        <Label className="check-row">
          <span>{t("Transparent background")}</span>
          <Checkbox
            checked={project.transparent}
            onCheckedChange={(checked) =>
              apply((p) => {
                p.transparent = checked === true;
              })
            }
          />
        </Label>
      </InspectorSection>
    </>
  );
}
