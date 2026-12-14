import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { blank, presets } from "../src/model";

async function language(page: Page, locale: "en" | "zh-CN") {
  await page.getByRole("button", { name: /^(Language|语言)$/ }).click();
  await page
    .getByRole("menuitemradio", {
      name: locale === "en" ? "English" : "简体中文",
    })
    .click();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
}

test("switching languages preserves edits, selection and undo, and survives reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  await expect(page).toHaveTitle("DotField");
  const originalFields = await page.locator(".field-card").count();
  await page.getByLabel("Add field", { exact: true }).selectOption("noise");
  const selected = await page.locator(".field-card.selected").count();
  await language(page, "zh-CN");
  await expect(page).toHaveTitle("DotField");
  await expect(page.getByText("DotField", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "场属性" })).toBeVisible();
  await expect(page.locator(".field-card.selected")).toHaveCount(selected);
  await expect(page.getByLabel("项目名称")).toHaveValue("未命名作品");
  await expect(page.getByLabel("添加场").locator("option")).toHaveText([
    "添加场",
    "均匀",
    "线性渐变",
    "径向渐变",
    "波浪",
    "环形",
    "噪声",
    "点控制器",
    "线形控制器",
    "图片明暗",
  ]);
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(page.locator(".field-card")).toHaveCount(originalFields);
  await page.getByRole("button", { name: "重做", exact: true }).click();
  await expect(page.locator(".field-card")).toHaveCount(originalFields + 1);
  await page.getByRole("button", { name: "返回图层" }).click();
  await page.getByLabel("图层名称").fill("Radial bloom");
  await page.getByLabel("图层名称").blur();
  await expect(page.locator(".local-label")).toHaveText("已保存到此设备");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await page
    .getByRole("radio", { name: "选择图层 Radial bloom", exact: true })
    .click();
  await expect(page.getByLabel("图层名称")).toHaveValue("Radial bloom");
  await language(page, "en");
  await expect(page.getByLabel("Layer name")).toHaveValue("Radial bloom");
  await expect(page.getByLabel("Project name")).toHaveValue("Untitled");
});

test("legacy defaults translate without rewriting saved names and custom names survive switching", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const project = blank();
  project.name = "径向聚集";
  project.layers[0].name = "网点图层";
  await page.locator('input[type="file"][accept=".json"]').setInputFiles({
    name: "legacy.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await expect(page.getByLabel("Project name")).toHaveValue("Radial bloom");
  await expect(page.getByLabel("Layer name")).toHaveValue("Halftone layer");
  await language(page, "zh-CN");
  await expect(page.getByLabel("项目名称")).toHaveValue("径向聚集");
  await page.getByRole("button", { name: /^(File|文件)$/ }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "保存项目", exact: true }).click();
  const download = await pending;
  const exported = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(exported.name).toBe("径向聚集");
  expect(exported.layers[0].name).toBe("网点图层");
  await page.getByLabel("项目名称").fill("我的海报");
  await page.getByLabel("项目名称").blur();
  await language(page, "en");
  await expect(page.getByLabel("Project name")).toHaveValue("我的海报");
  await page.getByRole("button", { name: "Presets", exact: true }).click();
  await page.getByRole("button", { name: "Preview preset 2" }).click();
  await page.getByRole("button", { name: "Apply preset" }).click();
  await language(page, "zh-CN");
  await expect(page.getByLabel("项目名称")).toHaveValue("我的海报");
});

test("Chinese controls, presets, export and errors are localized at desktop and mobile sizes", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  await language(page, "zh-CN");
  await page.getByText("随机变化", { exact: true }).click();
  await expect(page.getByLabel("启用随机变化")).toBeVisible();
  await expect(
    page.getByRole("radio", { name: "选择图层 黑墨版", exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "画布", exact: true }).click();
  await expect(page.getByLabel("宽高比")).toHaveValue("1200x1200");
  await page.getByRole("tab", { name: "当前选择", exact: true }).click();
  await page.screenshot({ path: "test-results/localization-zh-desktop.png" });
  await page.getByRole("button", { name: "预设", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "预览预设 6 · 复古星芒", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".preset-card")).toHaveCount(presets.length);
  const names = await page
    .locator(".preset-card")
    .evaluateAll((cards) =>
      cards.map((card) => card.getAttribute("aria-label")?.split(" · ")[1]),
    );
  expect(new Set(names).size).toBe(presets.length);
  for (const name of names) {
    expect(name).toMatch(/[\u3400-\u9fff]/);
  }
  await page.getByRole("button", { name: "关闭对话框" }).click();
  await page.getByRole("button", { name: "导出", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "导出" })).toContainText(
    "可编辑矢量图",
  );
  await page.getByRole("button", { name: "关闭对话框" }).click();
  await page.locator('input[type="file"][accept=".json"]').setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from("not-json"),
  });
  await expect(page.getByRole("alert")).toContainText(
    "JSON 文件无效，请选择 DotField 项目文件。",
  );
  await expect(
    page.getByRole("alert").locator(".lucide-circle-alert"),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByRole("button", { name: "图层", exact: true }).click();
  await expect(page.getByLabel("添加场")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: /^(File|文件)$/ }).click();
  await expect(page.getByRole("menuitem", { name: "语言" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "语言", exact: true }).click();
  await expect(
    page.getByRole("menuitemradio", { name: "跟随浏览器语言" }),
  ).toBeVisible();
  const menu = await page.getByRole("menu").boundingBox();
  expect(menu!.x).toBeGreaterThanOrEqual(0);
  expect(menu!.x + menu!.width).toBeLessThanOrEqual(320);
  await page.screenshot({ path: "test-results/localization-zh-mobile.png" });
});

test.describe("browser language preference", () => {
  test.use({ locale: "zh-CN" });

  test("follows browser changes, keeps manual choices and can resume following", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.getByRole("button", { name: "语言", exact: true }).click();
    await expect(
      page.getByRole("menuitemradio", { name: "跟随浏览器语言" }),
    ).toBeChecked();
    await page.keyboard.press("Escape");

    await language(page, "en");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.evaluate(() =>
      window.dispatchEvent(new Event("languagechange")),
    );
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await expect(
      page.getByRole("menuitemradio", { name: "English" }),
    ).toBeChecked();
    await page
      .getByRole("menuitemradio", { name: "Follow browser language" })
      .click();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.evaluate(() => {
      Object.defineProperty(navigator, "languages", {
        value: ["fr-FR", "en-GB"],
      });
      window.dispatchEvent(new Event("languagechange"));
    });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await expect(
      page.getByRole("menuitemradio", { name: "Follow browser language" }),
    ).toBeChecked();
  });
});
