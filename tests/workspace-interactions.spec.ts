import { expect, test } from "@playwright/test";

test.describe("touch canvas tools", () => {
  test.use({ hasTouch: true });
  test("the inspector leaves every touch target reachable, including compare and fit", async ({
    page,
  }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Workspace panels" });
    for (const [width, height] of [
      [568, 320],
      [667, 375],
      [320, 740],
    ]) {
      await page.setViewportSize({ width, height });
      await nav.getByRole("button", { name: "Inspector" }).tap();
      await expect(page.getByLabel("Layer name")).toBeVisible();
      const controls = page.locator(".canvas-toolbar button");
      await expect(controls).toHaveCount(9);
      const inaccessible = await controls.evaluateAll((buttons) =>
        buttons
          .filter((button) => {
            const rect = button.getBoundingClientRect();
            if (rect.width < 44 || rect.height < 44) return true;
            return [
              rect.left + 2,
              rect.left + rect.width / 2,
              rect.right - 2,
            ].some((x) =>
              [rect.top + 2, rect.top + rect.height / 2, rect.bottom - 2].some(
                (y) => !button.contains(document.elementFromPoint(x, y)),
              ),
            );
          })
          .map((button) => button.getAttribute("aria-label")),
      );
      expect(inaccessible, width + "px").toEqual([]);
      const zoom = page.locator(".zoom-value");
      const initial = await zoom.innerText();
      await page.getByRole("button", { name: "Zoom out" }).tap();
      await expect(zoom).not.toHaveText(initial);
      await page.getByRole("button", { name: "Zoom in" }).tap();
      await expect(zoom).toHaveText(initial);
      await page.getByRole("button", { name: "Zoom in" }).tap();
      await page.getByRole("button", { name: "Fit to window" }).tap();
      await expect(zoom).toHaveText(initial);
      await nav.getByRole("button", { name: "Artwork", exact: true }).tap();
    }
  });
});

test("hiding guides preserves the current layer, controller and image selection", async ({
  page,
}) => {
  await page.goto("/");
  const hide = page.getByRole("button", { name: "Hide guides" });
  const show = page.getByRole("button", { name: "Show guides" });
  for (const selector of [
    ".field-handle",
    ".line-controller",
    ".image-selection",
  ]) {
    if (selector === ".line-controller") {
      await page.getByRole("button", { name: "Draw line controller" }).click();
      await page.keyboard.press("Enter");
    } else if (selector === ".image-selection") {
      await page
        .getByLabel("Import image layer")
        .setInputFiles("tests/fixtures/v1-contour.png");
    }
    const overlay = page.locator(selector);
    await expect(overlay).toBeVisible();
    const selected = page.locator(".selected .row-select");
    const before = await selected.allTextContents();
    await hide.click();
    await expect(overlay).toBeHidden();
    await show.click();
    await expect(overlay).toBeVisible();
    expect(await selected.allTextContents()).toEqual(before);
  }
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".image-selection")).toBeHidden();
});

test("deleting a selection keeps the neighboring row and handles the last layer", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "New project" }).click();
  const add = page.getByLabel("Add layer", { exact: true });
  for (let i = 0; i < 3; i++) {
    await add.selectOption("dots");
  }
  const rows = page.locator(".layer-card");
  const selected = page.locator(".layer-card.selected");
  const remove = async (index: number) => {
    await rows.nth(index).hover();
    await rows
      .nth(index)
      .getByRole("button", { name: /^Delete layer/ })
      .click();
  };
  await remove(0);
  await expect(selected).toContainText("Layer 3");
  await remove(2);
  await expect(selected).toContainText("Layer 3");
  await rows.last().getByRole("radio").click();
  await remove(1);
  await expect(selected).toContainText("Layer 3");
  await remove(0);
  await expect(rows).toHaveCount(0);
  await expect(page.getByText("No layers yet")).toBeVisible();
});

test("both picture gestures roll back on Escape, pointer cancellation and capture loss", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByLabel("Import image layer")
    .setInputFiles("tests/fixtures/v1-contour.png");
  const x = page.getByLabel("Image center X", { exact: true });
  const width = page.getByLabel("Image width", { exact: true });
  const original = [await x.inputValue(), await width.inputValue()];
  for (const resizing of [false, true]) {
    const target = resizing
      ? page.getByRole("button", { name: "Resize image: bottom edge" })
      : page.locator(".artboard");
    const owner = resizing ? target : page.locator("#artwork");
    const observed = resizing
      ? page.getByLabel("Image height", { exact: true })
      : x;
    const start = await observed.inputValue();
    for (const action of [
      "Escape",
      "undo",
      "pointercancel",
      "lostpointercapture",
      "commit",
    ]) {
      const rect = (await target.boundingBox())!;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + 23, cy - 25, { steps: 3 });
      await expect(observed).not.toHaveValue(start);
      if (action === "Escape") {
        await page.keyboard.press("Escape");
      } else if (action === "undo") {
        await page.keyboard.press("Control+z");
        await page.mouse.move(cx + 26, cy - 27);
      } else if (action === "pointercancel") {
        await owner.dispatchEvent("pointercancel", { pointerId: 1 });
      } else if (action === "lostpointercapture") {
        await owner.evaluate((el) => el.releasePointerCapture(1));
        await page.mouse.move(cx + 26, cy - 27);
      }
      await page.mouse.up();
      if (action === "commit") {
        await expect(observed).not.toHaveValue(start);
        await page.getByRole("button", { name: "Undo", exact: true }).click();
      }
      await expect(observed).toHaveValue(start);
      expect([await x.inputValue(), await width.inputValue()]).toEqual(
        original,
      );
    }
  }
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(x).toHaveCount(0);
});
