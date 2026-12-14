import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
async function currentProject(page: Page) {
  await page.getByRole("button", { name: "File", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Save project" }).click();
  const file = await pending;
  return JSON.parse(await readFile((await file.path())!, "utf8"));
}
async function exportArtwork(page: Page, format: "SVG" | "PNG") {
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name:
        format === "SVG" ? /SVG Editable vector/ : /PNG High-resolution image/,
    })
    .click();
  const bytes = await readFile((await (await pending).path())!);
  await page.getByRole("button", { name: "Close dialog" }).click();
  return bytes;
}
test("draw and reshape a line, undo the gesture and reopen its editable coordinates", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Draw line controller" }).click();
  const overlay = page.locator(".line-controller");
  const bounds = (await overlay.boundingBox())!;
  await page.mouse.move(
    bounds.x + 0.2 * bounds.width,
    bounds.y + 0.23 * bounds.height,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + 0.8 * bounds.width,
    bounds.y + 0.73 * bounds.height,
    { steps: 6 },
  );
  await page.mouse.up();
  await page.getByRole("button", { name: "Coordinates", exact: true }).click();
  const endX = page.getByRole("spinbutton", { name: "End X", exact: true });
  expect(Number(await endX.inputValue())).toBeCloseTo(960, -1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Edit Line 1", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await page.getByRole("button", { name: "Coordinates", exact: true }).click();
  const originalEnd = await endX.inputValue();
  const endpoint = (await overlay
    .locator('.line-node[data-part="end"]')
    .boundingBox())!;
  await page.mouse.move(
    endpoint.x + endpoint.width / 2,
    endpoint.y + endpoint.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(endpoint.x - 35, endpoint.y - 20, { steps: 4 });
  await expect(endX).not.toHaveValue(originalEnd);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(endX).toHaveValue(originalEnd);
  const radius = page.getByLabel("Influence radius", { exact: true });
  const originalRadius = await radius.inputValue();
  const side = (await overlay
    .locator('.line-node[data-part="width"]')
    .boundingBox())!;
  await page.mouse.move(side.x + side.width / 2, side.y + side.height / 2);
  await page.mouse.down();
  await page.mouse.move(side.x, side.y + 25, { steps: 5 });
  await page.mouse.up();
  await expect(radius).not.toHaveValue(originalRadius);
  await page
    .getByLabel("Control target", { exact: true })
    .selectOption("rotation");
  await page.getByLabel("Target rotation", { exact: true }).fill("67");
  await page.getByLabel("Target rotation", { exact: true }).blur();
  const p = await currentProject(page);
  const f = p.layers[0].fields.at(-1);
  expect(f.line.rotation).toBe(67);
  expect(f.y).toBeCloseTo(0.23, 2);
  const out = await exportArtwork(page, "SVG");
  const rotations = [...out.toString().matchAll(/rotate\(([-.\d]+)\)/g)].map(
    (m) => Number(m[1]),
  );
  expect(Math.max(...rotations)).toBeCloseTo(67 * f.strength, 1);
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "line.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await page.getByLabel("Edit Line 1", { exact: true }).click();
  await expect(page.getByLabel("Target rotation", { exact: true })).toHaveValue(
    "67",
  );
});
test("edits the one-sided preset and reopens its line settings", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Presets", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Preview preset 11 · Cobalt escarpment",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Apply preset" }).click();
  const edit = page.getByLabel("Edit Line controller", { exact: true });
  await edit.click();
  const side = page.getByLabel("Affected side");
  const infinite = page.getByRole("checkbox", { name: "Infinite extension" });
  await expect(side).toHaveValue("right");
  await expect(infinite).toBeChecked();
  const svg = await exportArtwork(page, "SVG");
  await side.selectOption("left");
  expect(await exportArtwork(page, "SVG")).not.toEqual(svg);
  await infinite.uncheck();
  const p = await currentProject(page);
  expect(p.layers[0].fields[0].line).toMatchObject({
    side: "left",
    infinite: false,
  });
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "cobalt.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await edit.click();
  await expect(side).toHaveValue("left");
  await expect(infinite).not.toBeChecked();
});
test("photo tone inverts a grayscale ramp in both exports and survives autosave", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "New project" }).click();
  const selectedLayer = page.locator(".layer-card.selected");
  await selectedLayer.hover();
  await selectedLayer.getByRole("button", { name: /^Delete layer / }).click();
  const ramp = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d")!,
      g = ctx.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, "black");
    g.addColorStop(1, "white");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return c.toDataURL().split(",")[1];
  });
  await page.locator('input[accept=".png,.jpg,.jpeg,.webp"]').setInputFiles({
    name: "ramp.png",
    mimeType: "image/png",
    buffer: Buffer.from(ramp, "base64"),
  });
  await page.getByRole("button", { name: "Create photo halftone" }).click();
  const sourceRow = page.locator(".layer-card").filter({
    has: page.getByRole("radio", {
      name: "Select layer ramp.png",
      exact: true,
    }),
  });
  await expect(sourceRow).toContainText("Hidden · Excluded from export");
  await sourceRow.getByRole("button", { name: /Show layer/ }).click();
  await expect(sourceRow).toContainText("Include in export");
  await sourceRow.getByRole("button", { name: /Hide layer/ }).click();
  await expect(page.getByLabel("Tone source", { exact: true })).toContainText(
    "ramp.png",
  );
  await expect(page.getByLabel("Live artwork preview")).toBeVisible();
  await page.getByRole("button", { name: "Compare source" }).click();
  const divider = page.getByRole("slider", { name: "Comparison divider" });
  await divider.focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(divider).toHaveAttribute("aria-valuenow", "60");
  async function ink(format: "SVG" | "PNG") {
    const bytes = await exportArtwork(page, format);
    if (format === "SVG") expect(bytes.toString()).not.toContain("<image");
    return await page.evaluate(
      async ({ b64, format }) => {
        const im = new Image();
        im.src =
          "data:image/" +
          (format === "SVG" ? "svg+xml" : "png") +
          ";base64," +
          b64;
        await im.decode();
        const c = document.createElement("canvas");
        c.width = 160;
        c.height = 160;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(im, 0, 0, 160, 160);
        const pixels = ctx.getImageData(0, 0, 160, 160).data;
        let left = 0,
          right = 0;
        for (let y = 0; y < 160; y++)
          for (let x = 0; x < 40; x++) {
            left += 255 - pixels[(y * 160 + x) * 4];
            right += 255 - pixels[(y * 160 + x + 120) * 4];
          }
        return left / right;
      },
      { b64: bytes.toString("base64"), format },
    );
  }
  expect(await ink("SVG")).toBeGreaterThan(2);
  expect(await ink("PNG")).toBeGreaterThan(2);
  await page.getByRole("checkbox", { name: "Invert" }).check();
  expect(await ink("SVG")).toBeLessThan(0.5);
  expect(await ink("PNG")).toBeLessThan(0.5);
  await expect(page.locator(".local-label")).toHaveText("Saved on this device");
  await page.reload();
  expect(await ink("SVG")).toBeLessThan(0.5);
});
test("imports the legacy fixture and matches its pre-refactor PNG", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .locator('input[accept=".json"]')
    .setInputFiles("tests/fixtures/v1-contour.halftone.json");
  await expect(page.getByLabel("Project name")).toHaveValue("v1-contour");
  const actual = await exportArtwork(page, "PNG");
  const golden = await readFile("tests/fixtures/v1-contour.png");
  const mean = await page.evaluate(
    async ([a, b]) => {
      const decode = async (base64: string) => {
        const im = new Image();
        im.src = "data:image/png;base64," + base64;
        await im.decode();
        const c = document.createElement("canvas");
        c.width = im.width;
        c.height = im.height;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(im, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const x = await decode(a),
        y = await decode(b);
      if (x.length !== y.length) return Infinity;
      let total = 0;
      for (let i = 0; i < x.length; i++) total += Math.abs(x[i] - y[i]);
      return total / x.length;
    },
    [actual.toString("base64"), golden.toString("base64")],
  );
  expect(mean).toBeLessThan(0.25);
});

test("the arrow edits line handles without redrawing the line on background drags", async ({
  page,
}) => {
  await page.goto("/");
  const pen = page.getByRole("button", { name: "Draw line controller" });
  const arrow = page.getByRole("button", {
    name: "Select or move field center",
  });
  await pen.click();
  await expect(arrow).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(arrow).toHaveAttribute("aria-pressed", "true");
  await pen.click();
  await page.keyboard.press("Enter");
  await expect(arrow).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Coordinates", exact: true }).click();
  await expect(pen).toHaveAttribute("aria-pressed", "false");
  const r = (await page.locator(".artboard").boundingBox())!;
  const x = page.getByLabel("Start X", { exact: true });
  const initial = await x.inputValue();
  await page.mouse.move(r.x + 0.1 * r.width, r.y + 0.1 * r.height);
  await page.mouse.down();
  await page.mouse.move(r.x + 0.8 * r.width, r.y + 0.7 * r.height, {
    steps: 4,
  });
  await page.mouse.up();
  await expect(x).toHaveValue(initial);
});

test("axis scrubbing preserves the other coordinate and undoes separately from typing", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Draw line controller" }).click();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Coordinates", exact: true }).click();
  const x = page.getByRole("spinbutton", { name: "End X", exact: true });
  const y = page.getByRole("spinbutton", { name: "End Y", exact: true });
  const initialX = await x.inputValue();
  const initialY = await y.inputValue();
  await x.fill("514.775");
  const handle = page
    .getByRole("group", { name: "End (px)", exact: true })
    .getByText("X", { exact: true });
  await handle.scrollIntoViewIfNeeded();
  const bounds = (await handle.boundingBox())!;
  const start = bounds.x + bounds.width / 2;
  const top = bounds.y + bounds.height / 2;
  await page.mouse.move(start, top);
  await page.mouse.down();
  await page.mouse.move(start + 28, top + 15, { steps: 8 });
  await page.mouse.up();
  await expect(x).toHaveValue("542.775");
  await expect(y).toHaveValue(initialY);
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await undo.click();
  await expect(x).toHaveValue("514.775");
  await undo.click();
  await expect(x).toHaveValue(initialX);
});

