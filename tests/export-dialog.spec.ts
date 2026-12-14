import { expect, test, type Page } from "@playwright/test";

async function restoreFixture(page: Page, dense: boolean) {
  await page.goto("/");
  await expect(page.locator(".local-label")).toHaveText("Saved on this device");
  await page.evaluate(async (dense) => {
    const model = await import("/src/model.ts" as string);
    const storage = await import("/src/storage.ts" as string);
    const project = dense ? model.blank() : model.preset(0);
    if (dense) {
      project.width = 900;
      project.height = 900;
      project.layers = [{ ...model.layer(), spacing: 4 }];
    } else {
      project.transparent = true;
      const hiddenSource = project.layers.find(
        (layer) => layer.kind === "image",
      );
      hiddenSource.name = "Hidden pear source";
      project.layers.push({
        ...hiddenSource,
        id: model.uid(),
        name: "Workspace reference",
        visible: true,
        exportEnabled: false,
      });
    }
    await storage.saveLocal(project, (await storage.loadAutosave()).revision);
  }, dense);
  await page.reload();
}

test("a dense project explains blocked exports inside the dialog", async ({
  page,
}) => {
  await restoreFixture(page, true);
  await expect(page.locator(".canvas-error")).toContainText("50,000");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Export" });
  await expect(dialog.getByRole("alert")).toContainText(
    "Increase spacing or hide some layers",
  );
  await expect(dialog.getByRole("button", { name: /^SVG/ })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: /^PNG/ })).toBeDisabled();
});

test("PNG recovery advice distinguishes scale from oversized canvas dimensions", async ({
  page,
}) => {
  await page.goto("/");
  const open = page.getByRole("button", { name: "Export", exact: true });
  const dialog = page.getByRole("dialog", { name: "Export" });
  const setSize = async (size: string) => {
    await page.getByRole("tab", { name: "Canvas", exact: true }).click();
    await page.getByLabel("Canvas width", { exact: true }).fill(size);
    await page.getByLabel("Canvas height", { exact: true }).fill(size);
    await open.click();
  };
  await page.getByLabel("Grid spacing", { exact: true }).fill("64");
  await open.click();
  await dialog.getByText("2×", { exact: true }).click();
  await page.keyboard.press("Escape");
  await setSize("2400");
  await expect(dialog).toContainText("Choose a lower PNG scale.");
  await dialog.getByText("1×", { exact: true }).click();
  await expect(dialog.getByRole("button", { name: /^PNG/ })).toBeEnabled();
  await page.keyboard.press("Escape");
  await setSize("4096");
  await expect(dialog).toContainText("Reduce the canvas size to export a PNG.");
  await expect(dialog.getByRole("button", { name: /^PNG/ })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: /^SVG/ })).toBeEnabled();
});

test("export preview agrees with transparent PNG and lists both excluded images", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 650 });
  await restoreFixture(page, false);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Export" });
  await expect(dialog).toContainText("Hidden pear source · Hidden");
  await expect(dialog).toContainText("Workspace reference · Export disabled");
  await dialog.getByText("Export preview", { exact: true }).click();
  const preview = dialog.getByRole("img", { name: "Export preview" });
  await expect(preview).toBeVisible();
  const pixels = await preview.evaluate(async (canvas: HTMLCanvasElement) => {
    const storage = await import("/src/storage.ts" as string);
    const project = await storage.loadLocal();
    const engine = await import("/src/engine.ts" as string);
    const sampling = await import("/src/photo-sampling.ts" as string);
    const render = await import("/src/render.ts" as string);
    const geometry = engine.generate(
      project,
      await sampling.prepareProjectPhotoSamplers(project, new Map()),
    );
    const expected = document.createElement("canvas");
    await render.paint(
      expected,
      {
        ...project,
        layers: project.layers.filter((layer) => layer.kind === "dots"),
      },
      geometry,
      canvas.width,
      canvas.height,
    );
    const read = (c: HTMLCanvasElement) =>
      c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    const actual = read(canvas);
    const reference = read(expected);
    return {
      matches: actual.every((value, index) => value === reference[index]),
      transparent: actual.some(
        (value, index) => index % 4 === 3 && value === 0,
      ),
      ink: actual.some((value, index) => index % 4 === 3 && value === 255),
    };
  });
  expect(pixels).toEqual({ matches: true, transparent: true, ink: true });
  await expect(dialog.getByRole("button", { name: /^PNG/ })).toBeEnabled();
});
