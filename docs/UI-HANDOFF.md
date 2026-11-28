# Lagsmith UI handoff (design from scratch)

This brief describes **what the app does and what data each screen has**, not how it should look. Use it to design a new UI. Everything listed here already works in the backend; the UI must only show what exists. Do not invent numbers, scores or features.

## 1. Product in one paragraph

Lagsmith is a free, open-source Windows 10/11 desktop app (Tauri: a native window with a web UI). It finds out **why a PC lags or crashes** (blue screens, driver resets, low memory, full disk, bad power settings, game requirements) and shows the evidence. It fixes only what the user ticks, always shows a review step first, and almost every change can be undone. It started from fixing a ThinkPad that crashed while playing VALORANT.

**Users:** PC gamers and everyday Windows users, not IT experts. They come in after a crash or when games stutter. They want "what's wrong, how bad is it, fix it safely".

**Brand:** the name is "Lagsmith". There is a logo: an angled white "L" with a separate red triangle. Tone: calm, honest, plain English, no fear-mongering, no fake "PC health 47%" scores.

## 2. Hard rules the UI must respect

1. **Every number needs a real source.** If data is missing, say "Not available" with the reason; never fake it.
2. **Review before change.** Every action opens a review (what will change, can it be undone), then applies, then logs to History.
3. **Undo.** Most changes are undoable from History. Store app removal cannot be undone (show "Reinstall from Microsoft Store" instead).
4. **Anti-cheat safety (VALORANT / Riot Vanguard, EasyAntiCheat, BattlEye, FACEIT).** The app never touches game or anti-cheat processes, files or services. Anti-cheat startup entries are always locked (no switch). While a game session is running (the game or `vgc.exe`), every change is refused with a message naming the game; reading still works.
5. **Admin tasks** (SFC, DISM, crash-dump analysis, restore point, standby-memory purge) each show a Windows UAC prompt. Only one runs at a time; others show "Waiting for SFC (45%)". Closing the window during one asks first ("Keep Lagsmith open" / "Close anyway"; the repair keeps running in the background).
6. **No timed RAM cleaning.** Memory cleaning is manual, plus an optional auto-clean when RAM use passes a threshold (off by default, paused during games).
7. **Privacy:** sends no data to its authors, no analytics. Only network use: Windows Update driver check (Microsoft), and links the user clicks.

## 3. Window and platform

- Desktop window, default 1366x700, minimum 1100x700. Must work at 1366x768 laptop screens.
- Light and dark theme, plus "System". Windows 11 feel is welcome (Segoe/Fluent is fine), but it must look like a polished product, not a settings clone.
- Sidebar navigation that can collapse to an icon rail (automatically on narrow windows, plus a manual toggle with Ctrl+B).
- A "Sample data" banner appears when the UI runs in a browser preview instead of the real app.

## 4. Navigation (current IA; you may restructure)

- **Dashboard**, **Scan PC**
- Diagnostics: **Crash Detective**, **Hardware**, **Memory**
- Optimization: **Storage Cleaner**, **Startup Manager**, **Gaming Mode**
- System: **System Repair**, **Debloat**, **History & Undo**
- Pinned at the bottom: **Settings**

## 5. Screens, features and the data each one has

Sample values are from the real test PC (ThinkPad T480).

### 5.1 Dashboard
**Job:** "Is my PC OK? What should I fix first?"
- **Findings list**, the heart of the app. 9 possible findings, each with an id, a one-line evidence text, a severity, and a link to the page that fixes it:
  - `crashes`: "2 blue screens in the last 30 days"
  - `valorant-req`: VALORANT needs TPM 2.0 + Secure Boot
  - `disk`: C: almost full
  - `power-efficiency`: "Power mode is set to Best power efficiency" while plugged in
  - `gpu-pref`: game not set to the dedicated GPU (multi-GPU PCs)
  - `ram`: single-channel RAM / low RAM
  - `startup`: many startup apps
  - `battery-worn`: "Battery holds 25% of its design capacity"
  - `hvci`: Memory Integrity state
