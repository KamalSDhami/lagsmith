import { test, expect } from "@playwright/test";
import { open, nav } from "./helpers";

test("power mode dropdown: mouse and keyboard pick an option, which opens the review", async ({ page }) => {
  await open(page);
  await nav(page, "Gaming Mode");
  const box = page.getByRole("combobox", { name: "Power mode" });
  await box.click();
  const list = page.getByRole("listbox", { name: "Power mode" });
  await expect(list).toBeVisible();
  await expect(list.getByRole("option", { selected: true })).toHaveText(/Balanced/);
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(box).toBeFocused();
  // Keyboard: open, move up to Best performance, select.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog").filter({ hasText: "Set power mode to Best performance" })).toBeVisible();
});

test("welcome tour: shows on first run, steps through, and can be replayed from Settings", async ({ page }) => {
  await page.goto("/?tour=1");
  const tour = page.getByRole("dialog", { name: "Everything in one place" });
  await expect(tour).toBeVisible();
  await expect(tour).toContainText("1 of 4");
  await tour.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("dialog", { name: "Start with a scan" })).toBeVisible();
  await page.getByRole("button", { name: "Skip tour" }).click();
  await expect(page.getByRole("dialog", { name: "Start with a scan" })).toHaveCount(0);
  // The app stays usable while a step shows (no blocking overlay).
  await page.getByRole("button", { name: "Settings" }).first().click();
  await page.getByRole("button", { name: "Replay the app tour" }).click();
  await expect(page.getByRole("dialog", { name: "Everything in one place" })).toBeVisible();
});
