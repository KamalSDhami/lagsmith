# Lagsmith v3 UI spec (owner mockups, 29 Nov 2026)

Source of truth: `docs/references/v3/01..12-*.webp` (12 screens, dark). Mockups are 1672x941 = the 1366x768 window at 1.224x, so divide any pixel you measure by 1.224. Owner decision: **match the look exactly, real data only.** Anything in a mockup without a real source is replaced as listed below, never faked.

## 1. Tokens (dark, sampled from the mockups)

| Token | Value | Use |
|---|---|---|
| canvas | `#0f1114` | page background |
| sidebar | `#111317` | sidebar + title bar |
| surface | `#1a1c20` | cards |
| raised | `#202227` | inner rows, popovers |
| line | `#26282d` | card borders, dividers |
| ink | `#e8eaec` | text |
| muted | `#918e92` | secondary text |
| accent | `#f5a847` | orange: primary buttons (gradient `#f8b656 -> #f0a040`, dark text `#1a1206`), active nav, eyebrows, icons in tiles, ring strokes |
| eyebrow | `#e0b25a` | uppercase page category above the title |
| accent-soft | `#2c1f12` | active nav bg, selected chip bg; border `#5a3d17` |
| success | `#3fbf7a` on `#12291d` | badges "Up to date", "Safe", "Running" |
| warning | `#f2b84b` on `#33270f` | |
| danger | `#ff6b6b` on `#3a1b1d` | |
| data purple | `#8f7cf2` | bars (storage, commit, memory chart) |

Light theme keeps working: same structure, orange accent, current light neutrals.

Radius: cards 16, inner rows 12, buttons and chips 10, pills full. Card padding 20. Gap between cards 16.
Type (Inter): page title 34/40 bold (mockup "Hardware" ~41 px at 1.224), eyebrow 12/16 semibold uppercase tracking 0.04em, card title 17/24 semibold, metric 22-26 semibold, body 14, secondary 13, caption 12.

## 2. Shell

- **Title bar (56 px, sidebar colour, spans the window):** logo 28 px, "Lagsmith" 20 semibold, version chip (`v` + package.json version, raised bg, caption). Right: minimize, maximize, close. No sidebar toggle button (Ctrl+B and Settings still toggle).
- **Sidebar:** expanded 228 px (dashboard mockup): icon + label rows 40 px, group labels uppercase caption muted ("DIAGNOSTICS"). Rail 88 px (other mockups): 48 px icon squares centred. Active item: accent-soft bg, 1 px accent border at 60%, icon and label in accent/ink. Bottom: Scan again (icon only in rail), divider, Settings. Red dot on Crash Detective stays.
- **Page header (every page but Dashboard):** eyebrow (DIAGNOSTICS / SYSTEM / OPTIMIZATION / MAINTENANCE / none for Settings), title, subtitle; actions top right; `mountains.webp` art behind the header on the right half, faded with a mask (left and bottom fade), never covering text.
- **Images:** `src/assets/art/` laptop, desktop, controller, mountains. Black backgrounds blend with `mix-blend-mode: lighten` on dark; the controller's broken edge is hidden with a radial mask. In light theme, art sits in a dark rounded plate.

## 3. Primitives

Button primary = orange gradient, dark text, 40 px, radius 10, soft orange glow on hover. Outline = surface + line border. Chip filter = pill, selected = accent-soft + accent border + accent text. Badge = small pill (success/warning/danger/neutral). Icon tile = 40 px rounded square, raised bg, accent or status icon. Ring = SVG circle progress (stroke 6, accent or status). Sparkline = SVG polyline with soft fill. Switch on = accent.

## 4. Screens: mockup element -> real source

**01 Dashboard.** Greeting card with mountains (real user name; wave as in mockup). Scan card with laptop art, chips "About 20 s", "Read-only", "13 checks", Scan Now. System Overview: 5 tiles (existing StatCards) + rings for Storage used % and Memory in-use %. Top findings (existing). Right column: Quick Actions (Enable Gaming Mode switch = Windows Game Mode through Review; Clean Junk Files -> Storage; Optimize Startup -> Startup; Run System Repair -> Repair). Performance (Live): CPU, Memory, Disk % from new `get_perf` (polled every 2 s while visible). Game Profile: games from GPU preferences / VALORANT install, play button opens Gaming Mode (never launches a game).

**02 Scan.** Big ring with % and laptop art, 5 grouped steps (crash history, hardware, storage and caches, memory, startup and Store apps) mapped from the real scan steps with Not run / Running / Done / Failed + Try again. Start Scan, read-only note, 4 feature cards (true copy: read-only, all in one pass, about 20 s, game-ready findings).

**03 Crash Detective.** 4 stat cards (blue screens, unexpected shutdowns, app crashes, driver resets 30 d). Range 7/30 days + Analyze Dumps. Timeline: per-day stacked bars by type with tooltip and legend checkboxes (no "stability line", no "trend %", no Calendar view). Event log with search and type filter; rows: code, meaning, type, time, dump, severity pill (blue screen = High, shutdown = Medium, app crash = Medium, fixed rule), How to fix expander (existing advice, vgk.sys guidance). Right: Insights (real counts + stop-code meaning), Recommended actions (Analyze dumps, Memory page, Hardware driver check, dump list), System context of last crash (time, bugcheck, dump).

