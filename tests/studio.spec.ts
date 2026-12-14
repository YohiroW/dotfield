import { test, expect } from "@playwright/test";
import { presets } from "../src/model";
test("workbench renders, edits, undoes, persists and exports", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByText("Saved on this device", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Live artwork preview")).toBeVisible();
  await expect(page.locator(".canvas-error")).toHaveCount(0);
  await page.screenshot({ path: "test-results/workbench.png", fullPage: true });
  const initial = await page
    .getByLabel("Grid spacing", { exact: true })
    .inputValue();
  const slider = page
    .locator('[data-slot="slider"]')
    .filter({ has: page.getByRole("slider", { name: "Grid spacing slider" }) });
  const rect = await slider.boundingBox();
  if (!rect) throw Error("missing slider");
  // The first slider update must start a new gesture after the number input blurs.
  await page.getByLabel("Grid spacing", { exact: true }).focus();
  await page.mouse.move(rect.x + rect.width * 0.2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.4, rect.y + rect.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  await expect(
    page.getByLabel("Grid spacing", { exact: true }),
  ).not.toHaveValue(initial);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Grid spacing", { exact: true })).toHaveValue(
    initial,
  );
  await page
    .getByRole("radio", { name: "Staggered grid", exact: true })
    .click();
  await expect(page.locator(".layer-card.selected")).toContainText(
    "Staggered grid",
  );
  await page.getByLabel("Add field").selectOption("radial");
  await expect(
    page.getByRole("heading", { name: "Field properties" }),
  ).toBeVisible();
  const board = await page.locator(".artboard").boundingBox();
  if (!board) throw Error("missing board");
  await page.mouse.click(
    board.x + board.width * 0.25,
    board.y + board.height * 0.35,
  );
  await expect(page.getByLabel("Center X", { exact: true })).toHaveValue(
    "0.25",
  );
  await page.getByRole("button", { name: "Back to layer" }).click();
  await page.getByLabel("Layer name").fill("Interaction test");
  await page.getByLabel("Layer name").blur();
  await expect(
    page.getByText("Saved on this device", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Layer name")).toHaveValue("Interaction test");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const pendingSvg = page.waitForEvent("download");
  await page.getByRole("button", { name: /SVG Editable vector/ }).click();
  const svg = await pendingSvg;
  await svg.saveAs("test-results/export.svg");
  const pendingPng = page.waitForEvent("download");
  await page.getByRole("button", { name: /PNG High-resolution image/ }).click();
  await (await pendingPng).saveAs("test-results/export.png");
  await page.getByRole("button", { name: "Close dialog" }).click();
  const pendingProject = page.waitForEvent("download");
  await page.getByRole("button", { name: /^(File|文件)$/ }).click();
  await page
    .getByRole("menuitem", { name: "Save project", exact: true })
    .click();
  await (await pendingProject).saveAs("test-results/project.json");
  expect(errors).toEqual([]);
});
test("custom SVG and PNG, crop, standalone export, invalid SVG rejection", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByText("Saved on this device", { exact: true }),
  ).toBeVisible();
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill-rule="evenodd" d="M10 10H90V90H10Z M35 35H65V65H35Z"/></svg>';
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "hole.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(svg),
    });
  await expect(
    page.getByText("Imported hole.svg · Uses the layer color", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".canvas-error")).toHaveCount(0);
  await page.getByRole("button", { name: /^Pattern library \(/ }).click();
  await page
    .getByRole("button", { name: "Trim transparent padding", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Restore", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const svgWait = page.waitForEvent("download");
  await page.getByRole("button", { name: /SVG Editable vector/ }).click();
  await (await svgWait).saveAs("test-results/custom.svg");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.screenshot({
    path: "test-results/custom-pattern.png",
    fullPage: true,
  });
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const x = c.getContext("2d")!;
    x.fillStyle = "rgba(255,0,0,0.5)";
    x.beginPath();
    x.arc(32, 32, 20, 0, Math.PI * 2);
    x.fill();
    return c.toDataURL().split(",")[1];
  });
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "alpha.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  await expect(
    page.getByText("Imported alpha.png · Uses the layer color", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Canvas", exact: true }).click();
  await page.getByLabel("Transparent background", { exact: true }).check();
  await page.getByRole("tab", { name: "Selection", exact: true }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(
    page.getByText(
      "PNG pattern cells stay embedded images; they are not converted to vectors.",
    ),
  ).toBeVisible();
  const pngSvgWait = page.waitForEvent("download");
  await page.getByRole("button", { name: /SVG Editable vector/ }).click();
  await (await pngSvgWait).saveAs("test-results/embedded-png.svg");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "bad.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>alert(1)</script></svg>',
      ),
    });
  await expect(page.getByRole("alert")).toContainText("unsupported");
  await expect(page.locator(".section-summary")).toContainText("alpha.png");
});
test("renderer keeps SVG and Canvas appearance aligned", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByText("Saved on this device", { exact: true }),
  ).toBeVisible();
  const results = await page.evaluate(async () => {
    const model = await import("/src/model.ts" as string),
      engine = await import("/src/engine.ts" as string),
      render = await import("/src/render.ts" as string),
      assets = await import("/src/assets.ts" as string);
    const { prepareProjectPhotoSamplers } = await import(
      "/src/photo-sampling.ts" as string
    );
    const { validateProject } = await import("/src/storage.ts" as string);
    const errors = [];
    for (let i = 0; i < model.presets.length; i++) {
      const p = await validateProject(model.preset(i)),
        photos = await prepareProjectPhotoSamplers(p, new Map()),
        g = engine.generate(p, photos),
        canvas = document.createElement("canvas");
      await render.paint(canvas, p, g, 480, 480);
      const svg = await render.exportSvg(p, g),
        url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })),
        im = await assets.loadImage(url),
        other = document.createElement("canvas");
      other.width = 480;
      other.height = 480;
      other.getContext("2d")!.drawImage(im, 0, 0, 480, 480);
      URL.revokeObjectURL(url);
      const a = canvas.getContext("2d")!.getImageData(0, 0, 480, 480).data,
        b = other.getContext("2d")!.getImageData(0, 0, 480, 480).data;
      let diff = 0;
      for (let j = 0; j < a.length; j++) diff += Math.abs(a[j] - b[j]);
      errors.push({
        preset: i,
        mean: diff / a.length,
        count: g.reduce(
          (total: number, group: { points: unknown[] }) =>
            total + group.points.length,
          0,
        ),
      });
    }
    return errors;
  });
  console.log("Canvas vs SVG mean channel error:", results);
  for (const r of results) {
    expect(r.count).toBeGreaterThan(100);
    expect(r.mean).toBeLessThan(8);
  }
});
test("small layout and preset selection", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  await expect(page.locator(".local-label")).toHaveText("Saved on this device");
  await page.getByRole("button", { name: "Presets", exact: true }).click();
  await page.getByRole("button", { name: "Preview preset 6" }).click();
  await page.getByRole("button", { name: "Apply preset" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("Untitled");
  await page.screenshot({
    path: "test-results/narrow-layout.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("material alpha, crop and project round-trip", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const result = await page.evaluate(async () => {
    const m = await import("/src/model.ts" as string),
      e = await import("/src/engine.ts" as string),
      r = await import("/src/render.ts" as string),
      a = await import("/src/assets.ts" as string),
      s = await import("/src/storage.ts" as string);
    const source = document.createElement("canvas");
    source.width = 100;
    source.height = 80;
    const cx = source.getContext("2d")!;
    cx.fillStyle = "rgba(255,0,0,0.5)";
    cx.fillRect(20, 10, 60, 60);
    const png = {
      id: m.uid(),
      name: "alpha.png",
      kind: "png",
      data: source.toDataURL(),
      width: 100,
      height: 80,
    };
    const svg = {
      id: m.uid(),
      name: "outline.svg",
      kind: "svg",
      ...a.cleanSvg(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 100 80" fill="none"><path stroke="#000" stroke-width="5" d="M30 35H90V85H30Z"/></svg>',
      ),
    };
    const results = [];
    for (const asset of [png, svg]) {
      const cropped = await a.cropAsset(asset),
        p = m.blank();
      p.transparent = true;
      p.assets = [cropped];
      Object.assign(p.layers[0], {
        shape: "custom",
        assetId: asset.id,
        color: "#2361bd",
        spacing: 45,
        max: 36,
        rotation: 25,
        fields: [m.field("uniform")],
      });
      const valid = await s.validateProject(JSON.parse(JSON.stringify(p))),
        g = e.generate(valid),
        canvas = document.createElement("canvas");
      await r.paint(canvas, valid, g, 480, 480);
      const text = await r.exportSvg(valid, g),
        url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" })),
        image = await a.loadImage(url),
        other = document.createElement("canvas");
      other.width = 480;
      other.height = 480;
      other.getContext("2d")!.drawImage(image, 0, 0, 480, 480);
      URL.revokeObjectURL(url);
      const left = canvas.getContext("2d")!.getImageData(0, 0, 480, 480).data,
        right = other.getContext("2d")!.getImageData(0, 0, 480, 480).data;
      let total = 0,
        maxAlpha = 0;
      for (let i = 0; i < left.length; i++) {
        total +=
          i % 4 === 3
            ? Math.abs(left[i] - right[i])
            : Math.abs(
                (left[i] * left[i - (i % 4) + 3]) / 255 -
                  (right[i] * right[i - (i % 4) + 3]) / 255,
              );
        if (i % 4 === 3) maxAlpha = Math.max(maxAlpha, left[i]);
      }
      results.push({
        kind: asset.kind,
        error: total / left.length,
        maxAlpha,
        crop: cropped.crop,
        embedded: text.includes("data:image/png;base64,"),
        vector: text.includes("<path"),
      });
    }
    const bad = m.blank();
    bad.layers[0].spacing = 0;
    let rejected = false;
    try {
      await s.validateProject(bad);
    } catch {
      rejected = true;
    }
    return { results, rejected };
  });
  expect(result.rejected).toBe(true);
  for (const r of result.results) expect(r.error).toBeLessThan(8);
  expect(result.results[0].maxAlpha).toBeGreaterThan(120);
  expect(result.results[0].maxAlpha).toBeLessThanOrEqual(128);
  expect(result.results[0].embedded).toBe(true);
  expect(result.results[1].vector).toBe(true);
  expect(result.results[0].crop).toEqual({ x: 20, y: 10, w: 60, h: 60 });
});
test("project import restores materials and rejects invalid projects", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const json = await page.evaluate(async () => {
    const m = await import("/src/model.ts" as string);
    const project = m.preset(5);
    project.name = "My stars";
    project.customName = true;
    return JSON.stringify(project);
  });
  await page
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles({
      name: "star.halftone.json",
      mimeType: "application/json",
      buffer: Buffer.from(json),
    });
  await expect(page.getByLabel("Project name")).toHaveValue("My stars");
  await expect(page.locator(".section-summary")).toContainText(
    "four-point-star.svg",
  );
  await page
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"version":99}'),
    });
  await expect(page.getByRole("alert")).toContainText(
    "Unsupported project version",
  );
  await expect(page.getByLabel("Project name")).toHaveValue("My stars");
});

