import { recipes, patternNames } from "./pattern-recipes";
import {
  gridNames,
  defaultJitter,
  MAX_CANVAS_SIZE,
  validAssetSide,
  validPictureTransform,
  type Asset,
  type Project,
} from "./model";
import { cleanSvg, loadImage } from "./assets";
import { shapeNames } from "./shapes";

// A rotated grid can use half the largest canvas diagonal, even after a resize.
const MAX_GRID_OFFSET = Math.ceil(MAX_CANVAS_SIZE / Math.SQRT2);
export const MAX_PROJECT_BYTES = 64 * 1024 * 1024;
export const MAX_ASSETS = 32;
export const MAX_ASSET_BYTES = 48 * 1024 * 1024;

const encodedSizes = new WeakMap<Asset, { data: string; bytes: number }>();

export function assetBytes(asset: Asset) {
  // SVG sanitization can replace the string during project validation.
  const saved = encodedSizes.get(asset);
  if (saved?.data === asset.data) return saved.bytes;
  const bytes = new Blob([asset.data]).size;
  encodedSizes.set(asset, { data: asset.data, bytes });
  return bytes;
}

export function usesAsset(layer: Project["layers"][number], id: string) {
  return (
    (layer.kind === "image" || layer.shape === "custom") && layer.assetId === id
  );
}

export function removeUnusedPictures(p: Project) {
  // Pattern assets are a reusable library. Photos belong to their referencing
  // layers, including hidden sources and shared copies. Undo owns its own list.
  p.assets = p.assets.filter(
    (asset) =>
      asset.purpose !== "picture" ||
      p.layers.some((layer) => usesAsset(layer, asset.id)),
  );
}

export function checkAssetBudget(assets: Asset[]) {
  if (assets.length > MAX_ASSETS) {
    throw Error("A project can contain up to 32 assets.");
  }
  let bytes = 0;
  for (const asset of assets) {
    check(
      typeof asset.name === "string" && asset.name.length < 300,
      "Asset name",
    );
    check(typeof asset.data === "string", "Asset size");
    const size = assetBytes(asset);
    check(
      size <= (asset.purpose === "picture" ? 32 : 8) * 1024 * 1024,
      "Asset size",
    );
    bytes += size;
    if (bytes > MAX_ASSET_BYTES) {
      throw Error(
        "Project assets exceed 48 MB. Resize the image before importing.",
      );
    }
  }
}