**04 Hardware.** Hero card with laptop art: device, Windows (+logo icon), CPU, BIOS. Right of hero: "System check" list of real checks (driver status from Windows Update, blue screens in 7 days, disk space, battery health) with a summary badge; no score, no thermals. Tiles: CPU (live sparkline + %), Graphics (driver, Up to date, video memory; GPU % sparkline from `get_perf.gpu` if available, else no chart), Memory (ring in-use %, in use / available, slots), Storage (drives bars). Battery card (charge, plugged in + plan, design capacity, full capacity, cycle count from `get_system.power.cycleCount` or "Not reported", health). More details: Memory details, Storage cleaner, Driver update check, Copy system report. Header: Copy system info, Refresh.

**05 Memory.** Ring in-use %, Total, In use, Available, commit charge bar, module card (8 GB, MHz, slots; RAM art = large Fluent icon, no image asset). Usage chart = `get_memory_history` (sampled every 30 s since the app started; caption says "since Lagsmith opened" when shorter than 60 min). Memory tools (Clean now, Auto-clean, threshold). Breakdown from `get_memory.breakdown` (apps, system, standby, free, PDH counters). Top apps table with icons from `get_app_icons`.

**06 Storage.** Drive selector (breakdown for the system drive only; other drives show usage). Used bar, "can be freed" = sum of safe caches. What's filling C: 4 measured categories + Other (Windows) = used minus measured. Tabs: Safe to clean, Large files (largest items from disk usage), Yours (user folders), All items. Last scan + Rescan. Quick clean = selected safe caches through Review. Smart suggestions only from real cache groups (developer caches, Windows Update downloads, temp); **no browser data or cookies.** Bottom action bar: selection summary, Review items, Clean.

**07 Startup.** Cards: Startup apps, Enabled, Disabled, Locked (anti-cheat) and Last startup (boot time from uptime). **No impact column, no boot-time estimate.** Chips: All, Enabled, Disabled, User, All users; search. Table: icon (`get_app_icons`), name, command, source, switch (user entries), menu (copy path). Riot/Vanguard rows show a lock, never a switch. Right: Recommendations (known on-demand apps that are enabled: Discord, OneDrive, Edge autostart, Teams, Spotify, Steam, Epic) and "Why some apps are locked".

**08 Gaming.** Hero card with controller art and profiles Off (no changes) / Balanced (Game Mode on, Balanced power) / Competitive (Game Mode on, Game Bar recording off, Best performance); picking one stages the real diff. Right of hero: "What changes" list (real staged diff) instead of estimated impact. Settings rows: Game Mode, Game Bar recording, Power mode (custom Select). **No Background apps / System tweaks rows.** VALORANT readiness with Ready / Not ready badge from real requirements. GPU preference card. Power warning banner. Review changes (n) + Apply & Optimize. Header: History & Undo.

**09 Repair.** Status strip: last SFC outcome and date (CBS log), Run SFC. Numbered stepper (restore point, SFC, DISM) with status pills. How it works, Good to know (true copy), SFC-then-DISM banner. Header: History & Undo.

**10 Debloat.** Warning banner, summary strip (selected, freed, Nothing to remove), All apps tab + search, empty state with Store bag icon, Storage overview, What this does (honest copy). Header: Refresh.

**11 History.** Stats: total, reversible, not reversible, last change. Chips + tool filter (custom Select). Grouped by day. Detail panel: changes made, About undoing, Undo this change. Memory cleans are logged, not reversible.

**12 Settings.** Left sub-nav: General, Appearance, Memory, Permissions, About (scroll-spy). Rows with icon tiles. Admin helper shows a status pill ("Asks each time"), not a switch. Right: app card (GitHub, Documentation = README, Send feedback = GitHub issues, via `open_external`), About (privacy, licence, acknowledgments dialogs). **No Updates or Notifications** (no update server; privacy rule).

## 5. New backend (contract in `src/types.ts`, mock in `src/lib/mock.ts`)
- `get_perf` -> `{ cpu: number, memory: number, disk: number, gpu: number | null }` percentages (GetSystemTimes delta, GlobalMemoryStatusEx, PDH `\PhysicalDisk(_Total)\% Idle Time`, PDH GPU Engine 3D utilization).
- `get_memory_history` -> `{ samples: { t: string, usedPercent: number }[] }` (Rust sampler every 30 s, last 120).
- `get_memory` gains `breakdown: { appsBytes, systemBytes, standbyBytes, freeBytes } | null`.
- `get_app_icons(paths: string[])` -> `Record<path, dataUrl>` (SHGetFileInfo, PNG, cached).
- `get_system.power` gains `cycleCount: number | null` (IOCTL battery info).

## 6. Hard rules still apply
Every number has a source; review before change; anti-cheat entries locked; no timer RAM cleaning; no emoji except the dashboard wave the owner drew; no em dashes in copy.
