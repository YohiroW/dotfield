import { useState } from "react";
import { X } from "lucide-react";
import { localizedName, t } from "@/i18n";
import type { Project } from "@/model";
import { assetBytes, usesAsset } from "@/storage";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { ToolButton } from "./controls";
import { AssetThumbnail } from "./previews";

export default function AssetDialog({
  project,
  usage,
  onClose,
  restoreFocus,
  remove,
}: {
  project: Project;
  usage: string;
  onClose: () => void;
  restoreFocus: () => void;
  remove: (ids: Set<string>) => void;
}) {
  const [selected, setSelected] = useState(new Set<string>());
  const entries = project.assets
    .map((asset) => ({
      asset,
      bytes: assetBytes(asset),
      layers: project.layers.filter((layer) => usesAsset(layer, asset.id)),
    }))
    .sort((a, b) => b.bytes - a.bytes);
  const canRemove = entries.some(({ layers }) => !layers.length);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="modal"
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <div className="modal-heading">
          <DialogTitle>{t("Manage assets")}</DialogTitle>
          <ToolButton title={t("Close dialog")} onClick={onClose}>
            <X size={18} />
          </ToolButton>
        </div>
        <DialogDescription className="mt-3 text-sm text-foreground tabular-nums">
          {usage}
        </DialogDescription>
        <p className="my-2 text-xs text-muted-foreground">
          {t(
            !entries.length
              ? "Imported images and patterns will appear here."
              : canRemove
                ? "Select unused patterns to remove. You can undo this change."
                : "To free space, replace or delete the layers using an asset.",
          )}
        </p>
        <ul className="asset-list">
          {entries.map(({ asset, bytes, layers }) => (
            <li key={asset.id} className="border-b">
              <label className="flex items-center gap-2 py-2 has-enabled:cursor-pointer">
                {canRemove && (
                  <Checkbox
                    aria-label={t("Remove {name}", { name: asset.name })}
                    disabled={layers.length > 0}
                    checked={selected.has(asset.id)}
                    onCheckedChange={(checked) => {
                      const next = new Set(selected);
                      if (checked) {
                        next.add(asset.id);
                      } else {
                        next.delete(asset.id);
                      }
                      setSelected(next);
                    }}
                  />
                )}
                <span className="layer-thumb checker">
                  {asset.purpose === "picture" ? (
                    <img src={asset.data} alt="" />
                  ) : (
                    <AssetThumbnail asset={asset} color="#262624" />
                  )}
                </span>
                <span className="min-w-0 flex-1 wrap-anywhere text-sm">
                  {asset.name || t("Custom")}
                  <span className="block text-xs text-muted-foreground">
                    {layers.length
                      ? t("Used by {layers}", {
                          layers: layers
                            .map((layer) => localizedName(layer))
                            .join(", "),
                        })
                      : t("Unused pattern")}
                  </span>
                </span>
                <span className="text-xs tabular-nums">
                  {bytes >= 1024 * 1024
                    ? (bytes / (1024 * 1024)).toFixed(1) + " MB"
                    : Math.ceil(bytes / 1024) + " KB"}
                </span>
              </label>
            </li>
          ))}
        </ul>
        {canRemove && (
          <div className="flex flex-wrap justify-end gap-2 pt-3">
            <Button variant="outline" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button disabled={!selected.size} onClick={() => remove(selected)}>
              {t("Remove selected ({count})", { count: selected.size })}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
