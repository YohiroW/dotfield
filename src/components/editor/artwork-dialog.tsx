import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { errorMessage, localizedName, t, useLocale } from "@/i18n";
import { presets, type Project } from "@/model";
import { presetNames } from "@/presets/catalog";
import type { Geometry } from "@/engine";
import { paint } from "@/render";
import { ArrowLeft, Download, X } from "lucide-react";
import { Dialog, DialogTitle, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EditorNotice, type Notice } from "./notice";
import { Label } from "@/components/ui/label";
import { ToolButton } from "./controls";
import { PresetPreview } from "./previews";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
export default function ArtworkDialog({
  modal,
  onClose,
  restoreFocus,
  onPreset,
  exportFile,
  project,
  count,
  busy,
  geometry,
  geometryPending,
  geometryError,
  notice,
  pngScale,
  setPngScale,
}: {
  modal: "presets" | "export";
  onClose: () => void;
  restoreFocus: () => void;
  onPreset: (i: number) => void;
  exportFile: (format: "png" | "svg") => void;
  project: Project;
  count: number;
  busy: boolean;
  geometry: Geometry[];
  geometryPending: boolean;
  geometryError: string;
  notice: Notice | null;
  pngScale: number;
  setPngScale: (scale: number) => void;
}) {
  const locale = useLocale();
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const selectedCard = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (previewIndex !== null) backButton.current?.focus();
    else selectedCard.current?.focus();
  }, [previewIndex]);
  const canPng = (scale: number) =>
    project.width * scale <= 8192 &&
    project.height * scale <= 8192 &&
    project.width * project.height * scale * scale <= 16000000;
  const invalidGeometry = geometryPending || Boolean(geometryError);
  const blocked = geometryError ? errorMessage(geometryError) : null;
  const excluded = project.layers.filter(
    (layer) =>
      !layer.visible || (layer.kind === "image" && !layer.exportEnabled),
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        aria-label={modal === "presets" ? t("Presets") : t("Export")}
        aria-labelledby={undefined}
        aria-describedby={undefined}
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
        className={
          "modal " +
          (modal === "presets" && previewIndex === null ? "preset-modal" : "")
        }
      >
        <div className="modal-heading">
          <div className="flex items-center gap-2">
            {previewIndex !== null && (
              <Button
                ref={backButton}
                variant="ghost"
                size="icon"
                aria-label={t("Back to presets")}
                title={t("Back to presets")}
                onClick={() => setPreviewIndex(null)}
              >
                <ArrowLeft size={17} />
              </Button>
            )}
            <DialogTitle
              className={previewIndex === null ? undefined : "sr-only"}
            >
              {modal === "presets"
                ? previewIndex === null
                  ? t("Choose a preset")
                  : t("Preview preset {number} · {name}", {
                      number: previewIndex + 1,
                      name: t(presetNames[previewIndex]),
                    })
                : t("Export artwork")}
            </DialogTitle>
          </div>
          <ToolButton
            title={t("Close dialog")}
            onClick={() => onClose()}
            disabled={busy}
          >
            <X size={18} />
          </ToolButton>
        </div>
        {modal === "presets" ? (
          <>
            {previewIndex !== null && (
              <>
                <div className="preset-detail">
                  <PresetPreview index={previewIndex} width={600} />
                </div>
                <p className="modal-description">
                  {t(
                    "Applying a preset replaces this composition. You can undo this change.",
                  )}
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={onClose}>
                    {t("Cancel")}
                  </Button>
                  <Button onClick={() => onPreset(previewIndex)}>
                    {t("Apply preset")}
                  </Button>
                </div>
              </>
            )}
            <div className="preset-grid" hidden={previewIndex !== null}>
              {presets.map((_, i) => (
                <Button
                  variant="ghost"
                  size="content"
                  className="preset-card"
                  key={i}
                  aria-label={t("Preview preset {number} · {name}", {
                    number: i + 1,
                    name: t(presetNames[i]),
                  })}
                  onClick={(event) => {
                    selectedCard.current = event.currentTarget;
                    setPreviewIndex(i);
                  }}
                >
                  <PresetPreview index={i} />
                </Button>
              ))}
            </div>
          </>
        ) : (
          <>
            {blocked && (
              <EditorNotice
                notice={{ ...blocked, kind: "error" }}
                className="dialog-notice"
              />
            )}
            {geometryPending && !blocked && (
              <p role="status" className="modal-description">
                {t("Preparing artwork…")}
              </p>
            )}
            {!invalidGeometry && (
              <ExportPreview project={project} geometry={geometry} />
            )}
            {excluded.length > 0 && (
              <div className="modal-description wrap-anywhere">
                <strong>{t("Excluded from SVG and PNG")}</strong>
                <ul className="list-disc ps-5">
                  {excluded.map((layer) => (
                    <li key={layer.id}>
                      {localizedName(layer, locale)} ·{" "}
                      {t(layer.visible ? "Export disabled" : "Hidden")}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="export-info">
              <div>
                <span>{t("Canvas size")}</span>
                <strong>
                  {project.width} × {project.height}
                </strong>
              </div>
              <div>
                <span>{t("Pattern cells")}</span>
                <strong>{count.toLocaleString(locale)}</strong>
              </div>
            </div>
            <Button
              variant="ghost"
              size="content"
              className="export-option"
              onClick={() => void exportFile("svg")}
              disabled={busy || invalidGeometry}
            >
              <span className="file-type">SVG</span>
              <div>
                <strong>{t("Editable vector")}</strong>
                <p>
                  {project.layers.some(
                    (l) => l.kind === "image" && l.visible && l.exportEnabled,
                  )
                    ? t(
                        "Images are embedded in full color. Dots remain vectors.",
                      )
                    : project.layers.some(
                          (l) =>
                            l.visible &&
                            l.kind === "dots" &&
                            l.shape === "custom" &&
                            project.assets.find((a) => a.id === l.assetId)
                              ?.kind === "png",
                        )
                      ? t(
                          "PNG pattern cells stay embedded images; they are not converted to vectors.",
                        )
                      : t("Preserves vector shapes, layers and transparency.")}
                </p>
              </div>
              <Download size={18} />
            </Button>
            <div className="png-settings">
              <Label>{t("PNG scale")}</Label>
              <ToggleGroup
                type="single"
                aria-label={t("PNG scale")}
                value={String(pngScale)}
                onValueChange={(scale) => {
                  if (scale) setPngScale(Number(scale));
                }}
              >
                {[1, 2, 4].map((s) => (
                  <ToggleGroupItem
                    value={String(s)}
                    key={s}
                    disabled={!canPng(s)}
                    title={
                      !canPng(s)
                        ? t("Exceeds 8,192 pixels per side or 16 megapixels")
                        : undefined
                    }
                  >
                    {s}×
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <small>{t("Up to 8,192 px per side and 16 megapixels")}</small>
              {!canPng(pngScale) && (
                <small role="status">
                  {t(
                    canPng(1)
                      ? "Choose a lower PNG scale."
                      : "Reduce the canvas size to export a PNG.",
                  )}
                </small>
              )}
            </div>
            <Button
              variant="ghost"
              size="content"
              className="export-option"
              onClick={() => void exportFile("png")}
              disabled={busy || invalidGeometry || !canPng(pngScale)}
            >
              <span className="file-type">PNG</span>
              <div>
                <strong>{t("High-resolution image")}</strong>
                <p>
                  {project.width * pngScale} × {project.height * pngScale} ·{" "}
                  {project.transparent
                    ? t("Transparent background")
                    : t("Includes background color")}
                </p>
              </div>
              <Download size={18} />
            </Button>
            {busy && (
              <p className="export-progress">{t("Preparing your file…")}</p>
            )}
            <p className="modal-footnote">
              {t(
                "Files are generated locally. SVG blending may look different in other editors.",
              )}
            </p>
          </>
        )}
        {notice && <EditorNotice notice={notice} className="dialog-notice" />}
      </DialogContent>
    </Dialog>
  );
}

function ExportPreview({
  project,
  geometry,
}: {
  project: Project;
  geometry: Geometry[];
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"pending" | "ready" | "error">(
    "pending",
  );
  const preview = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const scale = Math.min(1, 480 / project.width, 240 / project.height);
    const width = Math.max(1, Math.round(project.width * scale));
    const height = Math.max(1, Math.round(project.height * scale));
    const canvas = document.createElement("canvas");
    setStatus("pending");
    paint(canvas, project, geometry, width, height, true)
      .then(() => {
        const target = preview.current;
        if (!active || !target) return;
        target.width = width;
        target.height = height;
        target.getContext("2d")!.drawImage(canvas, 0, 0);
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [open, project, geometry]);

  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer pt-3 pb-2 text-sm font-medium">
        {t("Export preview")}
      </summary>
      {open && (
        <>
          <canvas
            ref={preview}
            hidden={status !== "ready"}
            role="img"
            aria-label={t("Export preview")}
            className="checker mx-auto mt-2 max-w-full"
          />
          {status !== "ready" && (
            <p role="status" className="modal-description">
              {t(
                status === "pending"
                  ? "Preparing artwork…"
                  : "Could not render the export preview.",
              )}
            </p>
          )}
        </>
      )}
    </details>
  );
}