export function projectFile(p: Project) {
  checkAssetBudget(p.assets);
  const file = new Blob([JSON.stringify(p)], { type: "application/json" });
  if (file.size > MAX_PROJECT_BYTES) {
    throw Error("Project files must be smaller than 64 MB.");
  }
  return file;
}

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open("halftone-studio", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("projects");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export class AutosaveConflict extends Error {}

// Keep the revision outside the project so existing v1 records and downloads
// stay compatible. Read both keys in one transaction to get a consistent pair.
export async function loadAutosave(initial?: Project) {
  const d = await db();
  try {
    return await new Promise<{
      project: Project | undefined;
      revision: number;
    }>((resolve, reject) => {
      const tx = d.transaction("projects", initial ? "readwrite" : "readonly");
      const store = tx.objectStore("projects");
      const latest = store.get("latest");
      const revision = store.get("revision");
      revision.onsuccess = () => {
        if (initial && latest.result === undefined) {
          store.put(initial, "latest");
        }
      };
      tx.oncomplete = () =>
        resolve({
          project: latest.result === undefined ? initial : latest.result,
          revision: revision.result ?? 0,
        });
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    d.close();
  }
}
export async function loadLocal(): Promise<Project | undefined> {
  return (await loadAutosave()).project;
}

export async function saveLocal(p: Project, expectedRevision: number) {
  const d = await db();
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = d.transaction("projects", "readwrite");
      const store = tx.objectStore("projects");
      const revision = store.get("revision");
      revision.onsuccess = () => {
        if ((revision.result ?? 0) !== expectedRevision) {
          reject(new AutosaveConflict());
          tx.abort();
          return;
        }
        store.put(p, "latest");
        store.put(expectedRevision + 1, "revision");
        tx.commit();
      };
      tx.oncomplete = () => resolve(expectedRevision + 1);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    d.close();
  }
}
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error("Invalid project: " + msg);
}
const number = (n: unknown, a: number, b: number) =>
  typeof n === "number" && Number.isFinite(n) && n >= a && n <= b;
const color = (v: unknown) =>
  typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
export async function validateProject(input: unknown): Promise<Project> {
  const p = structuredClone(input) as Project;
  check(
    p && p.version === 1 && p.generator === "1",
    "Unsupported project version",
  );
  check(typeof p.name === "string" && p.name.length < 300, "Name");
  check(
    p.customName === undefined || typeof p.customName === "boolean",
    "Name",
  );
  check(
    number(p.width, 64, MAX_CANVAS_SIZE) &&
      number(p.height, 64, MAX_CANVAS_SIZE) &&
      Number.isInteger(p.width) &&
      Number.isInteger(p.height),
    "Canvas size",
  );
  check(
    color(p.background) && typeof p.transparent === "boolean",
    "Background",
  );
  check(
    Array.isArray(p.layers) && p.layers.length <= 8 && Array.isArray(p.assets),
    "Layer or asset count",
  );
  removeUnusedPictures(p);
  checkAssetBudget(p.assets);
  const ids = new Set<string>();
  const id = (s: unknown) => {
    check(
      typeof s === "string" && s.length < 100 && !ids.has(s),
      "Duplicate or invalid ID",
    );
    ids.add(s);
  };
  for (const a of p.assets) {
    id(a.id);
    check(
      validAssetSide(a.width) && validAssetSide(a.height),
      "Asset dimensions",
    );
    if (a.kind === "svg") {
      const cleaned = cleanSvg(a.data);
      a.data = cleaned.data;
      check(
        cleaned.width === a.width && cleaned.height === a.height,
        "SVG dimensions do not match",
      );
    } else {
      check(
        a.kind === "png" && a.data.startsWith("data:image/png;base64,"),
        "Asset format",
      );
      const im = await loadImage(a.data);
      check(
        im.width === a.width &&
          im.height === a.height &&
          im.width * im.height <= 16000000,
        "PNG dimensions",
      );
    }
    if (a.crop)
      check(
        number(a.crop.x, 0, a.width) &&
          number(a.crop.y, 0, a.height) &&
          number(a.crop.w, 0.001, a.width - a.crop.x + 0.001) &&
          number(a.crop.h, 0.001, a.height - a.crop.y + 0.001),
        "Crop bounds",
      );
  }
  let hasRandomLayer = false;
  for (const l of p.layers) {
    if ("randomLayer" in l) {
      check(
        l.kind === "dots" && l.randomLayer === true && !hasRandomLayer,
        "Invalid random layer",
      );
      hasRandomLayer = true;
    }
    check(
      l.customName === undefined || typeof l.customName === "boolean",
      "Name",
    );
    if (l.kind === undefined) Object.assign(l, { kind: "dots" });
    check(l.kind === "dots" || l.kind === "image", "Layer type");
    if (l.kind === "image") {
      const legacy = l as typeof l & { scale?: number };
      if (
        l.scaleX === undefined &&
        l.scaleY === undefined &&
        legacy.scale !== undefined
      ) {
        l.scaleX = legacy.scale;
        l.scaleY = legacy.scale;
      }
      delete legacy.scale;
      id(l.id);
      check(
        typeof l.name === "string" &&
          l.name.length < 300 &&
          typeof l.visible === "boolean",
        "Image layer",
      );
      check(
        number(l.opacity, 0, 1) &&
          ["normal", "multiply", "screen"].includes(l.blend),
        "Image appearance",
      );
      check(
        p.assets.some(
          (a) =>
            a.id === l.assetId && a.kind === "png" && a.purpose === "picture",
        ),
        "Full-color image asset is missing",
      );
      check(validPictureTransform(l), "Transform");
      check(
        typeof l.locked === "boolean" && typeof l.exportEnabled === "boolean",
        "Image layer toggles",
      );
      continue;
    }
    if (l.attachment !== undefined) {
      const a = l.attachment;
      check(
        a && typeof a.pictureId === "string" && a.pictureId.length < 100,
        "Contour image link",
      );
      check(
        ["inside", "halo"].includes(a.mode) &&
          number(a.spread, 0, 300) &&
          number(a.feather, 0, 300),
        "Contour settings",
      );
      if (a.offsetX === undefined) a.offsetX = 0;
      if (a.offsetY === undefined) a.offsetY = 0;
      check(
        number(a.offsetX, -4096, 4096) && number(a.offsetY, -4096, 4096),
        "Contour offset",
      );
      // Missing targets are retained so undo/relink never becomes a full-canvas pattern.
      check(
        !p.layers.some((v) => v.id === a.pictureId && v.kind !== "image"),
        "Contour source must be an image",
      );
    }
    // Existing v1 projects predate jitter; preserve their exact appearance.
    if (l.jitter === undefined) l.jitter = defaultJitter();
    check(
      l.jitter && typeof l.jitter.enabled === "boolean",
      "Variation toggle",
    );
    check(
      number(l.jitter.position, 0, 1) &&
        number(l.jitter.rotation, 0, 180) &&
        number(l.jitter.size, 0, 1),
      "Variation amount",
    );
    check(
      number(l.jitter.seed, 0, 2147483647) && Number.isInteger(l.jitter.seed),
      "Variation seed",
    );
    id(l.id);
    check(
      typeof l.name === "string" &&
        l.name.length < 300 &&
        typeof l.visible === "boolean",
      "Layers",
    );
    check(
      color(l.color) &&
        number(l.opacity, 0, 1) &&
        ["normal", "multiply", "screen"].includes(l.blend),
      "Layer appearance",
    );
    check(
      typeof l.shape === "string" &&
        Object.hasOwn(shapeNames, l.shape) &&
        typeof l.grid === "string" &&
        Object.hasOwn(gridNames, l.grid),
      "Pattern or grid",
    );
    if (l.radialRadius !== undefined)
      check(number(l.radialRadius, 0.05, 0.75), "Grid radius");
    if (l.randomSequence !== undefined) {
      const seq = l.randomSequence;
      check(
        l.randomLayer &&
          seq &&
          Array.isArray(seq.families) &&
          seq.families.length <= patternNames.length &&
          seq.families.every(
            (name) => typeof name === "string" && Object.hasOwn(recipes, name),
          ) &&
          new Set(seq.families).size === seq.families.length &&
          Array.isArray(seq.marks) &&
          seq.marks.length <= 3 &&
          seq.marks.every(
            (mark) => typeof mark === "string" && mark.length <= 110,
          ),
        "Invalid random layer",
      );
    }
    if (l.grid === "spiral" || l.spiral !== undefined) {
      check(
        l.spiral &&
          number(l.spiral.turns, 1, 16) &&
          number(l.spiral.radius, 0.05, 0.75) &&
          typeof l.spiral.followTangent === "boolean",
        "Spiral settings",
      );
    }
    if (l.shape === "custom")
      check(
        p.assets.some((a) => a.id === l.assetId),
        "Pattern asset is missing",
      );
    for (const [key, min, max] of [
      ["spacing", 4, 200],
      ["angle", -180, 180],
      ["offsetX", -MAX_GRID_OFFSET, MAX_GRID_OFFSET],
      ["offsetY", -MAX_GRID_OFFSET, MAX_GRID_OFFSET],
      ["min", 0, 400],
      ["max", 0, 400],
      ["rotation", -180, 180],
      ["gamma", 0.1, 4],
    ] as const)
      check(number(l[key], min, max), "Grid setting " + key);
    check(l.min <= l.max, "Minimum size exceeds maximum size");
    check(Array.isArray(l.fields) && l.fields.length <= 8, "Field count");
    for (const f of l.fields) {
      id(f.id);
      if (f.kind === "point") {
        check(
          f.point &&
            number(f.point.diameter, 0, 400) &&
            ["size", "rotation"].includes(f.point.target) &&
            number(f.point.rotation, -180, 180),
          "Point controller",
        );
      }
      if (f.kind === "line") {
        const line = f.line;
        check(
          line &&
            number(line.endX, 0, 1) &&
            (line.diameter === undefined || number(line.diameter, 0, 400)) &&
            number(line.endY, 0, 1) &&
            (line.side === undefined ||
              ["both", "left", "right"].includes(line.side)) &&
            (line.infinite === undefined ||
              typeof line.infinite === "boolean") &&
            ["size", "rotation"].includes(line.target) &&
            number(line.rotation, -180, 180),
          "Line controller",
        );
      }
      if (f.kind === "photo") {
        const photo = f.photo;
        check(
          photo &&
            typeof photo.pictureId === "string" &&
            photo.pictureId.length < 100 &&
            !p.layers.some(
              (l) => l.id === photo.pictureId && l.kind !== "image",
            ) &&
            ["luma", "red", "green", "blue"].includes(photo.channel) &&
            number(photo.contrast, 0, 4),
          "Photo tone",
        );
      }
      check(
        [
          "uniform",
          "linear",
          "radial",
          "waves",
          "rings",
          "noise",
          "point",
          "line",
          "photo",
        ].includes(f.kind) &&
          ["replace", "add", "multiply", "max", "min"].includes(f.blend),
        "Field type",
      );
      check(
        typeof f.enabled === "boolean" && typeof f.invert === "boolean",
        "Field toggle",
      );
      for (const [key, min, max] of [
        ["strength", 0, 1],
        ["angle", -180, 180],
        ["x", 0, 1],
        ["y", 0, 1],
        ["scale", f.kind === "line" || f.kind === "point" ? 1 / 4096 : 0.05, 3],
        ["frequency", 0.1, 12],
        ["phase", 0, 1],
        ["seed", 0, 2147483647],
        ["detail", 1, 6],
      ] as const)
        check(number(f[key], min, max), "Field setting " + key);
      check(
        Number.isInteger(f.detail) && Number.isInteger(f.seed),
        "Noise settings",
      );
    }
  }
  // Sanitizing SVG may change the size of the project we would later download.
  if (p.assets.some((a) => a.kind === "svg")) checkAssetBudget(p.assets);
  return p;
}
