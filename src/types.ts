// IPC contract. Mirrors src-tauri/src/model.rs; change both together.
// Sizes are bytes, times are RFC 3339 strings.

export type GpuKind = "integrated" | "dedicated" | "software";

export interface Gpu {
  name: string;
  vendor: string;
  kind: GpuKind;
  dedicatedBytes: number;
  driverVersion: string;
  driverDate: string | null;
}

export interface Hardware {
  userName: string;
  device: string;
  os: string;
  cpu: string;
  cpuCores: number;
  cpuThreads: number;
  biosVersion: string;
  ramBytes: number;
  ramSticks: number;
  ramSlots: number;
  ramSpeedMhz: number;
  gpus: Gpu[];
}

export interface Drive { letter: string; totalBytes: number; freeBytes: number; isSystem: boolean }
export interface CacheItem { id: string; name: string; displayPath: string; bytes: number; group: "devCache" | "systemTemp" }
export interface Storage { drives: Drive[] }

export interface DayEvents { date: string; blueScreens: number; unexpectedShutdowns: number }
export interface Crash { time: string; code: string; meaning: string; dumpFile: string | null }
export interface AppCrash { time: string; app: string; module: string; hang: boolean }
export interface Stability { days: DayEvents[]; crashes: Crash[]; driverResets: number; appCrashes: AppCrash[] }

export interface PageFile { autoManaged: boolean; allocatedBytes: number; usedBytes: number; peakBytes: number }
export interface Power {
  plan: string;
  mode: "best_performance" | "balanced" | "best_efficiency" | "unknown";
  /** False on desktops. True when Windows reports a battery or its capacity could be read. */
  hasBattery: boolean;
  onBattery: boolean;
  batteryPercent: number | null;
  batteryDesignWh: number | null;
  batteryFullWh: number | null;
  /** v3: charge cycles from the battery driver (IOCTL_BATTERY_QUERY_INFORMATION), null when not reported. */
  cycleCount?: number | null;
}
export interface SfcResult { time: string; outcome: "no_problems" | "repaired" | "could_not_repair" | "unknown" }
export interface SystemState {
  pageFile: PageFile | null;
  power: Power;
  hyperVRunning: boolean;
  wslDistros: string[];
  gameMode: boolean | null;
  gameBarCapture: boolean | null;
  lastSfc: SfcResult | null;
  secureBoot: boolean | null;
  tpmVersion: string | null;
}
export interface AntiCheat { name: string; installed: boolean; service: string; state: "running" | "stopped" | "missing"; startType: string }
export interface CrashDump { file: string; time: string; bytes: number }
export interface SizedItem { name: string; displayPath: string; bytes: number }
export interface DiskUsage { programs: SizedItem[]; wslDisks: SizedItem[]; appData: SizedItem[]; userFolders: SizedItem[] }
export interface StoreApp { id: string; name: string; publisher: string }

export interface StartupApp { name: string; command: string; source: string; enabled: boolean; id: string; canToggle: boolean }

export type GpuPref = "auto" | "power_saving" | "high_performance";
export interface GpuAppPreference { name: string; exe: string; preference: GpuPref; source: string }

// Phase 2: actions. All go through apply_changes (validated in Rust, refused while a protected game runs).
export type ChangeRequest =
  | { kind: "startupEnabled"; id: string; enabled: boolean }
  | { kind: "gameMode"; on: boolean }
  | { kind: "gameBarCapture"; on: boolean }
  | { kind: "powerMode"; mode: "best_performance" | "balanced" | "best_efficiency" }
  | { kind: "cleanCaches"; ids: string[] }
  | { kind: "gpuPreference"; exe: string; preference: GpuPref }
  | { kind: "removeStoreApp"; id: string } // C9: cannot be undone
  | { kind: "wslMove"; distro: string; target: string }; // C8: undo moves it back

export interface ChangeItem { description: string; status: "done" | "skipped" | "failed"; detail: string; undo: unknown | null; freedBytes: number; reinstallPfn?: string | null }
export interface ChangeSet { id: string; time: string; title: string; items: ChangeItem[]; undone: boolean }

export interface AppMemory { name: string; processes: number; bytes: number }
export interface Memory {
  totalBytes: number;
  availableBytes: number;
  commitBytes: number;
  commitLimitBytes: number;
  topApps: AppMemory[];
  /** v3: where RAM goes, from PDH Memory counters. Null when the counters can't be read. */
  breakdown?: MemoryBreakdown | null;
}
/** apps = in use minus system; system = pool paged resident + nonpaged + driver/system code; standby = standby lists; free = free and zero lists. */
export interface MemoryBreakdown { appsBytes: number; systemBytes: number; standbyBytes: number; freeBytes: number }

/** v3 live load, percentages 0..100. gpu is null when the GPU Engine counters are missing. */
export interface Perf { cpu: number; memory: number; disk: number; gpu: number | null }
/** Sampled every 30 s by Rust since the app started, oldest first, at most 120 samples. */
export interface MemoryHistory { samples: { t: string; usedPercent: number }[] }

export interface DriverUpdate { title: string; driverClass: string; date: string | null }
export interface DriverUpdates { checkedAt: string; updates: DriverUpdate[] }

export interface Security { memoryIntegrity: boolean }

export interface MemoryClean {
  /** GlobalMemoryStatusEx ullAvailPhys (Task Manager's "Available") before and after the run. */
  beforeAvailableBytes: number;
  afterAvailableBytes: number;
  /** EmptyWorkingSet succeeded. */
  trimmed: number;
  /** Skipped by name before any handle opened: games, anti-cheat, Windows core processes, Lagsmith. */
  skippedProtected: number;
  /** Could not be opened (elevated or another user's) or had already exited. */
  skippedOther: number;
}