- **Resolved findings:** each finding is stored with first seen, last seen, and `resolved` only when a later scan proves it is gone (e.g. "No blue screen since 25 Nov"). It may also show "came back". A fix date from History can be shown, but never decides "resolved".
- Quick status: GPU name and driver version, RAM (8 GB, 1 stick of 2 slots, single channel), free disk per drive, crash count, driver update status ("Up to date, checked via Windows Update").
- Primary action: **Scan PC**.

### 5.2 Scan PC
Runs every read check in sequence with per-step progress and "Try again" on a failed step. Ends with a summary: new findings, findings resolved since the last scan, and a link to each one. Steps: hardware, storage, stability (event logs), startup, memory, security, system settings, anti-cheat, crash dumps, disk usage, Store apps, GPU preferences, driver updates (about 20 s).

### 5.3 Crash Detective
- **Timeline** of the last 7 or 30 days (user picks): blue screens, unexpected shutdowns, app crashes per day. Driver resets (event 4101) are a 30-day count with no dates.
- **Blue screens list:** time, stop code (e.g. `0xCE`), plain meaning ("A driver unloaded without cancelling its pending operations"), dump file if any.
- **Crash dumps:** file name, date, size. Button **Analyze dumps** (admin) names the suspect driver per dump. Real result: `112526-14828-01.dmp`, 0xCE, suspect `vgk.sys` (Riot Vanguard), "unloaded"; `112426-14921-01.dmp`, 0x50, no single suspect. Analysis is saved and shown again after restart.
- **App crashes and hangs:** app (e.g. `vgm.exe`, `kapy_notes.exe`), time, faulting module.
- **How to fix** per crash. When `vgk.sys` is named: advice only, "vgk.sys was named in N of M dumps", with steps for a clean reinstall of Riot Vanguard, links to Riot support and Windows Apps settings. Never claim "corrupted files" (no evidence). The app never modifies Vanguard.

### 5.4 Hardware
- **CPU:** Intel Core i7-8650U, 4 cores, 8 threads.
- **Graphics:** each adapter: name, vendor, integrated/dedicated, VRAM, driver version and date, driver update status (from Windows Update). Multi-GPU PCs list each adapter.
- **Memory:** 8 GB, 2400 MHz, 1 stick of 2 slots, single channel, plus upgrade tip ("add a matching stick for dual channel").
- **Storage:** drives with used/free, plus a breakdown of C: (programs, WSL disks, app data, user folders) linking to Storage Cleaner.
- **Battery** (only if present): design vs full capacity (48.84 Wh vs 12.09 Wh = 25% health), charge %, plugged in or not, power plan.
- **System:** device (LENOVO ThinkPad T480), Windows edition and version (Windows 11 Pro 26H2), BIOS version.
- **Page file:** managed by Windows or fixed, allocated, in use, peak.
- Action: copy system info as text.

### 5.5 Memory
- Total, available, committed vs commit limit.
- **Top apps by memory** (grouped by app, process count). Game and anti-cheat processes are never listed.
- **Clean memory** button: trims normal apps' memory. Result shows available RAM before and after, apps trimmed, protected apps skipped, others skipped. Honest note: RAM refills; the first game load after cleaning may be slightly slower.
- Optional **Also clear standby list** (admin, UAC each time).
- **Auto-clean** switch and threshold (60 to 95% RAM use), same setting as in Settings.
- Disabled during a game session.

### 5.6 Storage Cleaner
- Drive bar for C: (free of total).
- **Safe to clean** caches with size, path and group (developer caches like npm, pip, Cargo; Windows Update downloads; temp folder). Tick, review, clean. Never selects user files automatically.
- **What fills C:**: programs (largest e.g. VALORANT 32.8 GB), WSL disks (Ubuntu 18.3 GB), app data, user folders, each with its largest item.
- **Move a WSL distro** to another drive (checks free space, drive, version; undo moves it back).
- Total "potential space to free".

