import { test, expect } from "@playwright/test";

test("dialogs contain keyboard focus, isolate the editor and restore the trigger", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  for (const name of ["Export", "Presets"]) {
    const trigger = page.getByRole("button", { name, exact: true });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name, exact: true });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Close dialog" }),
    ).toBeFocused();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press(i % 3 ? "Tab" : "Shift+Tab");
      expect(
        await page.evaluate(
          () => !!document.activeElement?.closest('[role="dialog"]'),
        ),
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
});

test("layer and field navigation work from the keyboard and expose selection", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  await page.getByLabel("Add layer", { exact: true }).selectOption("dots");
  const rows = page.locator(".layer-stack .row-select");
  await rows.first().focus();
  await page.keyboard.press("End");
  await expect(rows.last()).toBeFocused();
  await expect(rows.last()).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".field-owner")).toContainText("Black plate");
  await page.keyboard.press("Home");
  await expect(rows.first()).toBeFocused();
  await expect(rows.first()).toHaveAttribute("aria-checked", "true");
  await page.locator(".field-stack .row-select").first().focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Field properties" }),
  ).toBeVisible();
  await expect(page.locator(".inspector-context")).toContainText("Layer 3");
  await page.getByRole("button", { name: "Back to layer" }).click();
  await expect(
    page.getByRole("heading", { name: "Layer properties" }),
  ).toBeVisible();
});

test("canvas settings stay independent and proportions reflect the actual document", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  await expect(
    page.locator(".inspector-scroll").getByRole("heading").first(),
  ).toContainText("Pattern");
  await expect(
    page.getByRole("button", { name: "Image contour", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("tab", { name: "Canvas", exact: true }).click();
  const ratio = page.getByLabel("Aspect ratio", { exact: true });
  await expect(ratio).toHaveValue("1200x1200");
  await ratio.selectOption("1920x1080");
  await expect(page.getByLabel("Canvas width", { exact: true })).toHaveValue(
    "1920",
  );
  await expect(ratio).toHaveValue("1920x1080");
  await page.getByLabel("Canvas width", { exact: true }).fill("900");
  await expect(ratio).toHaveValue("");
  await ratio.selectOption("");
  await expect(page.locator(".canvas-error")).toHaveCount(0);
  await page.getByRole("tab", { name: "Selection", exact: true }).click();
  await expect(page.getByLabel("Layer name")).toBeVisible();
});

test("typing a canvas dimension preserves the draft and undoes in one step", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Canvas", exact: true }).click();
  for (const [axis, value] of [
    ["width", "1920"],
    ["height", "1080"],
  ]) {
    const input = page.getByLabel("Canvas " + axis, { exact: true });
    await input.press("Control+a");
    await input.pressSequentially(value);
    await input.press("Enter");
    await expect(input).toHaveValue(value);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(input).toHaveValue("1200");
  }
});

test("a new project starts fitted in selection mode after panning and zooming", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const board = page.locator(".artboard");
  const original = (await board.boundingBox())!;
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Pan canvas" }).click();
  await page.mouse.move(360, 350);
  await page.mouse.down();
  await page.mouse.move(1320, 390);
  await page.mouse.up();
  expect((await board.boundingBox())!.x).toBeGreaterThan(1100);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "New project" }).click();
  await expect(
    page.getByRole("button", { name: "Select or move field center" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(await board.boundingBox()).toEqual(original);
  await expect(
    page.getByRole("button", { name: "Move grid origin" }),
  ).toBeInViewport();
});

test("percentage editing preserves normalized project values and undo", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const opacity = page.getByLabel("Opacity", { exact: true });
  await expect(opacity).toHaveValue("100");
  await opacity.fill("35");
  await opacity.blur();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(opacity).toHaveValue("100");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(opacity).toHaveValue("35");
  await page.getByRole("button", { name: /^(File|文件)$/ }).click();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("menuitem", { name: "Save project", exact: true })
    .click();
  const file = await pending;
  const stream = await file.createReadStream();
  const buffers = [];
  for await (const chunk of stream!) buffers.push(chunk);
  const saved = JSON.parse(Buffer.concat(buffers).toString());
  expect(saved.layers[0].opacity).toBe(0.35);
});