test("mobile line placement returns to selection and exposes the target and radius", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Draw line controller" }).click();
  await page.keyboard.press("Enter");
  const radius = page.getByLabel("Influence radius", { exact: true });
  await expect(radius).toBeInViewport({ ratio: 1 });
  await expect(
    page.getByLabel("Control target", { exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Artwork" })
    .click();
  await page
    .getByRole("button", { name: "Select or move field center" })
    .click();
  await expect(
    page.getByRole("button", { name: "Draw line controller" }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("dragging the comparison divider keeps the artwork free of selection highlights", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Compare source" }).click();
  const divider = page.getByRole("slider", { name: "Comparison divider" });
  const board = (await page.locator(".artboard").boundingBox())!;
  const y = board.y + board.height / 2;
  await page.mouse.move(board.x + board.width / 2, y);
  await page.mouse.down();
  for (const percent of [25, 75, 50]) {
    await page.mouse.move(board.x + (board.width * percent) / 100, y, {
      steps: 4,
    });
    await expect(divider).toHaveAttribute("aria-valuenow", String(percent));
    expect(await page.evaluate(() => window.getSelection()?.isCollapsed)).toBe(
      true,
    );
  }
  await page.mouse.up();
  await page.keyboard.press("ArrowRight");
  await expect(divider).toHaveAttribute("aria-valuenow", "51");
});

test("comparison stays available during local line edits and the divider remains draggable", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .locator('input[accept=".png,.jpg,.jpeg,.webp"]')
    .setInputFiles("tests/fixtures/v1-contour.png");
  await page.getByRole("button", { name: "Create photo halftone" }).click();
  // The field being compared need not be the first photo field in the stack.
  await page.getByRole("button", { name: "Duplicate field" }).click();
  const compare = page.getByRole("button", { name: "Compare source" });
  await compare.click();
  await page.getByRole("button", { name: "Draw line controller" }).click();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Coordinates", exact: true }).click();
  await expect(compare).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".line-controller")).toBeVisible();
  const divider = page.getByRole("slider", { name: "Comparison divider" });
  const handle = (await divider.boundingBox())!;
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(handle.x + 60, handle.y + handle.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  expect(Number(await divider.getAttribute("aria-valuenow"))).toBeGreaterThan(
    52,
  );
  const endX = page.getByLabel("End X", { exact: true });
  const before = await endX.inputValue();
  const endpoint = (await page
    .locator('.line-node[data-part="end"]')
    .boundingBox())!;
  await page.mouse.move(
    endpoint.x + endpoint.width / 2,
    endpoint.y + endpoint.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(endpoint.x + 30, endpoint.y + 15, { steps: 3 });
  await page.mouse.up();
  await expect(endX).not.toHaveValue(before);
  await compare.click();
  await expect(divider).toHaveCount(0);
});

test("a photo can start an editable document from the compact toolbar, in one undo step", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  const action = page.getByRole("button", {
    name: "New from photo",
    exact: true,
  });
  await expect(action).toBeInViewport({ ratio: 1 });
  const chooser = page.waitForEvent("filechooser");
  await action.click();
  await (await chooser).setFiles("tests/fixtures/v1-contour.png");
  await expect(page.getByLabel("Project name")).toHaveValue("v1-contour");
  await expect(page.getByLabel("Tone source", { exact: true })).toContainText(
    "v1-contour.png",
  );
  const p = await currentProject(page);
  expect([p.width, p.height]).toEqual([480, 320]);
  expect(
    p.layers.map((l: { kind: string; visible: boolean }) => [
      l.kind,
      l.visible,
    ]),
  ).toEqual([
    ["image", false],
    ["dots", true],
  ]);
  expect(p.layers[1].fields[0].photo.pictureId).toBe(p.layers[0].id);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("Untitled");
});

test("places and edits a point over photo tone, preserving the surrounding artwork in both exports", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const before = {
    SVG: await exportArtwork(page, "SVG"),
    PNG: await exportArtwork(page, "PNG"),
  };
  const add = page.getByLabel("Add field", { exact: true });
  const count = await page.locator(".field-card").count();
  await add.selectOption("point");
  await page.keyboard.press("Escape");
  await expect(page.locator(".field-card")).toHaveCount(count);
  await add.selectOption("point");
  const overlay = page.locator(".line-controller");
  await overlay.click();
  const row = page.getByRole("radio", { name: "Edit Point 1", exact: true });
  await expect(row).toHaveAttribute("aria-checked", "true");
  await expect(
    page.getByRole("button", { name: "Select or move field center" }),
  ).toHaveAttribute("aria-pressed", "true");
  const radius = page.getByLabel("Influence radius", { exact: true });
  await radius.fill("105");
  await radius.blur();
  const handle = (await overlay
    .locator('.line-node[data-part="width"]')
    .boundingBox())!;
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(handle.x + 36, handle.y + handle.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  await expect(radius).not.toHaveValue("105");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(radius).toHaveValue("105");
  await page.getByLabel("Target diameter", { exact: true }).fill("40");
  await page.getByLabel("Target diameter", { exact: true }).blur();
  for (const format of ["SVG", "PNG"] as const) {
    const after = await exportArtwork(page, format);
    const diff = await page.evaluate(
      async ([first, second, mime]) => {
        async function pixels(base64: string) {
          const img = new Image();
          img.src = "data:image/" + mime + ";base64," + base64;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(0, 0, canvas.width, canvas.height);
        }
        const [a, b] = await Promise.all([pixels(first), pixels(second)]);
        let inside = 0,
          outside = 0;
        for (let y = 0; y < a.height; y++)
          for (let x = 0; x < a.width; x++) {
            const i = 4 * (y * a.width + x);
            if (a.data[i] !== b.data[i]) {
              if (
                Math.hypot(x - a.width / 2, y - a.height / 2) <
                a.width * 0.13
              )
                inside++;
              else outside++;
            }
          }
        return { inside, outside };
      },
      [
        before[format].toString("base64"),
        after.toString("base64"),
        format === "SVG" ? "svg+xml" : "png",
      ],
    );
    expect(diff.inside).toBeGreaterThan(0);
    expect(diff.outside).toBe(0);
  }
  const saved = await currentProject(page);
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "point.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(saved)),
  });
  await row.click();
  await expect(radius).toHaveValue("105");
  await expect(page.getByLabel("Target diameter", { exact: true })).toHaveValue(
    "40",
  );
  await page.getByRole("button", { name: "Place point controller" }).click();
  await overlay.click({ position: { x: 35, y: 40 } });
  await expect(
    page.getByRole("radio", { name: "Edit Point 2", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await row.click();
  await expect(radius).toHaveValue("105");
});

test.describe("touch placement", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("opening the inspector after a tap does not activate the toolbar below it", async ({
    page,
  }) => {
    await page.goto("/");
    const compare = page.getByRole("button", { name: "Compare source" });
    await page.getByRole("button", { name: "Place point controller" }).tap();
    await page.locator(".line-controller").tap();
    await expect(
      page.getByLabel("Target diameter", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByLabel("Influence radius", { exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await expect(compare).toHaveAttribute("aria-pressed", "false");
  });
});
