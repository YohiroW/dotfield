import { assetVersion } from "./asset-version";
import { loadImage } from "./assets";
import { clamp } from "./engine";
import type { Field, PhotoSettings, PictureLayer, Project } from "./model";

export function photoSampler(
  pixels: ImageData,
  source: PictureLayer,
  width: number,
  height: number,
  settings: PhotoSettings,
  invert: boolean,
) {
  const angle = (source.rotation * Math.PI) / 180;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return (x: number, y: number) => {
    const dx = x - source.x,
      dy = y - source.y;
    const u = (dx * c + dy * s) / (width * source.scaleX) + 0.5;
    const v = (dy * c - dx * s) / (height * source.scaleY) + 0.5;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return 0;
    const i =
      (Math.floor(v * pixels.height) * pixels.width +
        Math.floor(u * pixels.width)) *
      4;
    const rgba = pixels.data;
    let light: number;
    switch (settings.channel) {
      case "red":
        light = rgba[i];
        break;
      case "green":
        light = rgba[i + 1];
        break;
      case "blue":
        light = rgba[i + 2];
        break;
      default:
        light = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    }
    const tone = clamp((light / 255 - 0.5) * settings.contrast + 0.5);
    return ((invert ? tone : 1 - tone) * rgba[i + 3]) / 255;
  };
}

async function readPixels(data: string) {
  const im = await loadImage(data);
  const ratio = Math.min(1, 2048 / Math.max(im.width, im.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(im.width * ratio));
  canvas.height = Math.max(1, Math.round(im.height * ratio));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export type PixelCache = Map<number, Promise<ImageData>>;

export function prepareProjectPhotoSamplers(
  project: Project,
  cache: PixelCache,
) {
  const fields = project.layers.flatMap((layer) =>
    layer.kind === "dots" && layer.visible
      ? layer.fields.filter((f) => f.enabled && f.kind === "photo")
      : [],
  );
  return preparePhotoSamplers(project, fields, cache);
}

export async function preparePhotoSamplers(
  project: Project,
  fields: Field[],
  cache: PixelCache,
) {
  const used = new Set<number>();
  const samplers = new Map<string, (x: number, y: number) => number>();
  const pending = fields.map(async (field) => {
    const settings = field.photo!;
    const source = project.layers.find(
      (l): l is PictureLayer =>
        l.kind === "image" && l.id === settings.pictureId,
    );
    const asset = project.assets.find((a) => a.id === source?.assetId);
    if (!source || !asset) return;
    const version = assetVersion(asset);
    used.add(version);
    let pixels = cache.get(version);
    if (!pixels) {
      pixels = readPixels(asset.data);
      cache.set(version, pixels);
      pixels.catch(() => {
        if (cache.get(version) === pixels) cache.delete(version);
      });
    }
    samplers.set(
      field.id,
      photoSampler(
        await pixels,
        source,
        asset.width,
        asset.height,
        settings,
        field.invert,
      ),
    );
  });
  for (const key of cache.keys()) if (!used.has(key)) cache.delete(key);
  await Promise.all(pending);
  return samplers;
}