test("desktop panel toggles stay in place and leave no hidden keyboard stops", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const layers = page.getByRole("button", {
    name: "Layers panel",
    exact: true,
  });
  const inspector = page.getByRole("button", {
    name: "Inspector panel",
    exact: true,
  });
  const leftPosition = await layers.boundingBox();
  const rightPosition = await inspector.boundingBox();
  const toolbar = (await page.getByRole("banner").boundingBox())!;
  expect(leftPosition!.y).toBeGreaterThan(toolbar.y + toolbar.height);
  expect(rightPosition!.y).toBe(leftPosition!.y);
  expect(leftPosition!.x).toBeLessThan(rightPosition!.x);
  const boardBefore = await page.locator(".workspace").boundingBox();
  await layers.press("Enter");
  await inspector.press("Enter");
  await expect(inspector).toBeFocused();
  await expect(layers).toHaveAttribute("aria-expanded", "false");
  await expect(inspector).toHaveAttribute("aria-expanded", "false");
  expect(await layers.boundingBox()).toEqual(leftPosition);
  expect(await inspector.boundingBox()).toEqual(rightPosition);
  await expect(page.locator("#layers-panel")).toBeHidden();
  await expect(page.locator("#inspector-panel")).toBeHidden();
  const boardAfter = await page.locator(".workspace").boundingBox();
  expect(boardAfter!.width).toBeGreaterThan(boardBefore!.width + 500);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => !!document.activeElement?.closest("[hidden]")),
    ).toBe(false);
  }
  await inspector.press("Enter");
  await expect(inspector).toBeFocused();
  await expect(page.getByLabel("Layer name")).toBeVisible();
});

for (const width of [390, 775]) {
  test(`compact editor at ${width}px keeps artwork, files and editing available`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(page.locator(".loading-overlay")).toHaveCount(0);
    const panels = page.getByRole("navigation", { name: "Workspace panels" });
    await panels.getByRole("button", { name: "Layers", exact: true }).click();
    await expect(page.getByLabel("Add layer", { exact: true })).toBeVisible();
    await panels
      .getByRole("button", { name: "Inspector", exact: true })
      .click();
    await expect(page.getByLabel("Layer name")).toBeVisible();
    const board = await page.locator(".artboard").boundingBox();
    const inspector = await page.locator("#inspector-panel").boundingBox();
    expect(board!.height).toBeGreaterThan(100);
    expect(board!.y + board!.height).toBeLessThan(inspector!.y);
    await page.getByLabel("Grid spacing", { exact: true }).fill("40");
    await page.getByLabel("Grid spacing", { exact: true }).blur();
    await page.getByRole("tab", { name: "Canvas", exact: true }).click();
    await expect(
      page.getByLabel("Canvas width", { exact: true }),
    ).toBeVisible();
    const activeTab = page.getByRole("tab", { name: "Canvas", exact: true });
    await expect(activeTab).toHaveAttribute("aria-selected", "true");
    await expect
      .poll(() =>
        activeTab.evaluate((tab) => {
          const list = tab.closest('[role="tablist"]')!;
          const plate = getComputedStyle(list, "::before");
          return (
            new DOMMatrixReadOnly(plate.transform).m41 /
            tab.getBoundingClientRect().width
          );
        }),
      )
      .toBeCloseTo(1, 1);
    await page.screenshot({ path: `test-results/editor-${width}.png` });
    await page.getByRole("button", { name: /^(File|文件)$/ }).click();
    for (const name of ["New project", "Open project", "Save project"]) {
      await expect(
        page.getByRole("menuitem", { name, exact: true }),
      ).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: /^(File|文件)$/ }),
    ).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(
      page.getByRole("menuitem", { name: "Save project", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "Export", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test.describe("touch controls", () => {
  test.use({ hasTouch: true });
  test("small touch viewport keeps controls reachable without horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto("/");
    await expect(page.locator(".loading-overlay")).toHaveCount(0);
    await page
      .getByRole("navigation", { name: "Workspace panels" })
      .getByRole("button", { name: "Inspector", exact: true })
      .click();
    const target = await page
      .locator('[data-slot="slider"]')
      .filter({
        has: page.getByRole("slider", { name: "Grid spacing slider" }),
      })
      .boundingBox();
    expect(target!.height).toBeGreaterThanOrEqual(44);
    const actions = await page.locator(".header-actions").boundingBox();
    expect(actions!.x + actions!.width).toBeLessThanOrEqual(320);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: "test-results/editor-touch-320.png" });
    await page.getByRole("button", { name: /^(File|文件)$/ }).click();
    await expect(
      page.getByRole("menuitem", { name: "Save project", exact: true }),
    ).toBeVisible();
  });
});

