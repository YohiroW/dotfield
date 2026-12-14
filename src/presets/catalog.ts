import {
  blank,
  field,
  layer,
  pictureLayer,
  photoHalftoneLayer,
  uid,
  type Asset,
  type Field,
  type Layer,
  type Project,
  type ProjectLayer,
} from "../model";
import pear from "./pear.json" with { type: "json" };
import sunburst from "./sunburst.json" with { type: "json" };

function ink(settings: Partial<Layer>, ...fields: Field[]): Layer {
  return { ...layer(), ...settings, fields };
}

function hiddenSource(
  p: Project,
  image: Pick<Asset, "name" | "data" | "width" | "height">,
) {
  const asset: Asset = { ...image, id: uid(), purpose: "picture", kind: "png" };
  const source = pictureLayer(asset, p);
  source.visible = false;
  p.assets.push(asset);
  return source;
}

// Each recipe uses the same units and field order as the editor inspector.
function pearPrint(p: Project, twoInks: boolean): ProjectLayer[] {
  const source = hiddenSource(p, pear);
  const tone = (channel: "red" | "blue" | "luma", contrast: number): Field => ({
    ...field("photo"),
    photo: { pictureId: source.id, channel, contrast },
  });

  if (twoInks) {
    p.background = "#fff2d6";
    return [
      ink(
        {
          name: "Vermilion plate",
          color: "#ff5237",
          spacing: 22,
          angle: 15,
          max: 30,
        },
        tone("blue", 1.4),
      ),
      ink(
        {
          name: "Teal plate",
          color: "#006579",
          spacing: 22,
          angle: 75,
          max: 27,
          offsetX: 4,
          blend: "multiply",
        },
        tone("red", 1.25),
      ),
      source,
    ];
  }
  p.background = "#f4eddb";
  return [
    ink(
      {
        name: "Black plate",
        color: "#282622",
        spacing: 13,
        angle: 45,
        max: 18,
        gamma: 1.1,
      },
      tone("luma", 1.15),
    ),
    source,
  ];
}

function stamp(p: Project, name: string, viewSize: number, path: string) {
  const id = uid();
  p.assets.push({
    id,
    name,
    kind: "svg",
    width: viewSize,
    height: viewSize,
    data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}"><path fill="currentColor" d="${path}"/></svg>`,
  });
  return id;
}

const radialGrid = {
  color: "#262624",
  grid: "hex",
  spacing: 18,
  max: 18,
} as const;

export const presetNames = [
  "Newsprint still life",
  "Two-ink still life",
  "Stipple moon",
  "Houndstooth",
  "Moiré rosettes",
  "Atomic stars",
  "Optical fold",
  "Radial gradient",
  "Concentric ripples",
  "Sunburst",
  "Cobalt escarpment",
] as const;

export const presets: readonly ((project: Project) => ProjectLayer[])[] = [
  (p) => pearPrint(p, false),
  (p) => pearPrint(p, true),
  function stippleMoon(p) {
    p.background = "#121e35";
    return [
      ink(
        {
          color: "#f5e3b6",
          spacing: 10,
          max: 19,
          gamma: 0.5,
          jitter: {
            enabled: true,
            position: 0.83,
            size: 0.55,
            rotation: 0,
            seed: 1972,
          },
        },
        { ...field("noise"), seed: 74, scale: 0.16, detail: 4 },
        { ...field("radial"), x: 0.5, y: 0.49, scale: 0.4, blend: "multiply" },
        {
          ...field("rings"),
          x: 0.66,
          y: 0.39,
          scale: 1,
          frequency: 1.1,
          phase: 0.5,
          blend: "multiply",
        },
        {
          ...field("linear"),
          x: 0.55,
          angle: -155,
          scale: 0.55,
          blend: "multiply",
        },
      ),
    ];
  },
  function houndstooth(p) {
    p.background = "#f6e9cc";
    const assetId = stamp(
      p,
      "twill.svg",
      8,
      "M0 0h4v4H0z M4 0h2L4 2z M8 0v2L6 4H4z M0 4h2L0 6z M4 4v2L2 8H0z",
    );
    return [
      ink(
        {
          color: "#394b3d",
          shape: "custom",
          assetId,
          angle: -12,
          rotation: -12,
          spacing: 74,
          max: 74,
        },
        field("uniform"),
      ),
    ];
  },
  function moireRosettes(p) {
    p.background = "#fcf4e3";
    return [
      ink(
        { name: "Ultramarine plate", color: "#294ac0", spacing: 27, max: 21 },
        field("uniform"),
      ),
      ink(
        {
          name: "Carmine plate",
          color: "#e33a5b",
          spacing: 27,
          max: 21,
          angle: 4,
          blend: "multiply",
        },
        field("uniform"),
      ),
    ];
  },
  function atomicStars(p) {
    p.background = "#163f43";
    const assetId = stamp(
      p,
      "four-point-star.svg",
      100,
      "M50 0Q56 44 100 50Q56 56 50 100Q44 56 0 50Q44 44 50 0Z",
    );
    return [
      ink(
        {
          name: "Porcelain stars",
          color: "#fff2cc",
          shape: "custom",
          assetId,
          grid: "hex",
          spacing: 84,
          min: 10,
          max: 97,
          rotation: 12,
        },
        { ...field("rings"), x: 0.15, y: 0.25, frequency: 1.4, scale: 1.1 },
      ),
      ink(
        {
          name: "Ochre satellites",
          color: "#eda348",
          grid: "hex",
          spacing: 84,
          max: 14,
          offsetX: 42,
        },
        field("uniform"),
      ),
    ];
  },
  function opticalFold(p) {
    p.background = "#f3d444";
    return [
      ink(
        { color: "#222224", shape: "square", spacing: 32, max: 25 },
        field("uniform"),
        {
          ...field("line"),
          x: 0.13,
          y: 0.19,
          scale: 0.31,
          line: { endX: 0.86, endY: 0.74, target: "rotation", rotation: 140 },
        },
        {
          ...field("line"),
          x: 0.04,
          y: 0.66,
          scale: 0.18,
          line: { endX: 0.64, endY: 0.99, target: "rotation", rotation: -45 },
        },
      ),
    ];
  },
  () => [ink(radialGrid, { ...field("radial"), scale: 0.45 })],
  () => [ink(radialGrid, { ...field("rings"), scale: 0.8, frequency: 4 })],
  function sunburstPrint(p) {
    const source = hiddenSource(p, sunburst);
    return [{ ...photoHalftoneLayer(source), ...radialGrid }, source];
  },
  function cobaltEscarpment(p) {
    p.background = "#f8f1df";
    return [
      ink(
        {
          name: "Cobalt escarpment",
          color: "#2049a8",
          grid: "hex",
          spacing: 24,
          max: 28,
        },
        {
          ...field("line"),
          x: 0.38,
          y: 0.55,
          scale: 0.43,
          line: {
            endX: 0.6,
            endY: 0.39,
            target: "size",
            rotation: 90,
            side: "right",
            infinite: true,
          },
        },
      ),
    ];
  },
];

export function preset(index = 0): Project {
  const p: Project = blank();
  p.layers = presets[index](p);
  return p;
}
