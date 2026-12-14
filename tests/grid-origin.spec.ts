import { test, expect, type Locator } from "@playwright/test";

async function center(handle: Locator) {
  await expect(handle).toBeVisible();
  const box = (await handle.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("dragging the rotated grid origin updates the inspector at canvas zoom", async ({
  page,
}) => {
  await page.goto("/");
  const handle = page.getByRole("button", { name: "Move grid origin" });
  const x = page.getByLabel("Position offset X", { exact: true });
  const y = page.getByLabel("Position offset Y", { exact: true });
  await page.getByLabel("Grid angle", { exact: true }).fill("90");
  await x.fill("12");
  await y.fill("-8");
  await page.getByRole("button", { name: "Zoom out" }).click();
  const board = (await page.locator(".artboard").boundingBox())!;
  const scale = board.width / 1200;
  const origin = await center(handle);
  expect(origin.x).toBeCloseTo(board.x + board.width / 2 + 8 * scale, 0);
  expect(origin.y).toBeCloseTo(board.y + board.height / 2 + 12 * scale, 0);

  // Start off-center to catch snapping the handle to the pointer on press.
  const startX = Math.round(origin.x + 5),
    startY = Math.round(origin.y);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  const drag = Math.round(350 * scale);
  await page.mouse.move(startX + drag, startY, { steps: 5 });
  await expect(x).toHaveValue("12");
  expect(
    Math.abs(Number(await y.inputValue()) - (-8 - drag / scale)),
  ).toBeLessThan(1);
  expect((await center(handle)).x).toBeCloseTo(origin.x + drag, 0);
  await page.mouse.up();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(y).toHaveValue("-8");
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 20, startY + 20);
  await expect(x).not.toHaveValue("12");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(x).toHaveValue("12");
  await expect(y).toHaveValue("-8");

  await page.getByLabel("Add field").selectOption("radial");
  await expect(handle).toHaveCount(0);
  await page.mouse.click(board.x + board.width / 4, board.y + board.height / 2);
  expect(
    Number(await page.getByLabel("Center X", { exact: true }).inputValue()),
  ).toBeCloseTo(0.25, 2);
  await page.getByRole("button", { name: "Back to layer" }).click();
  await expect(handle).toBeVisible();
  await expect(x).toHaveValue("12");
  await expect(y).toHaveValue("-8");
});

test("radial layouts move their grid origin in artboard axes and respect pan mode", async ({
  page,
}) => {
  await page.goto("/");
  const handle = page.getByRole("button", { name: "Move grid origin" });
  const x = page.getByLabel("Position offset X", { exact: true });
  const y = page.getByLabel("Position offset Y", { exact: true });
  for (const grid of ["Spiral", "Concentric grid", "Sunflower grid"]) {
    await page.getByRole("radio", { name: grid, exact: true }).click();
    await page.getByLabel("Start angle", { exact: true }).fill("90");
    await x.fill("200");
    await y.fill("-320");
    await handle.focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(x).toHaveValue("210");
    await expect(y).toHaveValue("-320");
  }

  const board = (await page.locator(".artboard").boundingBox())!;
  const awayX = board.x + board.width / 4,
    awayY = board.y + board.height / 4;
  await page.mouse.move(awayX, awayY);
  await page.mouse.down();
  await page.mouse.move(awayX + 30, awayY + 15);
  await page.mouse.up();
  await expect(x).toHaveValue("210");
  await expect(y).toHaveValue("-320");
  await page.getByRole("button", { name: "Pan canvas" }).click();
  await expect(handle).toHaveCount(0);
});

test("the rotated grid reaches the corner of a large canvas and survives resize and reopen", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const file = page.getByRole("button", { name: "File", exact: true });
  await file.click();
  await page.getByRole("menuitem", { name: "New project" }).click();
  await page.getByLabel("Grid spacing", { exact: true }).fill("48");
  await page.getByLabel("Grid angle", { exact: true }).fill("45");
  const canvas = page.getByRole("tab", { name: "Canvas", exact: true });
  const selection = page.getByRole("tab", { name: "Selection", exact: true });
  await canvas.click();
  await page.getByLabel("Canvas width", { exact: true }).fill("4096");
  await page.getByLabel("Canvas height", { exact: true }).fill("4096");
  await selection.click();

  const x = page.getByLabel("Position offset X", { exact: true });
  const handle = page.getByRole("button", { name: "Move grid origin" });
  await x.fill("2896");
  await x.blur();
  await expect(x).toHaveValue("2896");
  const board = (await page.locator(".artboard").boundingBox())!;
  const origin = await center(handle);
  expect(origin.x).toBeCloseTo(board.x + board.width, 0);
  expect(origin.y).toBeCloseTo(board.y + board.height, 0);

  await canvas.click();
  await page
    .getByLabel("Aspect ratio", { exact: true })
    .selectOption("1920x1080");
  await selection.click();
  await file.click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Save project" }).click();
  const path = await (await download).path();
  await x.fill("0");
  await x.blur();
  await page.locator('input[accept=".json"]').setInputFiles(path!);
  await expect(x).toHaveValue("2896");
  await handle.press("Shift+ArrowLeft");
  await expect(x).toHaveValue("2889");

  // At 90° the short canvas side limits the grid's X offset.
  await page.getByRole("radio", { name: "Staggered grid" }).click();
  await page.getByLabel("Grid angle", { exact: true }).fill("90");
  const y = page.getByLabel("Position offset Y", { exact: true });
  await x.fill("-960");
  await y.fill("960");
  await y.blur();
  await expect(x).toHaveValue("-540");
  await expect(y).toHaveValue("960");
});

