// Single source of truth for facts reused by faq.astro, the guides hub, the sitemap page and /llms-full.txt.
export const SITE = "https://lagsmith.kamaldhami.in";
export const REPO = "https://github.com/KamalSDhami/lagsmith";
export const AUTHOR = { name: "Kamal Dhami", url: "https://kamaldhami.in/", github: "https://github.com/KamalSDhami" };
export const VERSION = "1.2.2";
export const RELEASED = "2026-12-10";
export const INSTALLER = { name: "Lagsmith_1.2.2_x64-setup.exe", size: "2.4 MB" };

export const SUMMARY =
  "Lagsmith is a free, open-source (GPL-3.0) Windows 10 and 11 desktop app that finds why a PC lags or crashes and fixes only what the user ticks. Every change has a review step first, is logged in History, and most changes can be undone. It sends no data to its authors: no accounts, no analytics.";

export const FEATURES: [string, string][] = [
  ["Dashboard", "Live CPU, memory and disk use, a summary of your PC and the top findings."],
  ["Scan PC", "Quick scan (about 20 seconds) for common causes of lag and crashes, and a slower Deep scan that also looks at crash history and what fills your drive. Scanning only reads."],
  ["Crash Detective", "Explains blue screens and their stop codes in plain English, analyzes crash dump files to name the driver involved, and lists app crashes and unexpected shutdowns."],
  ["Hardware", "Shows CPU, RAM (sticks, slots, channel mode), GPU and driver version, page file, battery health, and runs the Windows Update driver check."],
  ["Memory", "Shows what uses RAM. Manual clean, plus optional auto-clean above a threshold you set. No timer, and it pauses during games."],
  ["Storage Cleaner", "Finds safe caches, shows what fills drive C:, and can move a WSL distribution to another drive. Never lists browser data or game files."],
  ["Startup Manager", "Lists apps that start with Windows and switches them on or off. Anti-cheat startup entries are locked."],
  ["Gaming Mode", "Game Mode, Game Bar recording, power mode and per-app GPU preference, plus VALORANT readiness (Secure Boot, TPM 2.0, Vanguard status), which is reported and never changed."],
  ["System Repair", "Runs SFC and DISM and creates a restore point, each with a Windows UAC prompt."],
  ["Debloat", "Removes leftover Microsoft Store apps for the current user. Not undoable from History; reinstall from the Microsoft Store."],
  ["History and Undo", "Every change is recorded and most can be undone. Entries that cannot be undone say so before you confirm."],
];

export const SAFETY = [
  "Nothing changes without a review step that shows the exact changes first.",
  "Every change is logged in History and most can be undone.",
  "Lagsmith never opens or changes game or anti-cheat processes, files or services (Riot Vanguard, EasyAntiCheat, BattlEye, FACEIT).",
  "It installs no drivers and never changes Secure Boot, TPM or Memory Integrity.",
  "Anti-cheat startup entries are locked.",
  "All changes are refused while a game session is running. Read-only scans can still run.",
  "Admin rights are requested only for actions that need them (SFC, DISM, restore point, standby list), through the normal Windows UAC prompt.",
];

export const PRIVACY =
  "The app sends nothing to its authors: no accounts, analytics or telemetry. The only network use is the Windows Update driver check, which goes to Microsoft, and links you click yourself. This website sets no cookies and runs no analytics or trackers.";

export const FAQS: [string, string][] = [
  ["Is Lagsmith free?", "Yes. Lagsmith is free and open source under the GNU General Public License v3.0 (GPL-3.0). There are no accounts, subscriptions or paid tiers."],
  ["Is it safe to use with VALORANT and other anti-cheat?", "Lagsmith is built to stay away from anti-cheat. It never opens or changes game or anti-cheat processes, files or services, installs no drivers, locks anti-cheat startup entries, and refuses all changes while a game session is running. It is not affiliated with Riot Games, and no vendor has endorsed it, so read the anti-cheat policy in the repository and decide for yourself."],
  ["Can I undo what Lagsmith changes?", "Most changes, yes. Every change shows a review step first and is logged in History, where most can be undone. Debloat is the exception: removed Store apps are not undoable, but you can reinstall them from the Microsoft Store. Items that cannot be undone say so before you confirm."],
  ["Does Lagsmith collect my data?", "No. It sends nothing to its authors: no analytics, no telemetry and no accounts. The only network use is the Windows Update driver check, which goes to Microsoft, and links you click yourself."],
  ["Why does Lagsmith ask for administrator permission?", "Some actions, such as SFC, DISM and creating a restore point, need admin rights. Windows shows its own UAC prompt for each one and you can say No. Lagsmith does not run as administrator all the time."],
  ["Will it boost my FPS?", "Not by magic. Lagsmith does not overclock or promise a number of extra frames. It finds and removes causes of lag, such as a full drive, heavy startup apps, the wrong power mode, driver problems or low memory. If your lag comes from those, you may see smoother play. If your hardware is the limit, it will not change that."],
  ["Does memory cleaning really help?", "Only a little, and only sometimes. Windows uses spare RAM as cache, so cleaned memory can fill up again as you work. Lagsmith offers a manual clean and an optional auto-clean above a threshold you set, with no timer, and it pauses in games. Treat it as a tool for a busy moment, not a fix."],
  ["Does it work on Windows 10?", "Yes. Lagsmith supports Windows 10 and Windows 11, 64-bit (x64)."],
  ["Where do I download it?", "Download from the Releases page on GitHub. If no build is listed yet, you can build it from source using the steps in the documentation."],
  ["How do I uninstall Lagsmith?", "Remove it like any other Windows app, from Settings, then Apps. Changes it made to Windows stay in place unless you undo them first from History, so undo anything you want reverted before you uninstall."],
  ["Is it a registry cleaner or PC booster?", "No. It does not use fake health scores or registry optimizers. Each finding shows the evidence it is based on, and you choose what to change."],
  ["How do I report a bug or ask for a feature?", "Open an issue on GitHub and include your Windows version and what happened. Please do not post personal data. Pull requests are welcome."],
];

