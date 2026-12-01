# Contributing to Lagsmith

Thanks for helping. Small, focused pull requests are easiest to review.

## Before you start

- Check [existing issues](https://github.com/KamalSDhami/lagsmith/issues) and open one for larger changes first.
- Read [docs/ANTI-CHEAT.md](docs/ANTI-CHEAT.md). Any change that breaks those hard limits is rejected.
- Principles: every number shows its source, nothing changes without a review step, every change can be undone where possible, no snake oil.

## Setup

Requirements: Windows 10 or 11, Rust (stable), Node.js 20+, WebView2, Visual Studio C++ build tools.

```powershell
npm install
npm run tauri dev
```

`npm run dev` runs the UI alone with sample data.

## Checks before a pull request

```powershell
npm run build
npx playwright test
```

Changes to the Rust backend should also be checked with `scripts/test-real.ps1` on Windows.

## Style

- No em dashes in copy. Plain, short sentences.
- Keep the UI restrained and consistent with the existing screens.
- Do not add analytics, network calls or drivers.

## Pull requests

Describe what changed and why, link the issue, and say how you tested it. Add screenshots for UI changes.

By contributing you agree your work is licensed under the [GNU General Public License v3.0 or later](LICENSE).
