# Changelog

All notable changes are listed here. Format based on Keep a Changelog.

## Unreleased

## 1.2.2 (10 December 2026)

### Fixed
- Storage Cleaner sizes now count only what a clean can remove (old files, not your temp folder's recent or skipped files), so it no longer promises GBs and frees MBs.
- Windows Update downloads is locked with an explanation: only admins can delete it, and it used to fail every time.
- Freed space under 1 GB shows in MB instead of "0.0 GB".


## 1.2.1 (9 December 2026)

### Fixed
- Storage cleanup no longer looks stuck on "Applying": files are opened for delete without read-data access, so Defender doesn't scan each one first, and the review sheet shows which cache is being cleaned with a progress bar.
- System Repair no longer says a repair is running when Windows Update servicing has DismHost.exe open. Only sfc.exe and dism.exe count.
- Opening Lagsmith while it sits in the tray shows the running copy instead of starting a second one.


## 1.2.0 (1 December 2026)

### Changed
- Licence changed from MIT to GNU GPL v3.0 or later. Releases up to and including 1.1.0 remain available under MIT.
- Website: keyword homepage title, four new guides (VALORANT blue screen, best power mode for gaming, single-channel RAM, free up space on C:), clean canonical URLs, author links.

## 1.1.0 (29 November 2026)

### Added
- Game profiles: create up to 20 (name, optional game .exe, preset Off, Balanced or Competitive), switch the active one from the Dashboard, manage them in Gaming Mode. Lagsmith never launches or touches the game.
- Website: About page, three guides, human sitemap, llms.txt and llms-full.txt, richer structured data.

### Fixed
- Adding profiles quickly no longer wipes what you typed.

## 1.0.0 (29 November 2026)

### Added
- v3 redesign of the interface: Dashboard, Scan PC, Crash Detective, Hardware, Memory, Storage Cleaner, Startup Manager, Gaming Mode, System Repair, Debloat, History & Undo and Settings.
- Quick scan and Deep scan.
- Live performance view (CPU, memory and disk) on the Dashboard.
- Website at https://lagsmith.kamaldhami.in with documentation, FAQ, privacy policy and licence pages.
- Contributor docs, issue templates and security policy.
- Tray icon showing live RAM use, with Clean memory, "Clean when above" and close to tray (frees the window's WebView while you game).
- Live data: per-app icons, memory history and breakdown, battery cycle count, GPU load.
- CI on every push and pull request, and tagged releases that build the Windows installer.

### Changed
- Starts maximized on small screens; whole-number live values; one button size scale; Settings grouped into categories.

## 0.1.0

- Early read-only build: crash history, hardware, drivers, storage, startup, memory and security checks.
