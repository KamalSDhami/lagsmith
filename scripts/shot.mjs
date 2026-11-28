// Screenshot one page of the mock UI: node scripts/shot.mjs <url> <out.png> <nav label or -> [width] [height]
import { chromium } from "@playwright/test";
const [,, url, out, nav, w = "1366", h = "768"] = process.argv;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: +w, height: +h } });
await p.goto(url);
if (nav && nav !== "-") { await p.getByRole("navigation",{name:"Main"}).getByRole("button",{name:nav,exact:true}).click(); }
await p.waitForTimeout(2500);
await p.screenshot({ path: out });
await b.close();
