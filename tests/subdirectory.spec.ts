import { expect, test } from "@playwright/test";
import { build } from "vite";

test("the production build works under a static subdirectory", async ({
  page,
}, testInfo) => {
  const directory = "/dotfield/";
  await build({
    logLevel: "error",
    build: { outDir: testInfo.outputPath("site") },
  });

  // Serve only the files a static host would have under /dotfield/.
  await page.route("https://example.test/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (!pathname.startsWith(directory)) {
      await route.fulfill({ status: 404 });
      return;
    }

    const file = pathname.slice(directory.length) || "index.html";
    await route.fulfill({ path: testInfo.outputPath("site", file) });
  });

  await page.goto(`https://example.test${directory}`);
  await expect(page.getByLabel("Live artwork preview")).toBeVisible();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Export" })).toBeVisible();
});
