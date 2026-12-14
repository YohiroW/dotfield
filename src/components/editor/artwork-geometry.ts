import { assetVersion } from "@/asset-version";
import {
  estimate,
  generate,
  MAX_CANDIDATE_CELLS,
  type Geometry,
} from "@/engine";
import type { Layer, Project } from "@/model";
import { prepareProjectPhotoSamplers, type PixelCache } from "@/photo-sampling";

function geometryKey(project: Project, layer: Layer) {
  const fields = layer.fields.filter((field) => field.enabled);
  const sources = fields.flatMap((field) => {
    if (field.kind !== "photo") return [];
    const source = project.layers.find(
      (candidate) => candidate.id === field.photo?.pictureId,
    );
    if (source?.kind !== "image") return [];
    const asset = project.assets.find((asset) => asset.id === source.assetId);
    if (!asset) return [];
    return [
      [
        field.id,
        assetVersion(asset),
        source.x,
        source.y,
        source.rotation,
        source.scaleX,
        source.scaleY,
      ],
    ];
  });
  return JSON.stringify([
    project.width,
    project.height,
    layer.grid,
    layer.spiral,
    layer.radialRadius,
    layer.spacing,
    layer.angle,
    layer.rotation,
    layer.offsetX,
    layer.offsetY,
    layer.min,
    layer.max,
    layer.gamma,
    fields,
    layer.jitter,
    sources,
  ]);
}

type LayerCache = Map<string, { key: string; points: Geometry["points"] }>;

export async function buildArtworkGeometry(
  project: Project,
  cache: LayerCache,
  pixels: PixelCache,
) {
  if (estimate(project) > MAX_CANDIDATE_CELLS) {
    throw Error(
      "Over 50,000 candidate cells. Increase spacing or hide some layers.",
    );
  }
  const layers = project.layers.filter(
    (layer): layer is Layer => layer.kind === "dots" && layer.visible,
  );
  const entries = layers.map((layer) => {
    const key = geometryKey(project, layer);
    const previous = cache.get(layer.id);
    return {
      layer,
      key,
      points: previous?.key === key ? previous.points : undefined,
    };
  });
  const needsPhotos = entries.some(
    ({ layer, points }) =>
      points === undefined &&
      layer.fields.some((field) => field.enabled && field.kind === "photo"),
  );
  const photos = needsPhotos
    ? await prepareProjectPhotoSamplers(project, pixels)
    : undefined;
  if (!needsPhotos && pixels.size > 0) {
    const liveVersions = new Set(project.assets.map(assetVersion));
    for (const version of pixels.keys()) {
      if (!liveVersions.has(version)) pixels.delete(version);
    }
  }
  const nextCache: LayerCache = new Map();
  const geometry = entries.map(({ layer, key, points }) => {
    const result = {
      layer,
      points:
        points ?? generate({ ...project, layers: [layer] }, photos)[0].points,
    };
    nextCache.set(layer.id, { key, points: result.points });
    return result;
  });
  return { geometry, cache: nextCache };
}
