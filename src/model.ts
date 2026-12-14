import type { Shape } from "./shapes";

export type FieldKind =
  | "uniform"
  | "linear"
  | "radial"
  | "waves"
  | "rings"
  | "noise"
  | "point"
  | "line"
  | "photo";
export type Blend = "replace" | "add" | "multiply" | "max" | "min";
export interface ControllerSettings {
  target: "size" | "rotation";
  rotation: number;
  // Older line fields omit the diameter and retain their scalar blend behavior.
  diameter?: number;
}
export interface LineSettings extends ControllerSettings {
  endX: number;
  endY: number;
  side?: "both" | "left" | "right";
  infinite?: boolean;
}
export interface PhotoSettings {
  pictureId: string;
  channel: "luma" | "red" | "green" | "blue";
  contrast: number;
}
export interface Field {
  line?: LineSettings;
  point?: ControllerSettings & { diameter: number };
  photo?: PhotoSettings;
  id: string;
  kind: FieldKind;
  enabled: boolean;
  strength: number;
  blend: Blend;
  invert: boolean;
  angle: number;
  x: number;
  y: number;
  scale: number;
  frequency: number;
  phase: number;
  seed: number;
  detail: number;
}
export function localController(f: Field) {
  const settings =
    f.kind === "point" ? f.point : f.kind === "line" ? f.line : undefined;
  return settings?.diameter !== undefined ? settings : undefined;
}

export function maxDotDiameter(layer: Layer) {
  return layer.fields.reduce((max, field) => {
    const control = localController(field);
    return field.enabled && control?.target === "size"
      ? Math.max(max, control.diameter!)
      : max;
  }, layer.max);
}

export interface Asset {
  id: string;
  name: string;
  kind: "svg" | "png";
  data: string;
  width: number;
  height: number;
  purpose?: "picture";
  crop?: { x: number; y: number; w: number; h: number };
}
export interface Jitter {
  enabled: boolean;
  position: number;
  rotation: number;
  size: number;
  seed: number;
}
export const defaultJitter = (): Jitter => ({
  enabled: false,
  position: 0,
  rotation: 45,
  size: 0,
  seed: 618,
});
export interface SpiralSettings {
  turns: number;
  // Outer radius as a fraction of the shorter canvas side.
  radius: number;
  followTangent: boolean;
}
export const defaultSpiral = (): SpiralSettings => ({
  turns: 5,
  radius: 0.45,
  followTangent: true,
});
export const gridNames = {
  square: "Square grid",
  hex: "Staggered grid",
  spiral: "Spiral",
  concentric: "Concentric grid",
  sunflower: "Sunflower grid",
} as const;

export interface PatternSequence {
  // Families drawn in the current shuffle and the three most recent stamp IDs.
  families: string[];
  marks: string[];
}

export const MAX_CANVAS_SIZE = 4096;
const MAX_ASSET_SIDE = 100000;
export const validAssetSide = (value: number) =>
  Number.isFinite(value) && value >= 1 && value <= MAX_ASSET_SIDE;

export function validPictureScale(x: number, y: number) {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    Math.min(x, y) >= 0.0001 &&
    Math.max(x, y) <= 10000
  );
}

export interface Layer {
  randomLayer?: true;
  randomSequence?: PatternSequence;
  customName?: boolean;
  attachment?: {
    pictureId: string;
    offsetX?: number;
    offsetY?: number;
    mode: "inside" | "halo";
    spread: number;
    feather: number;
  };
  kind: "dots";
  id: string;
  name: string;
  visible: boolean;
  color: string;
  opacity: number;
  blend: "normal" | "multiply" | "screen";
  shape: Shape;
  assetId?: string;
  grid: keyof typeof gridNames;
  spiral?: SpiralSettings;
  radialRadius?: number; // Fraction of the shorter side for circular grids.
  spacing: number;
  angle: number;
  offsetX: number;
  offsetY: number;
  min: number;
  max: number;
  rotation: number;
  gamma: number;
  jitter: Jitter;
  fields: Field[];
}
export interface PictureLayer {
  customName?: boolean;
  kind: "image";
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blend: "normal" | "multiply" | "screen";
  assetId: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  locked: boolean;
  exportEnabled: boolean;
}

