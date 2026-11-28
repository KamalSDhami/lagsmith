// Screenshots every page of the mock UI at 1366x768 for the side-by-side with docs/references/v3.
import { chromium } from "@playwright/test";
const out = process.argv[2];
const port = process.env.PW_PORT || 1430;
const pages = [
  ["01", "-", ""], ["02", "Scan PC", ""], ["03", "Crash Detective", ""], ["04", "Hardware", "fixture=badbattery"],
  ["05", "Memory", ""], ["06", "Storage Cleaner", ""], ["07", "Startup Manager", ""], ["08", "Gaming Mode", "fixture=powersave"],
  ["09", "System Repair", ""], ["10", "Debloat", "fixture=empty"], ["11", "History & Undo", "fixture=history"], ["12", "Settings", ""],
];
const b = await chromium.launch();
for (const [n, label, q] of pages) {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  await p.goto(`http://localhost:${port}/?delay=10${q ? "&" + q : ""}`);
  await p.waitForTimeout(800);
  if (label === "Settings") await p.getByRole("button", { name: "Settings", exact: true }).click();
  else if (label !== "-") await p.getByRole("navigation", { name: "Main" }).getByRole("button", { name: label, exact: true }).click();
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${out}/${n}.png` });
  await p.close();
}
await b.close();
