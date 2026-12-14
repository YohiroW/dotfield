import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function saved(page: Page) {
  await expect(page.locator(".local-label")).toHaveText("Saved on this device");
}

async function local(page: Page) {
  return page.evaluate(async () =>
    (await import("/src/storage.ts" as string)).loadLocal(),
  );
}

test("failed restoration preserves the record until explicit replacement", async ({
  page,
}) => {
  await page.goto("/");
  await saved(page);
  const bad = { version: 1, generator: "1", name: "My damaged project" };
  await page.evaluate(async (project) => {
    const storage = await import("/src/storage.ts" as string);
    await storage.saveLocal(project, (await storage.loadAutosave()).revision);
  }, bad);
  await page.reload();
  await expect(page.getByRole("alert")).toContainText(
    "Could not restore autosave",
  );
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download original" }).click();
  expect(
    JSON.parse(await readFile(await (await download).path()!, "utf8")),
  ).toEqual(bad);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Could not restore autosave",
  );

  const name = page.getByLabel("Project name");
  await name.fill("Work in progress");
  await name.blur();
  await expect(page.locator(".local-label")).toHaveText("Autosave paused");
  expect(await local(page)).toEqual(bad);
  const replace = page.getByRole("button", { name: "Replace autosave…" });
  page.once("dialog", (dialog) => dialog.dismiss());
  await replace.click();
  expect(await local(page)).toEqual(bad);
  page.once("dialog", (dialog) => dialog.accept());
  await replace.click();
  await saved(page);
  expect((await local(page)).name).toBe("Work in progress");
});

test("concurrent writers cannot both replace the same autosave revision", async ({
  page,
}) => {
  await page.goto("/");
  await saved(page);
  const outcome = await page.evaluate(async () => {
    const storage = await import("/src/storage.ts" as string);
    const { project, revision } = await storage.loadAutosave();
    const names = ["First writer", "Second writer"];
    const writes = await Promise.allSettled(
      names.map((name) => storage.saveLocal({ ...project, name }, revision)),
    );
    const after = await storage.loadAutosave();
    return {
      conflicts: writes.filter(
        (result) =>
          result.status === "rejected" &&
          result.reason instanceof storage.AutosaveConflict,
      ).length,
      winner:
        names[writes.findIndex((result) => result.status === "fulfilled")],
      savedName: after.project.name,
      revisions: after.revision - revision,
    };
  });
  expect(outcome.conflicts).toBe(1);
  expect(outcome.revisions).toBe(1);
  expect(outcome.savedName).toBe(outcome.winner);
});

test("a stale tab can download its edits without overwriting the saved tab", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await saved(page);
  const other = await context.newPage();
  await other.goto("/");
  await saved(other);
  const spacing = page.getByLabel("Grid spacing", { exact: true });
  await spacing.fill("48");
  await spacing.blur();
  await saved(page);
  const name = other.getByLabel("Project name");
  await name.fill("My other edit");
  await name.blur();
  await expect(other.getByRole("alert")).toContainText(
    "Another tab saved a newer version",
  );
  const stored = await local(page);
  expect(stored.layers[0].spacing).toBe(48);
  expect(stored.name).not.toBe("My other edit");
  const download = other.waitForEvent("download");
  await other.getByRole("button", { name: "Save a copy" }).click();
  const copy = JSON.parse(
    await readFile(await (await download).path()!, "utf8"),
  );
  expect(copy.name).toBe("My other edit");
  expect(await local(page)).toEqual(stored);
  other.once("dialog", (dialog) => dialog.accept());
  await other.getByRole("button", { name: "Reload saved version" }).click();
  await saved(other);
  await expect(other.getByLabel("Grid spacing", { exact: true })).toHaveValue(
    "48",
  );
});

test("commit flushes immediately and pending edits guard page exit", async ({
  page,
}) => {
  await page.goto("/");
  await saved(page);
  const title = page.getByLabel("Project name");
  await title.fill("Final title");
  expect(
    await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  ).toBe(true);
  await title.blur();
  await saved(page);
  await title.fill("Latest title");
  await title.blur();
  await page.reload();
  await saved(page);
  await expect(title).toHaveValue("Latest title");
  await title.click();
  await title.fill("Still editing");
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await saved(page);
  await expect(title).toHaveValue("Still editing");
  expect(
    await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      return window.dispatchEvent(event);
    }),
  ).toBe(true);
});

test("fractional noise detail is normalized and undersized SVGs never enter the project", async ({
  page,
}) => {
  await page.goto("/");
  await saved(page);
  await page.locator('input[accept=".svg,.png"]').setInputFiles({
    name: "tiny.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 .5 .5"><path d="M0 0h1v1Z"/></svg>',
    ),
  });
  await expect(page.getByRole("alert")).toContainText(
    "SVG dimensions are out of range",
  );
  await page.getByLabel("Add field").selectOption("noise");
  const detail = page.getByLabel("Detail", { exact: true });
  await detail.fill("2.5");
  await detail.blur();
  await expect(detail).toHaveValue("3");
  await saved(page);
  await page.reload();
  await saved(page);
  const p = await local(page);
  expect(p.assets).toHaveLength(1);
  expect(p.layers[0].fields.at(-1)).toMatchObject({ kind: "noise", detail: 3 });
});
