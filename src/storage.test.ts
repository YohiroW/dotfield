import { describe, expect, it } from "vitest";
import {
  blank,
  fitPicture,
  pictureLayer,
  type Asset,
  type Project,
} from "./model";
import { checkAssetBudget, projectFile, removeUnusedPictures } from "./storage";

const picture: Asset = {
  id: "source",
  kind: "png",
  name: "source.png",
  purpose: "picture",
  data: "",
  width: 64,
  height: 64,
};

describe("project file limits", () => {
  it("counts encoded bytes, including multi-byte SVG text, for the whole library", () => {
    const mb = 1024 * 1024;
    const asset: Asset = {
      ...picture,
      purpose: undefined,
      kind: "svg",
      data: "é".repeat(2 * mb),
    };
    const library = Array(12).fill(asset);
    expect(() => checkAssetBudget(library)).not.toThrow();
    expect(() =>
      checkAssetBudget([...library, { ...asset, data: "x" }]),
    ).toThrow("48 MB");
  });

  it("checks the final serialized byte count even when the assets fit", () => {
    const p = blank();
    const bytes = "\\".repeat(4 * 1024 * 1024);
    p.assets = Array.from({ length: 8 }, (_, i) => ({
      ...picture,
      id: String(i),
      kind: "svg",
      purpose: undefined,
      data: bytes,
    }));
    expect(() => projectFile(p)).toThrow("64 MB");
  });

  it("keeps shared pictures and reusable patterns until the last image is gone", () => {
    const p: Project = blank();
    const pattern = { ...picture, id: "pattern", purpose: undefined };
    p.assets = [picture, pattern];
    p.layers.push(pictureLayer(picture, p), pictureLayer(picture, p));
    p.layers.pop();
    removeUnusedPictures(p);
    expect(p.assets).toEqual([picture, pattern]);
    p.layers.pop();
    removeUnusedPictures(p);
    expect(p.assets).toEqual([pattern]);
  });

  it("rejects fill transforms that cannot be reopened", () => {
    const p = blank();
    const image = pictureLayer(picture, p);
    image.scaleX = 0.5 / picture.width;
    expect(() => fitPicture(image, picture, p, true)).toThrow("out of range");
  });
});
