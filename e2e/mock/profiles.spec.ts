import { test, expect, type Page } from "@playwright/test";
import { open, nav, expectFits } from "./helpers";

const picker = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });

async function addProfile(page: Page, name: string, preset: string, exe = "") {
  await page.getByRole("textbox", { name: "Profile name" }).fill(name);
  if (exe) await page.getByRole("textbox", { name: "Game .exe path" }).fill(exe);
  await page.getByRole("combobox", { name: "New profile preset" }).click();
  await page.getByRole("option", { name: preset }).click();
  await page.getByRole("button", { name: "Add profile", exact: true }).click();
  await expect(page.getByTestId(`profile-${name}`)).toBeVisible();
}

async function choose(page: Page, combo: string, option: string) {
  await page.getByRole("combobox", { name: combo }).click();
  await page.getByRole("option", { name: option }).click();
}

test("dashboard starts empty and points to Gaming Mode", async ({ page }) => {
  await open(page);
  await expect(page.getByText("No profiles yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open Gaming Mode" })).toBeDisabled();
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page.getByRole("heading", { name: "Gaming Mode" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Game profiles" })).toBeVisible();
});

test("suggested VALORANT profile is only added by the user", async ({ page }) => {
  await open(page);
  await nav(page, "Gaming Mode");
  const card = page.getByRole("region", { name: "Game profiles" });
  await expect(card.getByTestId("suggested-profile")).toContainText("VALORANT");
  await expect(card.getByRole("list", { name: "Game profiles" })).toHaveCount(0);
  await card.getByRole("button", { name: "Add VALORANT profile" }).click();
  await expect(card.getByTestId("profile-VALORANT")).toContainText("Active");
  await expect(card.getByTestId("suggested-profile")).toHaveCount(0);
  await expect(picker(page, "Competitive")).toHaveAttribute("aria-checked", "true");
});

test("create two profiles, switch on the Dashboard, play opens the preset, delete with confirm", async ({ page }) => {
  await open(page);
  await nav(page, "Gaming Mode");
  await addProfile(page, "Apex Legends", "Competitive", String.raw`C:\Games\Apex\r5apex.exe`);
  await addProfile(page, "Stardew", "Off");

  const apex = page.getByTestId("profile-Apex Legends");
  const stardew = page.getByTestId("profile-Stardew");
  await expect(apex).toContainText("r5apex.exe");
  await expect(apex).not.toContainText("Games");
  await expect(apex).toContainText("Active"); // the first profile becomes active
  await expect(stardew).toBeVisible(); // saving is async; a slow runner must not read it before it exists
  await expect(stardew).not.toContainText("Active");
  await expect(picker(page, "Competitive")).toHaveAttribute("aria-checked", "true");

  // Set active stages the preset on the picker; nothing is applied.
  await stardew.getByRole("button", { name: "Set Stardew as active" }).click();
  await expect(stardew).toContainText("Active");
  await expect(picker(page, "Off")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("dialog")).toBeHidden();

  // Dashboard Select shows the active profile and switches it.
  await nav(page, "Dashboard");
  const sel = page.getByRole("combobox", { name: "Game profile" });
  await expect(sel).toHaveAttribute("data-value", /.+/);
  await expect(sel).toContainText("Stardew");
  await choose(page, "Game profile", "Apex Legends");
  await expect(sel).toContainText("Apex Legends");
  await expectFits(page);

  // Play opens Gaming Mode with the active preset selected. It never launches anything.
  await page.getByRole("button", { name: "Open Gaming Mode" }).click();
  await expect(page.getByRole("heading", { name: "Gaming Mode" })).toBeVisible();
  await expect(picker(page, "Competitive")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("profile-Apex Legends")).toContainText("Active");

  // Delete asks first; Cancel keeps it, confirm removes it.
  await page.getByRole("button", { name: "Delete Apex Legends" }).click();
  const dlg = page.getByRole("dialog", { name: "Delete profile" });
  await expect(dlg).toContainText("Delete \"Apex Legends\"?");
  await dlg.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("profile-Apex Legends")).toBeVisible();
  await page.getByRole("button", { name: "Delete Apex Legends" }).click();
  await dlg.getByRole("button", { name: "Delete profile" }).click();
  await expect(page.getByTestId("profile-Apex Legends")).toHaveCount(0);
  await expect(page.getByTestId("profile-Stardew")).toBeVisible();

  // Deleting the active profile clears it; the Dashboard offers a choice of what is left.
  await nav(page, "Dashboard");
  await expect(page.getByRole("combobox", { name: "Game profile" })).toHaveAttribute("data-value", "");
});

test("validation: empty name, bad exe", async ({ page }) => {
  await open(page);
  await nav(page, "Gaming Mode");
  await page.getByRole("button", { name: "Add profile", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Give the profile a name." })).toBeVisible();
  await page.getByRole("textbox", { name: "Profile name" }).fill("Game");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Game .exe path" }).fill(String.raw`C:\Games\game.bat`);
  await page.getByRole("button", { name: "Add profile", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("must end in .exe");
  await expect(page.getByTestId("profile-Game")).toHaveCount(0);
});

test("changing a profile preset keeps it", async ({ page }) => {
  await open(page);
  await nav(page, "Gaming Mode");
  await addProfile(page, "Doom", "Balanced");
  await choose(page, "Preset for Doom", "Competitive");
  await expect(page.getByRole("combobox", { name: "Preset for Doom" })).toHaveAttribute("data-value", "competitive");
  await expect(picker(page, "Competitive")).toHaveAttribute("aria-checked", "true");
});
