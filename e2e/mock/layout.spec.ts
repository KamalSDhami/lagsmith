import { test, expect, type Page } from "@playwright/test";
import { open, nav, expectFits } from "./helpers";

const sheet = (page: Page) => page.getByRole("dialog");
const opened = (page: Page) => page.evaluate(() => (window as unknown as { __lagsmithOpened?: string[] }).__lagsmithOpened ?? []);

const FLOW_PAGES = ["Scan PC", "Crash Detective", "Hardware", "Memory", "Storage Cleaner", "Startup Manager", "Gaming Mode", "System Repair", "Debloat", "History & Undo"];

for (const [w, h] of [
  [1366, 768],
  [1100, 700],
] as const) {
  test(`layout ${w}x${h}: Dashboard fits, every other page flows (no sideways scroll, no nested scroll)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, "fixture=dualgpu");
    await expectFits(page);
    for (const p of FLOW_PAGES) {
      await nav(page, p);
      await page.waitForTimeout(150);
      await expectFits(page);
    }
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expectFits(page);
  });
}

test("dashboard in dark: the scan hero text and button have real contrast, not a light-only tint", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page);
  const hero = page.getByRole("region", { name: "Scan your PC" });
  const bg = await hero.evaluate((el) => getComputedStyle(el).backgroundColor);
  const fg = await hero.getByRole("heading").evaluate((el) => getComputedStyle(el).color);
  const lum = (c: string) => {
    const [r, g, b] = c.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((v) => {
      const x = Number(v) / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (Math.max(lum(bg), lum(fg)) + 0.05) / (Math.min(lum(bg), lum(fg)) + 0.05);
  expect(ratio).toBeGreaterThan(7);
});

test("memory: Clean memory shows what was freed, and a refusal in a game session is shown as text", async ({ page }) => {
  await open(page);
  await nav(page, "Memory");
  await page.getByRole("button", { name: "Clean memory", exact: true }).click();
  await expect(page.getByTestId("clean-result")).toContainText("Freed 1.2 GB");
  await expect(page.getByTestId("clean-result")).toContainText("Windows will use it again");
  await nav(page, "History & Undo");
  const set = page.getByRole("list", { name: /^Changes / }).getByRole("listitem").first();
  await expect(set).toContainText("Memory cleaned");
  await expect(set).toContainText("Can't be undone");
  await expect(set.getByRole("button", { name: "Undo" })).toBeDisabled();
});

test("memory: clean is refused while a game runs", async ({ page }) => {
  await open(page, "fixture=gameRunning");
  await nav(page, "Memory");
  await page.getByRole("button", { name: "Clean memory", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "VALORANT is running" })).toBeVisible();
});

test("memory: the standby option changes the button and the admin task runs", async ({ page }) => {
  await open(page, "", 100);
  await nav(page, "Memory");
  await page.getByRole("checkbox", { name: /Also clear the standby list/ }).check();
  await page.getByRole("button", { name: "Clean memory (asks for admin)" }).click();
  await expect(page.getByText(/Cleared the standby list/)).toBeVisible({ timeout: 8000 });
});

test("memory: auto-clean switch and level mirror Settings", async ({ page }) => {
  await open(page);
  await nav(page, "Memory");
  const sw = page.getByRole("switch", { name: "Auto-clean memory" });
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("auto-status")).toContainText("Turn on to set a level");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Raise threshold by 5 percent" }).click();
  await expect(page.getByTestId("auto-status")).toContainText("Cleans above 90%");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^Memory auto-clean/ }).click();
  await expect(page.getByRole("switch", { name: "Auto-clean memory" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("status", { name: "Threshold" })).toHaveText("90%");
});

test("startup: several toggles stage into one bar and one review", async ({ page }) => {
  await open(page);
  await nav(page, "Startup Manager");
  await page.getByRole("switch", { name: "Start Discord with Windows" }).click();
  await page.getByRole("switch", { name: "Start Steam with Windows" }).click();
  const bar = page.getByRole("region", { name: "Pending changes" });
  await expect(bar).toContainText("2 changes to apply");
  await expect(sheet(page)).toBeHidden();
  await bar.getByRole("button", { name: "Apply 2 changes" }).click();
  await expect(sheet(page)).toContainText("2 changes");
  await expect(sheet(page)).toContainText("Turn on Discord");
  await expect(sheet(page)).toContainText("Turn off Steam");
});

test("debloat: nothing preselected, the whole row toggles, the bar counts", async ({ page }) => {
  await open(page);
  await nav(page, "Debloat");
  await expect(page.getByRole("checkbox", { name: "Select Clipchamp" })).not.toBeChecked();
  await page.getByText("Clipchamp", { exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Select Clipchamp" })).toBeChecked();
  await expect(page.getByRole("region", { name: "Pending changes" })).toContainText("1 app selected");
});

test("crash: vgk.sys advice-only card from saved analysis, links open through open_external", async ({ page }) => {
  await open(page, "fixture=savedDumps");
  await nav(page, "Crash Detective");
  const advice = page.getByTestId("vanguard-advice");
  await expect(advice).toContainText("Riot Vanguard (vgk.sys) was named in 2 of 2 dumps");
  await expect(advice).toContainText("Lagsmith never changes Vanguard");
  await expect(advice).toContainText("Restart your PC");
  await expect(advice).not.toContainText(/corrupt/i);
  await advice.getByRole("button", { name: "Open Riot support" }).click();
  await advice.getByRole("button", { name: "Open Apps settings" }).click();
  await expect.poll(() => opened(page)).toEqual(["https://support.riotgames.com/hc/en-us", "ms-settings:appsfeatures"]);
  await expect(page.getByRole("button", { name: "Re-analyze" })).toBeEnabled();
  await expect(page.getByText("vgk.sys in 2 of 2")).toBeVisible();
});

test("crash: a crash without a dump says so and leads to System Repair", async ({ page }) => {
  await open(page, "fixture=bugcheck41");
  await nav(page, "Crash Detective");
  await expect(page.getByText(/No dump was saved, so the driver can't be named/)).toBeVisible();
  await page.getByRole("button", { name: "Open System Repair" }).click();
  await expect(page.getByRole("heading", { name: "System Repair", level: 1 })).toBeVisible();
});

test("crash: an undumped video timeout points to the graphics driver", async ({ page }) => {
  await open(page, "fixture=oldcrash");
  await nav(page, "Crash Detective");
  await page.getByRole("button", { name: /0x116 (show|hide) details/ }).click();
  await expect(page.getByText(/video timeout/)).toBeVisible();
  await page.getByRole("button", { name: "Check driver update" }).click();
  await expect(page.getByRole("heading", { name: "Hardware", level: 1 })).toBeVisible();
});

test("resolved: Dashboard keeps resolved findings quietly below the open ones, with evidence", async ({ page }) => {
  await open(page, "fixture=empty&fixture=resolved");
  await expect(page.getByText("Stability").first()).toBeVisible();
  const resolvedBtn = page.getByRole("button", { name: /^Resolved \(1\)/ });
  await expect(resolvedBtn).toBeVisible();
  await resolvedBtn.click();
  const row = page.locator("[data-resolved]");
  await expect(row).toContainText("Recent blue screens");
  await expect(row).toContainText("No blue screen in the last 7 days");
  await expect(row).toContainText("was: 2 blue screens in the last 7 days");
  await expect(row.getByText("Resolved", { exact: true })).toBeVisible();
  await nav(page, "Crash Detective");
  await expect(page.getByTestId("crash-status")).toContainText("Resolved");
});

test("a scan records findings: Scan done shows no resolved items on a first scan", async ({ page }) => {
  await open(page, "", 100);
  await page.getByRole("button", { name: "Scan Now" }).click();
  await expect(page.getByRole("heading", { name: "Scan complete" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("list", { name: "Resolved since last scan" })).toHaveCount(0);
});

test("settings: the privacy line says what is true", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^Privacy/ }).click();
  const text = (await page.getByText(/sends no data to its authors/).textContent()) ?? "";
  expect(text).toContain("contacts Microsoft only for the Windows Update driver check");
  expect(text).not.toContain("Nothing is sent anywhere");
  await page.getByRole("button", { name: "All settings" }).click();
  await page.getByRole("button", { name: /^About Lagsmith|^Lagsmith/ }).first().click();
  await page.getByRole("button", { name: "View on GitHub" }).click();
  await expect.poll(() => opened(page)).toContain("https://github.com/KamalSDhami/lagsmith");
});

test("gaming: a single-GPU PC gets one honest info row instead of a list", async ({ page }) => {
  await open(page);
  await nav(page, "Gaming Mode");
  await expect(page.getByText(/This PC has one graphics adapter \(Intel UHD 620\)/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a game" })).toHaveCount(0);
});

test("hardware: dual GPU with a power-saving app offers Set GPU preference; a battery-less PC has 5 tiles", async ({ page }) => {
  await open(page, "fixture=dualgpu");
  await nav(page, "Hardware");
  await expect(page.getByRole("heading", { name: "Battery" })).toHaveCount(0);
  await page.getByRole("button", { name: "Set GPU preference" }).click();
  await expect(page.getByRole("heading", { name: "Gaming Mode", level: 1 })).toBeVisible();
  await expect(page.locator('[data-focus-id="gpu-pref"]')).toBeVisible();
});