### 5.7 Startup Manager
- Startup apps: name, command, source (user or machine-wide), enabled.
- Toggle per app (user entries) staged into one Apply with review; undo from History.
- Machine-wide entries: "change it in Task Manager > Startup apps".
- Anti-cheat entries (RiotClient, Vanguard) are locked with an explanation.
- No "impact" data exists; do not show impact.

### 5.8 Gaming Mode
- Settings with current state: **Game Mode** (on/off), **Game Bar recording** (on/off, costs CPU/disk), **Power mode** (Best performance / Balanced / Best power efficiency; warning when efficiency on AC).
- **Per-app GPU preference:** list of apps with exe path and preference (Let Windows decide / Power saving / High performance). Add a game by exe path. Long list, needs search. Single-GPU PCs show one info line instead.
- **VALORANT readiness:** Riot Vanguard services (vgk, vgc): installed, running/stopped, start type. Secure Boot on/off, TPM version.
- **Explained, never changed:** Memory Integrity (HVCI), Hyper-V, WSL. Explanation only.
- One "Review and apply N changes" action.

### 5.9 System Repair (admin tools)
- **SFC** (System File Checker) with live progress ("Verification 45% complete") and outcome: no problems / repaired / could not repair.
- **DISM RestoreHealth**, recommended after "could not repair", live progress.
- **Create restore point.**
- Last SFC result read from Windows logs (date and outcome), or "No SFC run found".
- Banner when a repair is still running in the background (e.g. after the app was closed mid-run).
- One task at a time.

### 5.10 Debloat
- Leftover Store apps that are safe to remove (name, publisher). Remove for the current user only. Cannot be undone; History offers "Reinstall from Microsoft Store". Never lists system, framework, Store, Xbox/gaming or anti-cheat apps.
- Empty state on clean PCs: "No removable Store apps found."

### 5.11 History & Undo
- Every applied change set: time, title, items (done/skipped/failed with detail), space freed, undone flag.
- **Undo** per change set where possible. WSL undo asks for confirmation (it shuts the distro down). Memory cleans are logged but have no undo.

### 5.12 Settings
- Appearance: Light / Dark / System.
- Sidebar: Automatic / Expanded / Collapsed.
- Start with Windows (installed app only).
- Memory auto-clean: on/off and threshold 60 to 95%.
- About: version, licences, project link (GitHub), privacy statement (section 2, rule 7).

## 6. States every screen needs

Loading (per section, not a full-page spinner), loaded, empty (honest message plus next step), error ("Couldn't read X: reason", with Try again), refused during a game session, admin task running (progress), and after an action (success summary with link to History).

## 7. What not to design

- No overall "health score" or fake percentages.
- No driver updater, registry cleaner, "boost" button, FPS counter or overlay.
- No ads, upsells, accounts or cloud.
- No controls that change anti-cheat, Memory Integrity, Secure Boot or TPM.
- No impact column on startup apps (no data source).

## 8. Owner's design preferences

- Clean, professional SaaS look. Apple-style colour restraint: neutral greys, one accent used rarely (like YouTube's red). True-neutral dark mode (no green or blue tint).
- No brutalism, neumorphism, gradients, emoji or em dashes.
- Familiar patterns (Jakob's law). Apply the Laws of UX: Fitts, Hick, Miller, proximity, common region, von Restorff, Doherty.
- Every finding and card leads to a meaningful next step. No empty, stretched boxes or cramped nested scroll areas.
- Professional icon set (currently Fluent System Icons) and clear type hierarchy.

## 9. Deliverable for the generated design

For each screen in section 5: layout at 1366x768 (and how it adapts at 1100x700 with the collapsed sidebar), light and dark, the states from section 6, and the primary action. Use the real sample values above.