test("English browser shows English controls and readable desktop typography", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  expect(await page.locator("body").innerText()).not.toMatch(/[\u3400-\u9fff]/);
  const styles = await page
    .locator(".control-heading")
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return { size: parseFloat(style.fontSize), color: style.color };
    });
  expect(styles.size).toBeGreaterThanOrEqual(12);
  const slider = await page
    .locator('[data-slot="slider"]')
    .filter({ has: page.getByRole("slider", { name: "Grid spacing slider" }) })
    .boundingBox();
  expect(slider!.height).toBeGreaterThanOrEqual(28);
  await expect(page.locator(".local-label")).toHaveText("Saved on this device");
  await page.screenshot({ path: "test-results/editor-desktop.png" });
});

test("parameter sliders expose their values and group a held arrow key into one undo", async ({
  page,
}) => {
  await page.goto("/");
  const slider = page.getByRole("slider", { name: "Grid spacing slider" });
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const initial = Number(await slider.getAttribute("aria-valuenow"));
  await slider.focus();
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("ArrowRight");
  await page.keyboard.up("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", String(initial + 2));
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(slider).toHaveAttribute("aria-valuenow", String(initial));

  await page.getByRole("button", { name: "Random variation" }).click();
  const disabled = page.getByRole("slider", {
    name: "Rotation variation slider",
  });
  await expect(disabled).toBeDisabled();
  await page.getByLabel("Enable variation", { exact: true }).check();
  await expect(disabled).toBeEnabled();
});

test("short viewports keep a usable fit preview clear of the toolbar while adjusting the inspector", async ({
  page,
}) => {
  await page.goto("/");
  for (const [width, height] of [
    [735, 380],
    [600, 320],
    [390, 500],
  ]) {
    await page.setViewportSize({ width, height });
    const nav = page.getByRole("navigation", { name: "Workspace panels" });
    await nav.getByRole("button", { name: "Inspector" }).click();
    await expect(page.getByLabel("Layer name")).toBeVisible();
    // The artboard fits the new panel layout on the next ResizeObserver delivery.
    await expect
      .poll(async () => {
        const board = (await page.locator(".artboard").boundingBox())!;
        const tools = (await page.locator(".canvas-toolbar").boundingBox())!;
        return board.width > 115 && board.y + board.height <= tools.y;
      })
      .toBe(true);
    await nav.getByRole("button", { name: "Artwork" }).click();
  }
});

test("compact panel shortcuts move keyboard focus into the panel and Escape returns it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Workspace panels" });
  for (const [name, id] of [
    ["Inspector", "inspector-panel"],
    ["Layers", "layers-panel"],
  ]) {
    const trigger = nav.getByRole("button", { name, exact: true });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect
      .poll(() =>
        page.evaluate(
          (id) => document.getElementById(id)?.contains(document.activeElement),
          id,
        ),
      )
      .toBe(true);
    await page.keyboard.press("Tab");
    await expect
      .poll(() =>
        page.evaluate(
          (id) => document.getElementById(id)?.contains(document.activeElement),
          id,
        ),
      )
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(page.locator("#" + id)).toBeHidden();
  }
});

test("visibility controls identify even identically named fields", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", {
      name: "Show layer 1, pear.png",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Hide layer 1, pear.png",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel("Add field", { exact: true }).selectOption("photo");
  await page
    .getByRole("button", {
      name: "Disable field 2, Photo tone in Black plate",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Enable field 2, Photo tone in Black plate",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Disable field 1, Photo tone in Black plate",
      exact: true,
    }),
  ).toBeVisible();
});

test("revealing a layer action keeps visibility stationary and targets that layer", async ({
  page,
}) => {
  await page.goto("/");
  const row = page.locator(".layer-card:not(.selected)").first();
  const selected = page.locator(".layer-card.selected .row-select");
  const selectedId = await selected.getAttribute("data-row-id");
  const layers = await page.locator(".layer-card").count();
  const visibility = row.getByRole("button", { name: /^(Show|Hide) layer / });
  const position = await visibility.boundingBox();
  const remove = row.locator(".row-delete-action");
  await expect(remove).toBeHidden();
  await row.hover();
  await expect(remove).toBeVisible();
  expect(await visibility.boundingBox()).toEqual(position);
  await page.mouse.move(0, 0);
  await expect(remove).toBeHidden();
  await page.keyboard.press("Tab");
  await row.locator(".row-select").focus();
  await page.keyboard.press("Tab");
  await expect(remove).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".layer-card")).toHaveCount(layers - 1);
  await expect(selected).toHaveAttribute("data-row-id", selectedId!);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".layer-card")).toHaveCount(layers);
});