export type ThemeSetting = "light" | "dark" | "system";
export type GamePreset = "off" | "balanced" | "competitive";
/** A user-made game profile. `exe` is only stored as text: Lagsmith never reads or runs it. */
export interface GameProfile {
  id: string;
  name: string; // 1 to 40 characters
  exe: string | null; // full path ending in .exe, max 260 characters
  preset: GamePreset;
}
export interface Settings {
  theme: ThemeSetting;
  sidebarCollapsed: boolean;
  /** Read from the HKCU Run key, so it is what Windows will actually do. */
  startWithWindows: boolean;
  /** Off by default. No timer: it checks memory use every 30 s but only cleans when use crosses the threshold. */
  autoClean: { enabled: boolean; thresholdPercent: number }; // 60 to 95
  /** On by default. Closing the window keeps Lagsmith in the tray and frees the window's memory. */
  closeToTray: boolean;
  /** At most 20. */
  gameProfiles: GameProfile[];
  /** Id of one of gameProfiles, or null. */
  activeProfile: string | null;
}

/** The ids deriveFindings emits. Rust refuses any other. */
export type FindingId = "crashes" | "valorant-req" | "disk" | "power-efficiency" | "gpu-pref" | "ram" | "startup" | "battery-worn" | "hvci";
export interface FindingEvidence { id: FindingId; evidence: string } // evidence max 300 characters
/** One scan. `open`: condition present. `clear`: checked successfully and absent. Unlisted: not checked (read failed), state kept. */
export interface ScanReport { open: FindingEvidence[]; clear: FindingEvidence[] }
export interface FindingRecord {
  id: FindingId;
  state: "open" | "resolved";
  firstSeen: string;
  lastSeen: string;
  lastEvidence: string;
  resolvedAt: string | null;
  resolvedEvidence: string | null;
  /** Resolved earlier, open again now. */
  cameBack: boolean;
  /** Newest History change that touched it between first sighting and resolution. Context only. */
  fixAppliedAt?: string;
}

export interface SavedDumpAnalysis { analyzedAt: string; dumps: DumpAnalysis[] }

export type Commands = {
  get_hardware: Hardware;
  get_storage: Storage;
  get_caches: CacheItem[];
  get_stability: Stability;
  get_startup: StartupApp[];
  get_memory: Memory;
  get_security: Security;
  check_driver_updates: DriverUpdates;
  get_system: SystemState;
  get_anticheat: AntiCheat[];
  list_crash_dumps: CrashDump[];
  get_disk_usage: DiskUsage;
  get_store_apps: StoreApp[];
  get_gpu_preferences: GpuAppPreference[];
  get_history: ChangeSet[];
  /** Repair tools already running on this PC ("SFC", "DISM"), by process name. */
  get_background_repair: string[];
};

// Read commands for app data. Kept apart from `Commands` so the page-load list in useSystemData is unchanged.
export type ExtraCommands = {
  get_settings: Settings;
  get_findings_history: FindingRecord[];
  /** The last successful "Analyze dumps" run, or null if none yet. Survives restarts. */
  get_dump_analysis: SavedDumpAnalysis | null;
  /** v3 live load for Dashboard and Hardware. Cheap: poll every 2 s while visible. */
  get_perf: Perf;
  get_memory_history: MemoryHistory;
  /**
   * v3 icons for apps the backend already listed (startup entries and top memory apps), keyed by lower-case exe name,
   * PNG data URLs. Never reads game or anti-cheat files (protected.rs); those keys are absent and the UI shows a generic icon.
   */
  get_app_icons: Record<string, string>;
};

// Commands that take arguments (all validated in Rust).
export type ActionCommands = {
  /** Refused while a game session runs (error text names it). Recorded in History as "Memory cleaned". */
  clean_memory: { args: Record<string, never>; result: MemoryClean };
  /** Strict: threshold outside 60..95 is an error. Returns what is stored. */
  set_settings: { args: { settings: Settings }; result: Settings };
  /** Call after each scan. Returns every stored finding with fixAppliedAt. */
  record_scan: { args: { report: ScanReport }; result: FindingRecord[] };
  /** Allow-listed links only: support.riotgames.com, learn.microsoft.com, apps.microsoft.com, github.com/KamalSDhami/lagsmith, lagsmith.kamaldhami.in, ms-settings:appsfeatures, ms-windows-store://pdp/?PFN=... */
  open_external: { args: { url: string }; result: null };
  apply_changes: { args: { title: string; changes: ChangeRequest[] }; result: ChangeSet };
  undo_change: { args: { id: string }; result: ChangeSet };
};

/** apply_changes progress: one event per step, and every 200 ms while a cache clean walks its files. */
export interface ApplyProgress {
  label: string;
  step: number;
  steps: number;
  /** Running total of file bytes gone through by cache cleans, freed or kept. */
  bytes: number;
}

// Phase 3: elevated admin tasks (run_admin_task). Progress streams via Channel<AdminEvent>.
export type AdminTask = "analyze-dumps" | "sfc" | "dism-restorehealth" | "restore-point" | "purge-standby";

export interface AdminEvent {
  stage: string;
  percent: number | null;
}

export interface DumpAnalysis {
  file: string;
  bugcheckCode: string;
  parameters: string[];
  suspectModule: string | null;
  suspectFrom: "loaded" | "unloaded" | null;
  drivers: string[];
  driversLabel: "cause" | "drivers present";
  loadedModules: number;
  unloadedModules: number;
  error: string | null;
}

export interface AdminResult {
  task: AdminTask;
  ok: boolean;
  outcome: string;
  message: string;
  exitCode: number | null;
  dumps: DumpAnalysis[];
}
