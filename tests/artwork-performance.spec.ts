import { expect, test } from "@playwright/test";

test("photo geometry is reused for appearance edits and invalidated by its source", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const { blank, field } = await import("/src/model.ts" as string);
    const { buildArtworkGeometry } = await import(
      "/src/components/editor/artwork-geometry.ts" as string
    );
    function image(color: string) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 8;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 8, 8);
      return canvas.toDataURL();
    }
    const p = blank();
    const photo = field("photo");
    photo.photo.pictureId = "source";
    Object.assign(p.layers[0], { fields: [photo], min: 0, spacing: 20 });
    p.assets.push({
      id: "asset",
      name: "Source.png",
      kind: "png",
      purpose: "picture",
      data: image("#000"),
      width: 8,
      height: 8,
    });
    const source = {
      kind: "image",
      id: "source",
      name: "Source",
      assetId: "asset",
      visible: false,
      locked: false,
      exportEnabled: false,
      opacity: 1,
      blend: "normal",
      x: p.width / 2,
      y: p.height / 2,
      scaleX: 80,
      scaleY: 80,
      rotation: 0,
    };
    p.layers.push(source);
    const pixels = new Map();
    const first = await buildArtworkGeometry(p, new Map(), pixels);
    const layer = { ...p.layers[0], color: "#df22b5", opacity: 0.5 };
    const appearance = await buildArtworkGeometry(
      { ...p, layers: [layer, { ...source, opacity: 0.15 }] },
      first.cache,
      pixels,
    );
    const moved = await buildArtworkGeometry(
      { ...p, layers: [layer, { ...source, x: source.x - 80 }] },
      appearance.cache,
      pixels,
    );
    const replaced = await buildArtworkGeometry(
      { ...p, assets: [{ ...p.assets[0], data: image("#fff") }] },
      first.cache,
      pixels,
    );
    const restored = await buildArtworkGeometry(p, replaced.cache, pixels);
    return {
      reused: appearance.geometry[0].points === first.geometry[0].points,
      color: appearance.geometry[0].layer.color,
      moved: moved.geometry[0].points[0].x !== first.geometry[0].points[0].x,
      first: first.geometry[0].points.length,
      replaced: replaced.geometry[0].points.length,
      restored: restored.geometry[0].points.length,
    };
  });
  expect(result.reused).toBe(true);
  expect(result.color).toBe("#df22b5");
  expect(result.moved).toBe(true);
  expect(result.first).toBeGreaterThan(0);
  expect(result.replaced).toBe(0);
  expect(result.restored).toBe(result.first);
});

test("dense artwork keeps updating throughout a grid drag", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1700, height: 1100 });
  await page.goto("/");
  await expect(
    page.getByText("Saved on this device", { exact: true }),
  ).toBeVisible();
  const project = await page.evaluate(async () => {
    const { preset } = await import("/src/model.ts" as string);
    const { estimate } = await import("/src/engine.ts" as string);
    const p = preset(2);
    p.layers[0].spacing = 6;
    p.layers[0].max = 6;
    return { p, candidates: estimate(p) };
  });
  expect(project.candidates).toBe(42_849);
  await page
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles({
      name: "density.halftone.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(project.p)),
    });
  const handle = page.getByRole("button", { name: "Move grid origin" });
  await expect(handle).toBeVisible();
  await expect(page.getByLabel("Grid spacing", { exact: true })).toHaveValue(
    "6",
  );
  // Observe completed copies to the visible canvas. The CPU time for the
  // asynchronous paint() call alone does not count missed interactive updates.
  await page.evaluate(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    const times: number[] = [];
    CanvasRenderingContext2D.prototype.drawImage = function (
      this: CanvasRenderingContext2D,
      ...args: unknown[]
    ) {
      Reflect.apply(draw, this, args);
      if (this.canvas.matches('canvas[aria-label="Live artwork preview"]')) {
        times.push(performance.now());
        this.canvas.dataset.presentationTimes = JSON.stringify(times);
      }
    } as CanvasRenderingContext2D["drawImage"];
  });
  const box = (await handle.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const preview = page.locator('canvas[aria-label="Live artwork preview"]');
  const sample = async () =>
    JSON.parse(
      (await preview.getAttribute("data-presentation-times")) || "[]",
    ) as number[];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 78, y, { steps: 13 });
  await expect
    .poll(async () => (await sample()).length)
    .toBeGreaterThanOrEqual(4);
  const halfway = (await sample()).length;
  const offset = page.getByLabel("Position offset X", { exact: true });
  const halfwayOffset = Number(await offset.inputValue());
  expect(halfwayOffset).toBeGreaterThan(0);
  await page.mouse.move(x + 156, y, { steps: 13 });
  await expect
    .poll(async () => (await sample()).length)
    .toBeGreaterThanOrEqual(halfway + 4);
  await page.mouse.up();
  expect(Number(await offset.inputValue())).toBeGreaterThan(halfwayOffset);
  const times = await sample();
  const gaps = times.slice(1).map((time, index) => time - times[index]);
  const p95 = gaps.sort((a, b) => a - b)[Math.ceil(gaps.length * 0.95) - 1];
  console.log(
    `Density drag: ${times.length} canvas updates, p95 gap ${p95.toFixed(1)} ms`,
  );
  // Allow for slower or shared test machines while catching a blocked drag.
  expect(p95).toBeLessThan(1000);
});