test("toolbar presets preview before applying and restore focus on back and cancel", async ({
  page,
}) => {
  await page.goto("/");
  const name = page.getByLabel("Project name");
  await name.fill("Poster draft");
  await name.blur();
  const trigger = page
    .getByRole("banner")
    .getByRole("button", { name: "Presets", exact: true });
  await expect(page.getByRole("button", { name: /^Preview / })).toHaveCount(0);
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Presets" });
  await expect(dialog.getByRole("button", { name: /^Preview / })).toHaveCount(
    presets.length,
  );
  const tile = dialog.getByRole("button", {
    name: "Preview preset 2",
  });
  await expect(dialog.locator(".preset-card[title]")).toHaveCount(0);
  // A hidden photo source must still drive the dots in the preset preview.
  await expect
    .poll(() =>
      tile.locator("canvas").evaluate((canvas) => {
        const { width, height } = canvas;
        const data = canvas
          .getContext("2d")!
          .getImageData(0, 0, width, height).data;
        let inkPixels = 0;
        for (let i = 0; i < data.length; i += 4)
          if (data[i] < 100 && data[i + 3] === 255) inkPixels++;
        return inkPixels / (width * height);
      }),
    )
    .toBeGreaterThan(0.03);
  await tile.click();
  await expect(name).toHaveValue("Poster draft");
  await expect(dialog).toContainText("replaces this composition");
  await expect(
    dialog.getByRole("heading", { name: "Preview preset 2" }),
  ).toHaveClass(/sr-only/);
  const back = dialog.getByRole("button", { name: "Back to presets" });
  await expect(back).toBeFocused();
  await back.press("Enter");
  await expect(tile).toBeFocused();
  await tile.press("Enter");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(name).toHaveValue("Poster draft");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await tile.click();
  await page.getByRole("button", { name: "Apply preset", exact: true }).click();
  await expect(name).toHaveValue("Poster draft");
  await expect(page.locator(".layer-card.selected")).toContainText(
    "Vermilion plate",
  );
  await expect(trigger).toBeFocused();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".layer-card")).toContainText([
    "pear.png",
    "Black plate",
  ]);
  await expect(name).toHaveValue("Poster draft");
});
