// Screenshots every page, light and dark, at 1366x768 and 1100x700 into test-results/pages/ (gitignored).
// Needs the Vite mock server on :1420 (npm run dev). Usage: node scripts/page-shots.mjs [query]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const query = process.argv[2] ?? "fixture=dualgpu";
const sizes = [
  [1366, 768],
  [1100, 700],
];
const pages = ["Dashboard", "Scan PC", "Crash Detective", "Hardware", "Memory", "Storage Cleaner", "Startup Manager", "Gaming Mode", "System Repair", "Debloat", "History & Undo", "Settings"];
mkdirSync("test-results/pages", { recursive: true });

const browser = await chromium.launch();
for (const scheme of ["light", "dark"]) {
  for (const [w, h] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:1420/?delay=50${query ? `&${query}` : ""}`);
    await page.getByRole("navigation", { name: "Main" }).waitFor();
    await page.waitForTimeout(900);
    for (const name of pages) {
      const nav = name === "Settings" ? page.getByRole("button", { name, exact: true }) : page.getByRole("navigation", { name: "Main" }).getByRole("button", { name, exact: true });
      await nav.click();
      await page.waitForTimeout(name === "Storage Cleaner" || name === "Hardware" ? 2600 : 600);
      const slug = name.toLowerCase().replace(/[^a-z]+/g, "-");
      // Full scroll height so flow pages are captured whole.
      const full = await page.evaluate(() => {
        const m = document.querySelector("main");
        return { sh: m.scrollHeight, ch: m.clientHeight };
      });
      await page.screenshot({ path: `test-results/pages/${slug}-${w}-${scheme}.png` });
      if (full.sh > full.ch + 1 && w === 1366) {
        await page.evaluate(() => document.querySelector("main").scrollTo({ top: 99999 }));
        await page.waitForTimeout(150);
        await page.screenshot({ path: `test-results/pages/${slug}-${w}-${scheme}-bottom.png` });
        await page.evaluate(() => document.querySelector("main").scrollTo({ top: 0 }));
      }
    }
    await ctx.close();
  }
}
await browser.close();