export const GUIDES = [
  {
    slug: "blue-screen-which-driver",
    title: "Which driver caused my blue screen?",
    description:
      "Find which driver caused a Windows blue screen: read BugCheck event 1001, open the minidump in WinDbg, run !analyze -v, then update or reinstall the named driver.",
    summary:
      "Read the stop code from Event Viewer (BugCheck, event 1001), open the minidump from C:\\Windows\\Minidump in WinDbg, run !analyze -v and read the module name. Explains stop codes 0xCE and 0x50, why the named driver is a suspect and not proof, and what to do next, including vgk.sys (Riot Vanguard).",
  },
  {
    slug: "sfc-vs-dism",
    title: "SFC vs DISM: what they do and which to run first",
    description:
      "SFC /scannow repairs Windows system files and DISM /RestoreHealth repairs the store SFC copies from. Learn the order, run times and how to read CBS.log results.",
    summary:
      "DISM /Online /Cleanup-Image /RestoreHealth repairs the Windows component store; sfc /scannow replaces corrupted system files from it. Run DISM first, then SFC. Covers run times, reading results and CBS.log, and when to create a restore point.",
  },
  {
    slug: "pc-lag-in-games",
    title: "Why your PC lags in games: 7 real causes",
    description:
      "Why games stutter on Windows: power mode, single-channel RAM, low free memory, a full C: drive, Game Bar recording, wrong GPU, driver resets. How to check each.",
    summary:
      "Seven checkable causes of game stutter on Windows (Best power efficiency on AC, single-channel RAM on integrated graphics, low free RAM and paging, a nearly full system drive, Game Bar background recording, wrong GPU preference on dual-GPU laptops, display driver resets with event 4101), how to check each, and an honest note on RAM cleaners.",
  },
  {
    slug: "valorant-blue-screen",
    title: "VALORANT blue screen or crash: what to check",
    description:
      "VALORANT blue screen or crash on Windows? Read the stop code, see when vgk.sys is named, reinstall Riot Vanguard, check TPM 2.0 and Secure Boot, update the GPU.",
    summary:
      "What to check when VALORANT crashes the PC or causes a blue screen: read the stop code and minidump, what it means when vgk.sys is named, Riot's advice to reinstall Riot Vanguard cleanly, the Windows 11 TPM 2.0 and Secure Boot requirements and how to check them with tpm.msc and msinfo32, a clean GPU driver update, heat and power mode.",
  },
  {
    slug: "best-power-mode-for-gaming",
    title: "Best power mode for gaming on Windows 11",
    description:
      "Best power mode for gaming on Windows 11: why Best power efficiency on AC causes stutter, plugged in vs battery, plus Game Mode and Game Bar recording.",
    summary:
      "Windows 11 has three power modes: Best power efficiency, Balanced and Best performance, set separately for plugged in and on battery. Explains why Best power efficiency on AC can cause stutter, what to pick on a laptop, and how Game Mode and Game Bar background recording fit in.",
  },
  {
    slug: "single-channel-ram-gaming",
    title: "Single-channel RAM for gaming: does it matter?",
    description:
      "Does single-channel RAM hurt gaming? Single vs dual channel, why it matters on integrated graphics, how to check in Task Manager and CPU-Z, and what to buy.",
    summary:
      "Single-channel versus dual-channel RAM: why one memory stick hurts most on laptops with integrated graphics, how to check it in Task Manager (Slots used) and CPU-Z (Channels #), what to buy for a matching second stick, and an honest note on gains.",
  },
  {
    slug: "free-up-space-c-drive",
    title: "How to free up space on your C: drive safely",
    description:
      "Free up space on the Windows C: drive safely: Storage Sense, Disk Cleanup system files, temp files, developer caches, moving WSL, and what never to delete.",
    summary:
      "Safe ways to free space on C: (Storage Sense, Disk Cleanup with Clean up system files, the temp folder, Windows Update cleanup, developer caches such as npm, pip, Cargo and Gradle, moving a WSL distribution with wsl --manage, large games), what not to delete (WinSxS, System32, the page file) and why a nearly full drive causes lag.",
  },
] as const;

export const ABOUT_SUMMARY =
  "On 25 November 2026 the author's ThinkPad T480 had VALORANT lagging, the graphics driver stopped responding and Windows blue-screened (stop codes 0xCE and 0x50). The crash dump named vgk.sys, Riot Vanguard's driver. The diagnosis steps used to fix it became Lagsmith.";
