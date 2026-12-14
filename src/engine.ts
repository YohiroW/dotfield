import { createNoise2D } from "simplex-noise";
import { defaultSpiral, localController, maxDotDiameter } from "./model";
import type { Project, Layer, Field, Blend } from "./model";
export const MAX_CANDIDATE_CELLS = 50000;
export const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export function seeded(seed: number) {
  let a = seed | 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function mix(a: number, b: number, mode: Blend, w: number) {
  const v =
    mode === "replace"
      ? b
      : mode === "add"
        ? a + b
        : mode === "multiply"
          ? a * b
          : mode === "max"
            ? Math.max(a, b)
            : Math.min(a, b);
  return clamp(a + (v - a) * w);
}
export type Sampler = (x: number, y: number) => number;
export function sampler(
  f: Field,
  p: Pick<Project, "width" | "height">,
  photos?: ReadonlyMap<string, Sampler>,
): (x: number, y: number) => number | null {
  if (f.kind === "photo") return photos?.get(f.id) ?? (() => null);
  if (f.kind === "line" || f.kind === "point") {
    const segment = f.kind === "line" ? f.line : undefined;
    const ax = f.x * p.width,
      ay = f.y * p.height;
    const dx = segment ? segment.endX * p.width - ax : 0,
      dy = segment ? segment.endY * p.height - ay : 0;
    const inverted = !localController(f) && f.invert;
    const lengthSquared = dx * dx + dy * dy;
    const radius = f.scale * Math.min(p.width, p.height);
    return (x, y) => {
      const px = x - ax,
        py = y - ay;
      // In artwork coordinates Y increases downwards, so positive is on the right.
      const side = dx * py - dy * px;
      if (
        (segment?.side === "left" && side > 0) ||
        (segment?.side === "right" && side < 0)
      )
        return null;
      const projection = lengthSquared
        ? (px * dx + py * dy) / lengthSquared
        : 0;
      const along = segment?.infinite ? projection : clamp(projection);
      const distance = Math.hypot(px - along * dx, py - along * dy);
      const t = clamp(1 - distance / radius);
      const smooth = t * t * (3 - 2 * t);
      return inverted ? 1 - smooth : smooth;
    };
  }
  const noise = createNoise2D(seeded(f.seed)),
    unit = Math.min(p.width, p.height),
    theta = (f.angle * Math.PI) / 180;
  return (x: number, y: number) => {
    const u = (x - f.x * p.width) / unit,
      v = (y - f.y * p.height) / unit;
    const dir = u * Math.cos(theta) + v * Math.sin(theta),
      dist = Math.hypot(u, v),
      scale = Math.max(0.01, f.scale);
    let t = 1;
    if (f.kind === "linear") t = clamp(0.5 + dir / scale);
    if (f.kind === "radial") t = clamp(1 - dist / scale);
    if (f.kind === "waves")
      t =
        0.5 +
        0.5 * Math.sin(2 * Math.PI * ((dir * f.frequency) / scale + f.phase));
    if (f.kind === "rings")
      t =
        0.5 +
        0.5 * Math.cos(2 * Math.PI * ((dist * f.frequency) / scale + f.phase));
    if (f.kind === "noise") {
      let sum = 0,
        total = 0;
      for (let i = 0; i < f.detail; i++) {
        const w = 2 ** -i;
        sum += noise((u / scale) * 2 ** i, (v / scale) * 2 ** i) * w;
        total += w;
      }
      t = clamp(0.5 + (0.5 * sum) / total);
    }
    return f.invert ? 1 - t : t;
  };
}
const rotates = (f: Field) =>
  f.kind === "line" && f.line?.target === "rotation";

function isBaseField(f: Field, photos?: ReadonlyMap<string, Sampler>) {
  return (
    f.enabled &&
    !rotates(f) &&
    !localController(f) &&
    (f.kind !== "photo" || photos?.has(f.id))
  );
}

export function layerSampler(
  l: Layer,
  p: Project,
  photos?: ReadonlyMap<string, Sampler>,
) {
  const fs = l.fields
    .filter((f) => isBaseField(f, photos))
    .map((f) => ({ f, fn: sampler(f, p, photos) }));
  return (x: number, y: number) => {
    let t: number | undefined;
    for (const { f, fn } of fs) {
      const value = fn(x, y);
      if (value === null) continue;
      t =
        t === undefined
          ? clamp(value * f.strength)
          : mix(t, value, f.blend, f.strength);
    }
    return Math.pow(t ?? 0, l.gamma);
  };
}
export interface Instance {
  x: number;
  y: number;
  size: number;
  rotation: number;
}
// Address randomness by grid cell, not iteration order: expanding the bounds
// or adjusting another channel must not reshuffle existing cells.
export function cellRandom(
  seed: number,
  i: number,
  j: number,
  channel: number,
) {
  let h =
    seed ^
    Math.imul(i, 0x9e3779b1) ^
    Math.imul(j, 0x85ebca77) ^
    Math.imul(channel + 1, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export interface Geometry {
  layer: Layer;
  points: Instance[];
}

function artboardInGrid(layer: Layer, width: number, height: number) {
  // Only rectangular lattices rotate the offset axes with the grid.
  const angle =
    layer.grid === "square" || layer.grid === "hex"
      ? (layer.angle * Math.PI) / 180
      : 0;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // Project the centered artboard onto each axis to include all four corners.
  const halfWidth = (width * Math.abs(c) + height * Math.abs(s)) / 2;
  const halfHeight = (width * Math.abs(s) + height * Math.abs(c)) / 2;
  return { c, s, halfWidth, halfHeight };
}

export function gridOffsetBounds(layer: Layer, width: number, height: number) {
  const { c, s, halfWidth, halfHeight } = artboardInGrid(layer, width, height);
  const x = Math.round(halfWidth);
  const y = Math.round(halfHeight);
  // Keep imported offsets and offsets left outside by a resize editable without a jump.
  return {
    c,
    s,
    min: { x: Math.min(-x, layer.offsetX), y: Math.min(-y, layer.offsetY) },
    max: { x: Math.max(x, layer.offsetX), y: Math.max(y, layer.offsetY) },
  };
}

function bounds(l: Layer, p: Project) {
  const { c, s, halfWidth, halfHeight } = artboardInGrid(l, p.width, p.height);
  const jitter = l.jitter?.enabled ? l.jitter : null;
  const pad =
      (maxDotDiameter(l) * (1 + (jitter?.size ?? 0)) * Math.SQRT2) / 2 +
      l.spacing * (jitter?.position ?? 0),
    dy = l.spacing * (l.grid === "hex" ? Math.sqrt(3) / 2 : 1);
  return {
    c,
    s,
    cx: p.width / 2,
    cy: p.height / 2,
    dy,
    i0: Math.floor((-halfWidth - pad - l.offsetX) / l.spacing) - 1,
    i1: Math.ceil((halfWidth + pad - l.offsetX) / l.spacing) + 1,
    j0: Math.floor((-halfHeight - pad - l.offsetY) / dy) - 1,
    j1: Math.ceil((halfHeight + pad - l.offsetY) / dy) + 1,
  };
}
// Arc length of r = pitch * theta, measured in units of pitch.
function spiralLength(theta: number) {
  return (theta * Math.hypot(1, theta) + Math.asinh(theta)) / 2;
}

function spiralLayout(l: Layer, p: Project) {
  const { turns, radius, followTangent } = l.spiral ?? defaultSpiral();
  const end = 2 * Math.PI * turns;
  const pitch = (radius * Math.min(p.width, p.height)) / end;
  const length = spiralLength(end);
  const segments = Math.max(1, Math.round((length * pitch) / l.spacing));
  return { pitch, length, segments, followTangent };
}

// Six extra sites per ring give roughly the same spacing around and between rings.
function diskLayout(l: Layer, p: Project) {
  const radius = Math.min(p.width, p.height) * (l.radialRadius ?? 0.45);
  const rings = Math.max(1, Math.round(radius / l.spacing));
  const count =
    l.grid === "concentric"
      ? 1 + 3 * rings * (rings + 1)
      : Math.max(2, Math.round(Math.PI * (radius / l.spacing) ** 2));
  return { radius, rings, count };
}
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

function visitSites(
  l: Layer,
  p: Project,
  visit: (x: number, y: number, i: number, j: number, rotation: number) => void,
) {
  if (l.grid === "concentric" || l.grid === "sunflower") {
    const { radius, rings, count } = diskLayout(l, p);
    const phase = (l.angle * Math.PI) / 180;
    const place = (r: number, theta: number, i: number, j: number) => {
      const a = phase + theta;
      visit(
        p.width / 2 + l.offsetX + r * Math.cos(a),
        p.height / 2 + l.offsetY + r * Math.sin(a),
        i,
        j,
        (a * 180) / Math.PI + 90,
      );
    };
    if (l.grid === "sunflower") {
      for (let i = 0; i < count; i++) {
        place(
          radius * Math.sqrt(i / (count - 1)),
          (i * goldenAngle) % (2 * Math.PI),
          i,
          0,
        );
      }
    } else {
      place(0, 0, 0, 0);
      for (let ring = 1; ring <= rings; ring++) {
        const sites = 6 * ring;
        for (let i = 0; i < sites; i++) {
          place(
            (radius * ring) / rings,
            ((i + 0.5 * (ring % 2)) * 2 * Math.PI) / sites,
            i,
            ring,
          );
        }
      }
    }
    return;
  }

  if (l.grid === "spiral") {
    const { pitch, length, segments, followTangent } = spiralLayout(l, p);
    const phase = (l.angle * Math.PI) / 180;
    for (let i = 0; i <= segments; i++) {
      const target = (length * i) / segments;
      // Invert arc length so neighboring stamps keep an even distance along the curve.
      let theta = Math.sqrt(2 * target);
      for (let step = 0; step < 4; step++) {
        theta -= (spiralLength(theta) - target) / Math.hypot(1, theta);
      }
      const angle = theta + phase;
      const r = pitch * theta;
      visit(
        p.width / 2 + l.offsetX + r * Math.cos(angle),
        p.height / 2 + l.offsetY + r * Math.sin(angle),
        i,
        0,
        followTangent ? ((angle + Math.atan(theta)) * 180) / Math.PI : 0,
      );
    }
    return;
  }

  const b = bounds(l, p);
  for (let j = b.j0; j <= b.j1; j++)
    for (let i = b.i0; i <= b.i1; i++) {
      const x =
        (i + (l.grid === "hex" && Math.abs(j % 2) === 1 ? 0.5 : 0)) *
          l.spacing +
        l.offsetX;
      const y = j * b.dy + l.offsetY;
      visit(b.cx + x * b.c - y * b.s, b.cy + x * b.s + y * b.c, i, j, 0);
    }
}

export function estimate(p: Project) {
  return p.layers.reduce((n, l) => {
    if (!l.visible || l.kind === "image") return n;
    if (l.grid === "concentric" || l.grid === "sunflower")
      return n + diskLayout(l, p).count;
    if (l.grid === "spiral") return n + spiralLayout(l, p).segments + 1;
    const b = bounds(l, p);
    return n + (b.i1 - b.i0 + 1) * (b.j1 - b.j0 + 1);
  }, 0);
}
export function generate(
  p: Project,
  photos?: ReadonlyMap<string, Sampler>,
): Geometry[] {
  const count = estimate(p);
  if (count > MAX_CANDIDATE_CELLS)
    throw Error(
      "Over 50,000 candidate cells. Increase spacing or hide some layers.",
    );
  return p.layers
    .filter((l): l is Layer => l.visible && l.kind !== "image")
    .map((l) => {
      const sample = layerSampler(l, p, photos),
        rotations = l.fields
          .filter((f) => f.enabled && rotates(f) && !localController(f))
          .map((f) => ({
            sample: sampler(f, p),
            amount: f.line!.rotation * f.strength,
          })),
        locals = l.fields.flatMap((f) => {
          const control = localController(f);
          return control && f.enabled
            ? [{ control, strength: f.strength, weight: sampler(f, p) }]
            : [];
        }),
        hasBase = l.fields.some((f) => isBaseField(f, photos)),
        points: Instance[] = [];
      if (!hasBase && !locals.some(({ control }) => control.target === "size"))
        return { layer: l, points };
      visitSites(l, p, (baseX, baseY, i, j, pathRotation) => {
        const jitter = l.jitter?.enabled ? l.jitter : null;
        const random = (channel: number) =>
          cellRandom(jitter?.seed ?? 0, i, j, channel);
        const distance = jitter
          ? Math.sqrt(random(0)) * jitter.position * l.spacing
          : 0;
        const direction = jitter ? random(1) * Math.PI * 2 : 0;
        const x = baseX + Math.cos(direction) * distance,
          y = baseY + Math.sin(direction) * distance;
        // Sample the original grid to preserve the authored field composition.
        const t = sample(baseX, baseY);
        let size = hasBase
          ? Math.sqrt(l.min * l.min + t * (l.max * l.max - l.min * l.min)) *
            (jitter ? 1 + (random(2) * 2 - 1) * jitter.size : 1)
          : 0;
        let rotation =
          pathRotation +
          rotations.reduce(
            (angle, f) => angle + f.amount * (f.sample(baseX, baseY) ?? 0),
            0,
          ) +
          (jitter?.rotation ? (random(3) * 2 - 1) * jitter.rotation : 0);
        // Apply local targets to the finished base pattern, in field order.
        for (const { control, strength, weight } of locals) {
          const influence = (weight(baseX, baseY) ?? 0) * strength;
          if (control.target === "size")
            size += (control.diameter! - size) * influence;
          else {
            let delta = control.rotation - l.rotation - rotation;
            // Tangents may cross the angle seam. Move toward the local target
            // along the shortest arc.
            if (
              (l.grid === "spiral" && l.spiral?.followTangent) ||
              l.grid === "concentric" ||
              l.grid === "sunflower"
            ) {
              delta = (((delta % 360) + 540) % 360) - 180;
            }
            rotation += delta * influence;
          }
        }
        const pad = (size * Math.SQRT2) / 2;
        if (
          size > 0.001 &&
          x + pad >= 0 &&
          y + pad >= 0 &&
          x - pad <= p.width &&
          y - pad <= p.height
        )
          points.push({
            x,
            y,
            size,
            rotation,
          });
      });
      return { layer: l, points };
    });
}