test("the field list deletes individual fields, including the last, with undo", async ({
  page,
}) => {
  await page.goto("/");
  const add = page.getByRole("combobox", { name: "Add field", exact: true });
  const list = page.getByRole("radiogroup", { name: "Fields", exact: true });
  const rows = list.getByRole("radio");
  await add.selectOption("noise");
  await add.selectOption("noise");
  const selected = list.getByRole("radio", { checked: true });
  const id = await selected.getAttribute("data-row-id");
  const cards = list.locator(".field-card");
  const count = await rows.count();
  await cards.nth(1).hover();
  await list
    .getByRole("button", {
      name: "Delete field 2, Noise in Black plate",
    })
    .click();
  await expect(rows).toHaveCount(count - 1);
  await expect(selected).toHaveAttribute("data-row-id", id!);
  await cards.first().hover();
  await list
    .getByRole("button", {
      name: "Delete field 1, Noise in Black plate",
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Layer properties" }),
  ).toBeVisible();
  for (let remaining = count - 2; remaining > 0; remaining--) {
    await cards.first().hover();
    await cards
      .first()
      .getByRole("button", { name: /^Delete field / })
      .click();
  }
  await expect(rows).toHaveCount(0);
  await expect(add).toBeEnabled();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(rows).toHaveCount(0);
  await add.selectOption("linear");
  await expect(rows).toHaveCount(1);
  await expect(selected).toHaveAccessibleName("Edit Linear gradient");
});

test("desktop centers the file-through-export commands and keeps utilities on the right", async ({
  page,
}) => {
  await page.goto("/");
  const header = page.getByRole("banner");
  const names = [
    "File",
    "New from photo",
    "Presets",
    "Export",
    "Add random pattern layer",
    "Undo",
    "Redo",
    "Theme",
    "Language",
  ];
  for (const width of [1101, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    const bounds = await Promise.all(
      names.map((name) =>
        header.getByRole("button", { name, exact: true }).boundingBox(),
      ),
    );
    const [file, , , exportButton] = bounds;
    expect((file!.x + exportButton!.x + exportButton!.width) / 2).toBeCloseTo(
      width / 2,
      0,
    );
    for (let i = 1; i < bounds.length; i++) {
      const previous = bounds[i - 1]!;
      const current = bounds[i]!;
      expect(current.x).toBeGreaterThanOrEqual(previous.x + previous.width);
      expect(current.y + current.height / 2).toBeCloseTo(
        file!.y + file!.height / 2,
        0,
      );
    }
    const language = bounds.at(-1)!;
    expect(width - language.x - language.width).toBeLessThanOrEqual(20);
  }
});

for (const hasTouch of [false, true]) {
  test.describe(hasTouch ? "touch header" : "pointer header", () => {
    test.use({ hasTouch });
    test("compact headers keep import and export fully reachable", async ({
      page,
    }) => {
      await page.goto("/");
      for (const [width, height] of [
        [320, 740],
        [390, 844],
        [421, 844],
        [560, 320],
        [600, 320],
        [735, 380],
        [700, 844],
        [775, 844],
        [850, 640],
        [900, 640],
        [901, 740],
      ]) {
        await page.setViewportSize({ width, height });
        for (const name of [
          "File",
          "Theme",
          "Language",
          "New from photo",
          "Presets",
          "Export",
        ]) {
          const control = page.getByRole("button", { name, exact: true });
          await expect(control).toBeInViewport({ ratio: 1 });
          const unobstructed = await control.evaluate((button) => {
            const { left, right, top, height } = button.getBoundingClientRect();
            return [left + 2, right - 2].every((x) =>
              button.contains(document.elementFromPoint(x, top + height / 2)),
            );
          });
          expect(unobstructed, name + " at " + width + "px").toBe(true);
        }
      }
    });
  });
}

test("layer names belong to the selection and dot size is independent of the grid", async ({
  page,
}) => {
  await page.goto("/");
  const inspector = page.getByRole("complementary", {
    name: "Inspector",
    exact: true,
  });
  const grid = inspector.getByRole("button", { name: "Grid", exact: true });
  await grid.click();
  await expect(
    inspector.getByLabel("Grid spacing", { exact: true }),
  ).toBeHidden();
  await expect(
    inspector.getByLabel("Minimum size", { exact: true }),
  ).toBeVisible();

  const name = inspector.getByRole("textbox", { name: "Layer name" });
  await name.fill("Copper dots");
  await name.blur();
  await expect(page.locator(".layer-card.selected")).toContainText(
    "Copper dots",
  );
  await page.locator(".field-stack .row-select").first().click();
  const parent = inspector.getByRole("button", { name: "Back to layer" });
  await expect(parent).toHaveText("Copper dots");
  await parent.click();
  await expect(name).toHaveValue("Copper dots");
  await expect(name).toBeFocused();
});