export function validPictureTransform(layer: PictureLayer) {
  return (
    validPictureScale(layer.scaleX, layer.scaleY) &&
    Number.isFinite(layer.x) &&
    Number.isFinite(layer.y) &&
    Number.isFinite(layer.rotation) &&
    Math.abs(layer.x) <= 1000000 &&
    Math.abs(layer.y) <= 1000000 &&
    Math.abs(layer.rotation) <= 180
  );
}
export type ProjectLayer = Layer | PictureLayer;
export function dotLayer(p: Project, id: string): Layer {
  const l = p.layers.find((l) => l.id === id);
  if (!l || l.kind === "image") throw Error("Halftone layer not found");
  return l;
}
export function pictureLayer(asset: Asset, p: Project): PictureLayer {
  return {
    kind: "image",
    id: uid(),
    name: asset.name,
    customName: true,
    visible: true,
    opacity: 1,
    blend: "normal",
    assetId: asset.id,
    x: p.width / 2,
    y: p.height / 2,
    scaleX: Math.min(p.width / asset.width, p.height / asset.height),
    scaleY: Math.min(p.width / asset.width, p.height / asset.height),
    rotation: 0,
    locked: false,
    exportEnabled: true,
  };
}
export function fitPicture(
  l: PictureLayer,
  asset: Asset,
  p: Project,
  cover = false,
): Partial<PictureLayer> {
  const angle = (l.rotation * Math.PI) / 180,
    c = Math.abs(Math.cos(angle)),
    s = Math.abs(Math.sin(angle));
  const aspect = l.scaleY / l.scaleX;
  const height = asset.height * aspect;
  const scale = cover
    ? Math.max(
        (p.width * c + p.height * s) / asset.width,
        (p.width * s + p.height * c) / height,
      )
    : Math.min(
        p.width / (asset.width * c + height * s),
        p.height / (asset.width * s + height * c),
      );
  if (!validPictureScale(scale, scale * aspect)) {
    throw Error("Image scale is out of range. Reset the image size first.");
  }
  return {
    x: p.width / 2,
    y: p.height / 2,
    scaleX: scale,
    scaleY: scale * aspect,
  };
}
export interface Project {
  customName?: boolean;
  version: 1;
  generator: "1";
  name: string;
  width: number;
  height: number;
  background: string;
  transparent: boolean;
  layers: ProjectLayer[];
  assets: Asset[];
}
export const uid = () => crypto.randomUUID();
export const labels: Record<FieldKind, string> = {
  uniform: "Uniform",
  linear: "Linear gradient",
  radial: "Radial gradient",
  waves: "Waves",
  rings: "Rings",
  noise: "Noise",
  point: "Point controller",
  line: "Line controller",
  photo: "Photo tone",
};
export function field(kind: FieldKind = "radial"): Field {
  return {
    id: uid(),
    kind,
    enabled: true,
    strength: 1,
    blend: "replace",
    invert: false,
    angle: 0,
    x: kind === "line" ? 0.25 : 0.5,
    y: 0.5,
    scale: kind === "line" || kind === "point" ? 0.18 : 0.7,
    ...(kind === "point" && {
      point: { target: "size" as const, rotation: 45, diameter: 16 },
    }),
    ...(kind === "line" && {
      line: {
        endX: 0.75,
        endY: 0.5,
        target: "size" as const,
        rotation: 45,
        diameter: 16,
      },
    }),
    ...(kind === "photo" && {
      photo: { pictureId: "", channel: "luma" as const, contrast: 1 },
    }),
    frequency: 3,
    phase: 0,
    seed: 618,
    detail: 3,
  };
}
// Fixed sRGB equivalents of the Claude+ paper, ink and chart colors for project files.
const printColors = {
  paper: "#faf9f5",
  graphite: "#262624",
  terracotta: "#c96442",
};

export function layer(): Layer {
  return {
    id: uid(),
    name: "Halftone layer",
    kind: "dots",
    visible: true,
    color: printColors.terracotta,
    opacity: 1,
    blend: "normal",
    shape: "circle",
    grid: "square",
    spacing: 22,
    angle: 0,
    offsetX: 0,
    offsetY: 0,
    min: 0,
    max: 22,
    rotation: 0,
    gamma: 1,
    jitter: defaultJitter(),
    fields: [field()],
  };
}
export function photoHalftoneLayer(source: PictureLayer): Layer {
  const tone = field("photo");
  tone.photo!.pictureId = source.id;
  return {
    ...layer(),
    name: ("Halftone / " + source.name).slice(0, 299),
    color: printColors.graphite,
    fields: [tone],
  };
}

export function blank(): Project & { layers: Layer[] } {
  return {
    version: 1,
    generator: "1",
    name: "Untitled",
    width: 1200,
    height: 1200,
    background: printColors.paper,
    transparent: false,
    layers: [{ ...layer(), color: printColors.graphite }],
    assets: [],
  };
}
export { preset, presets } from "./presets/catalog";