test("an offset beyond the resized canvas can fold back and commit a typed value", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const x = page.getByLabel("Position offset X", { exact: true });
  // At 45° this preset's vertical extent would keep 580 in bounds.
  await page.getByLabel("Grid angle", { exact: true }).fill("0");
  await x.fill("580");
  await x.press("Enter");
  await page.getByRole("tab", { name: "Canvas", exact: true }).click();
  const width = page.getByLabel("Canvas width", { exact: true });
  await width.fill("640");
  await width.press("Enter");
  await page.getByRole("tab", { name: "Selection", exact: true }).click();
  await expect(x).toHaveAttribute("min", "-320");
  await expect(x).toHaveAttribute("max", "580");

  const scrubber = page
    .getByRole("group", { name: "Position offset (px)", exact: true })
    .locator(".coordinate-handle")
    .first();
  const start = await center(scrubber);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x - 50, start.y);
  await expect(x).toHaveValue("530");
  await page.mouse.move(start.x, start.y);
  await expect(x).toHaveValue("580");
  await page.mouse.up();

  await x.selectText();
  await x.pressSequentially("520");
  await x.blur();
  await expect(x).toHaveValue("520");
  await expect(x).toHaveAttribute("max", "520");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(x).toHaveValue("580");
});

test("reset grid origin recovers an off-canvas handle and can be undone", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const angle = page.getByLabel("Grid angle", { exact: true });
  await angle.fill("45");
  await angle.press("Enter");
  const x = page.getByLabel("Position offset X", { exact: true });
  const y = page.getByLabel("Position offset Y", { exact: true });
  await x.fill("800");
  await y.fill("800");
  await y.press("Enter");
  const handle = page.getByRole("button", { name: "Move grid origin" });
  const board = (await page.locator(".artboard").boundingBox())!;
  expect((await center(handle)).y).toBeGreaterThan(board.y + board.height);

  await page.getByRole("button", { name: "Reset grid origin" }).click();
  await expect(x).toHaveValue("0");
  await expect(y).toHaveValue("0");
  expect((await center(handle)).y).toBeCloseTo(board.y + board.height / 2, 0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(x).toHaveValue("800");
  await expect(y).toHaveValue("800");
});
