import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { blank, field, type Project } from "../src/model";

async function saveCopy(page: Page): Promise<Project> {
  await page.getByRole("button", { name: "File", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Save project" }).click();
  return JSON.parse(await readFile(await (await download).path(), "utf8"));
}

test("photo tone on a new drawing waits for an image and undoes both changes together", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "New project" }).click();
  const before = await saveCopy(page);
  const add = page.getByLabel("Add field", { exact: true });
  const choose = async () => {
    const picker = page.waitForEvent("filechooser");
    await add.selectOption("photo");
    return picker;
  };
  await (await choose()).setFiles([]);
  expect(await saveCopy(page)).toEqual(before);
  await (
    await choose()
  ).setFiles({
    name: "invalid.png",
    mimeType: "image/png",
    buffer: Buffer.from("broken"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  expect(await saveCopy(page)).toEqual(before);
  await (await choose()).setFiles("tests/fixtures/v1-contour.png");
  await expect(page.getByLabel("Tone source", { exact: true })).toContainText(
    "v1-contour.png",
  );
  const linked = await saveCopy(page);
  expect(linked.layers[1]).toMatchObject({ kind: "image", visible: false });
  expect(linked.layers[0]).toMatchObject({
    fields: [
      { kind: "radial" },
      { kind: "photo", photo: { pictureId: linked.layers[1].id } },
    ],
  });
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  expect(await saveCopy(page)).toEqual(before);
  await page.getByRole("radio", { name: "Edit Radial gradient" }).click();
  const type = page.getByLabel("Type", { exact: true });
  const picker = page.waitForEvent("filechooser");
  await type.selectOption("photo");
  await (await picker).setFiles([]);
  await expect(type).toHaveValue("radial");
  expect(await saveCopy(page)).toEqual(before);
});

test("a deleted source can be relinked and both JSON and autosave open on visible dots", async ({
  page,
}) => {
  await page.goto("/");
  const p = blank();
  const orphan = field("photo");
  orphan.photo!.pictureId = "missing";
  p.layers[0].fields.push(orphan);
  const open = async (project: Project) => {
    await page.locator('input[accept=".json"]').setInputFiles({
      name: "photo.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(project)),
    });
  };
  await open(p);
  await page.getByRole("radio", { name: "Edit Photo tone" }).click();
  await expect(page.locator(".statusbar")).toHaveText(/[1-9][0-9,]* cells/);
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import source image…" }).click();
  await (await picker).setFiles("tests/fixtures/v1-contour.png");
  const compare = page.getByRole("button", { name: "Compare source" });
  await expect(compare).toBeVisible();
  const linked = await saveCopy(page);
  linked.layers.reverse();
  await open(linked);
  await expect(
    page.getByRole("radio", { name: "Select layer Halftone layer" }),
  ).toBeChecked();
  await expect(page.locator(".local-label")).toHaveText("Saved on this device");
  await page.reload();
  await expect(compare).toBeVisible();
  await expect(page.locator(".layer-card.selected")).toContainText(
    "Halftone layer",
  );
  await page.getByRole("radio", { name: "Edit Photo tone" }).click();
  await page.getByLabel("Invert", { exact: true }).check();
  await compare.click();
  await expect(
    page.getByRole("slider", { name: "Comparison divider" }),
  ).toBeVisible();
});
