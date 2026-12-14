import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { blank, layer, pictureLayer, type Project } from "../src/model";

test("a full library offers selective cleanup while protecting sources, active stamps and favorites", async ({
  page,
}) => {
  await page.goto("/");
  const p: Project = blank();
  const bytes = await readFile("tests/fixtures/v1-contour.png");
  const photo = {
    id: "source",
    purpose: "picture" as const,
    kind: "png" as const,
    name: "source.png",
    data: "data:image/png;base64," + bytes.toString("base64"),
    width: 480,
    height: 320,
  };
  const patterns = Array.from({ length: 31 }, (_, index) => ({
    id: "pattern-" + index,
    name: "stamp-" + index + ".svg",
    kind: "svg" as const,
    data:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><rect x="' +
      (index % 2 ? 6 : 0) +
      '" width="6" height="12"/></svg>',
    width: 12,
    height: 12,
  }));
  p.assets = [photo, ...patterns];
  p.layers = [
    { ...pictureLayer(photo, p), visible: false },
    {
      ...layer(),
      name: "Red",
      color: "#ff0000",
      shape: "custom",
      assetId: patterns[0].id,
    },
    {
      ...layer(),
      name: "Blue",
      color: "#0000ff",
      shape: "custom",
      assetId: patterns[1].id,
    },
  ];
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "library.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  const warning = page.getByRole("button", { name: /Manage assets/ });
  await expect(warning).toContainText("32 / 32 assets");
  await expect(warning).toContainText("MB free");
  // The two marks occupy opposite sides of their cells and use different inks.
  await expect
    .poll(() =>
      page.locator(".layer-thumb canvas").evaluateAll((canvases) =>
        canvases.map((canvas) => {
          const context = (canvas as HTMLCanvasElement).getContext("2d")!;
          return [60, 100].map((x) => [
            ...context.getImageData(x, 56, 1, 1).data,
          ]);
        }),
      ),
    )
    .toEqual([
      [
        [0, 0, 0, 0],
        [0, 0, 255, 255],
      ],
      [
        [255, 0, 0, 255],
        [0, 0, 0, 0],
      ],
    ]);
  await page.locator('input[accept=".svg,.png"]').setInputFiles({
    name: "extra.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(patterns[0].data),
  });
  await expect(page.getByRole("alert")).toContainText("up to 32 assets");
  await warning.click();
  const dialog = page.getByRole("dialog", { name: "Manage assets" });
  const checkbox = (name: string) =>
    dialog.getByRole("checkbox", { name: "Remove " + name, exact: true });
  for (const name of ["source.png", "stamp-0.svg", "stamp-1.svg"]) {
    await expect(checkbox(name)).toBeDisabled();
  }
  await checkbox("stamp-2.svg").check();
  await expect(checkbox("stamp-3.svg")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Remove selected (1)" }).click();
  await expect(warning).toContainText("31 / 32 assets");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(warning).toContainText("32 / 32 assets");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.locator(".local-label")).toHaveText("Saved on this device");
  await page.reload();
  await expect(warning).toContainText("31 / 32 assets");
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Manage assets" }).click();
  await expect(checkbox("stamp-2.svg")).toHaveCount(0);
  await expect(checkbox("stamp-3.svg")).toBeEnabled();
  await expect(checkbox("source.png")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "File", exact: true }),
  ).toBeFocused();
});
