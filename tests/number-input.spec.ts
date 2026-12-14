import { test, expect, type Locator } from "@playwright/test";

async function typeValue(input: Locator, text: string) {
  await input.selectText();
  await input.pressSequentially(text);
}

test("number drafts support Enter, Escape, invalid blur and one undo", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".loading-overlay")).toHaveCount(0);
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const curve = page.getByLabel("Tone curve", { exact: true });
  const originalCurve = await curve.inputValue();
  await typeValue(curve, "2.35");
  await curve.press("Escape");
  await expect(curve).toHaveValue(originalCurve);
  await expect(undo).toBeDisabled();
  await typeValue(curve, "3");
  await curve.press("Backspace");
  await curve.blur();
  await expect(curve).toHaveValue(originalCurve);
  await expect(undo).toBeDisabled();

  await page.getByLabel("Add field").selectOption("noise");
  const seed = page.getByLabel("Noise seed", { exact: true });
  const originalSeed = await seed.inputValue();
  await typeValue(seed, "1234.7");
  await seed.press("Enter");
  await expect(seed).toHaveValue("1235");
  await undo.click();
  await expect(seed).toHaveValue(originalSeed);

  await page
    .getByLabel("Import image layer")
    .setInputFiles("tests/fixtures/v1-contour.png");
  const x = page.getByLabel("Image center X", { exact: true });
  await expect(x).toHaveValue("600");
  await typeValue(x, "-12.34");
  await expect(x).toHaveValue("-12.34");
  await x.press("Escape");
  await expect(x).toHaveValue("600");
  await typeValue(x, "-25.75");
  await x.blur();
  await expect(x).toHaveValue("-25.75");
  await undo.click();
  await expect(x).toHaveValue("600");
});
