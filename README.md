<p align="center">
  <img src="website/public/img/hero-laptop.webp" alt="Lagsmith" width="720">
</p>

<h1 align="center">Lagsmith</h1>

<p align="center">Find out why your Windows PC lags or crashes, and fix only what you approve.</p>

<p align="center">
  <a href="https://github.com/KamalSDhami/lagsmith/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/KamalSDhami/lagsmith/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="GPL-3.0 licence" src="https://img.shields.io/badge/licence-GPL--3.0-f5a847">
  <img alt="Windows 10 and 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0b0c0e">
  <img alt="Built with Tauri" src="https://img.shields.io/badge/built%20with-Tauri%202-0b0c0e">
  <img alt="Rust" src="https://img.shields.io/badge/Rust-backend-0b0c0e">
  <img alt="React" src="https://img.shields.io/badge/React-UI-0b0c0e">
</p>

Lagsmith is a free, open-source Windows 10 and 11 (x64) desktop app for gamers and developers. It reads what Windows already records (crash reports, event logs, hardware details, disk usage), explains it in plain English, and fixes only what you tick. Every change has a review step first, is logged in History, and most can be undone.

It is not a "PC booster": no fake health scores, no registry "optimizers", no promised FPS. It removes causes of lag.

Website: https://lagsmith.kamaldhami.in

## Features

- **Dashboard** with live CPU, memory and disk use and top findings.
- **Scan PC** with a Quick scan (about 20 seconds) and a Deep scan.
- **Crash Detective**: blue screens and stop codes in plain English, crash dump analysis that names the driver, app crashes.
- **Hardware**: CPU, RAM, GPU, and a Windows Update driver check.
- **Memory**: manual clean, optional auto-clean above a threshold you set. No timer, paused in games.
- **Storage Cleaner**: safe caches, what fills C:, move a WSL distro.
- **Startup Manager**: switch startup apps on or off. Anti-cheat entries are locked.
- **Gaming Mode**: Game Mode, Game Bar recording, power mode, per-app GPU preference, VALORANT readiness (Secure Boot, TPM 2.0, Vanguard status).
- **System Repair**: SFC, DISM and restore point, each with a UAC prompt.
- **Debloat**: remove leftover Store apps for the current user (not undoable, reinstall from the Store).
- **History & Undo** and **Settings**.

## Screenshots

Design references for the v3 interface:

| Dashboard | Hardware | Crash Detective |
|---|---|---|
| ![Dashboard](docs/references/v3/01-dashboard.webp) | ![Hardware](docs/references/v3/04-hardware.webp) | ![Crash Detective](docs/references/v3/03-crash.webp) |

## Safety

- **Review first, undo after.** Nothing changes without a review step. Changes are logged and most can be undone.
- **Anti-cheat safe by design.** Lagsmith never opens or changes game or anti-cheat processes, files or services (Riot Vanguard, EasyAntiCheat, BattlEye, FACEIT), installs no drivers, locks anti-cheat startup entries, and refuses all changes while a game session runs. See [docs/ANTI-CHEAT.md](docs/ANTI-CHEAT.md).
- **Admin only when needed.** Actions such as SFC and DISM ask through the Windows UAC prompt.

## Privacy

Everything stays on your PC. No accounts, analytics or telemetry. The only network use is the Windows Update driver check (to Microsoft) and links you click. See the [privacy policy](https://lagsmith.kamaldhami.in/privacy).

## Install

Download from the [Releases page](https://github.com/KamalSDhami/lagsmith/releases). If no build is listed yet, build from source below.

## Build from source

Requirements: Windows 10 or 11, [Rust](https://rustup.rs) (stable), Node.js 20+, WebView2 (included with Windows 11) and the Visual Studio C++ build tools.

```powershell
npm install
npm run tauri dev     # run in development
npm run tauri build   # build the app
```

`npm run dev` runs the UI alone in a browser with sample data.

## Project structure

```
src/         React + TypeScript UI
src-tauri/   Rust backend (scans, actions, anti-cheat guards)
e2e/         Playwright tests (mock backend)
scripts/     Test and screenshot scripts
docs/        Specs, anti-cheat policy, progress notes
website/     Astro marketing site and docs
```

## Tests

```powershell
npm run build                    # type-check and build the UI
npx playwright test              # UI tests against the mock backend
./scripts/test-real.ps1          # tests against the real backend on Windows
```

## Roadmap

- Tray icon with live RAM.
- Lighter background use.

See [docs/TICKETS.md](docs/TICKETS.md) and [CHANGELOG.md](CHANGELOG.md).

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Security issues: see [SECURITY.md](SECURITY.md).

Lagsmith grew out of a real fix on a ThinkPad T480 that was crashing during Valorant. See [docs/CASE-STUDY.md](docs/CASE-STUDY.md).

## License

Copyright (C) 2026 Kamal Singh Dhami. Lagsmith is free software: you can redistribute it and/or modify it under the terms of the [GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It is distributed WITHOUT ANY WARRANTY. Versions up to and including 1.1.0 were released under the MIT License. Third-party components keep their own licences, listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Lagsmith is an independent project, not affiliated with Microsoft, Riot Games or any game or anti-cheat vendor. Windows is a trademark of Microsoft Corporation.

Website: [lagsmith.kamaldhami.in](https://lagsmith.kamaldhami.in). Built by [Kamal Dhami](https://kamaldhami.in/). Also by Kamal: [Prepology](https://prepology.kamaldhami.in/), adaptive exam prep for NEET, JEE, GATE, CUET and SSC.
