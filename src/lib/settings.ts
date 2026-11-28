import { useSyncExternalStore } from "react";
import { act, call, errorMessage, inTauri } from "./api";

import type { Settings, ThemeSetting } from "../types";

export type ThemePref = ThemeSetting;
export type AppSettings = Settings;
/** UI-only tri-state (spec 3.1). The backend stores only a bool, so "collapsed" maps to true and the rest to false. */
export type SidebarPref = "auto" | "expanded" | "collapsed";

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  sidebarCollapsed: false,
  startWithWindows: false,
  autoClean: { enabled: false, thresholdPercent: 85 },
  closeToTray: true,
  gameProfiles: [],
  activeProfile: null,
};

const LS = "lagsmith.settings";
const LS_THEME = "lagsmith.theme"; // read synchronously by public/theme-init.js
const LS_SIDEBAR = "lagsmith.sidebar";

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

function readLocal(): AppSettings {
  const raw = safe(() => localStorage.getItem(LS), null);
  const theme = (safe(() => localStorage.getItem(LS_THEME), null) as ThemePref | null) || "dark";
  if (!raw) return { ...DEFAULT_SETTINGS, theme };
  try {
    const p = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...p, theme, autoClean: { ...DEFAULT_SETTINGS.autoClean, ...p.autoClean } };
  } catch {
    return { ...DEFAULT_SETTINGS, theme };
  }
}

function readSidebar(s: AppSettings): SidebarPref {
  const v = safe(() => localStorage.getItem(LS_SIDEBAR), null);
  if (v === "auto" || v === "expanded" || v === "collapsed") return v;
  return s.sidebarCollapsed ? "collapsed" : "auto";
}

interface State {
  settings: AppSettings;
  sidebar: SidebarPref;
  loaded: boolean;
}

const initial = readLocal();
let state: State = { settings: initial, sidebar: readSidebar(initial), loaded: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function applyTheme(t: ThemePref) {
  const dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
}

/** Saves locally (theme-init and the sidebar tri-state read it) and through set_settings. Resolves to an error text or null. */
async function persist(next: AppSettings, sidebar: SidebarPref): Promise<string | null> {
  safe(() => {
    localStorage.setItem(LS, JSON.stringify(next));
    localStorage.setItem(LS_THEME, next.theme);
    localStorage.setItem(LS_SIDEBAR, sidebar);
  }, undefined);
  try {
    const stored = await act("set_settings", { settings: next });
    // The backend reads the Run key back, so what it returns is what Windows will do.
    if (stored.startWithWindows !== next.startWithWindows || stored.autoClean.enabled !== next.autoClean.enabled) {
      state = { ...state, settings: { ...state.settings, ...stored, theme: state.settings.theme } };
      emit();
    }
    return null;
  } catch (e) {
    return errorMessage(e);
  }
}

/** Reads get_settings in the app. Outside Tauri the localStorage copy is the store. Call once at startup. */
export async function loadSettings() {
  if (inTauri) {
    try {
      const s = await call("get_settings");
      const sidebarLocal = readSidebar(readLocal());
      const merged: AppSettings = { ...DEFAULT_SETTINGS, ...s, autoClean: { ...DEFAULT_SETTINGS.autoClean, ...s.autoClean } };
      // Backend owns the values; keep an explicit "expanded" choice that the bool cannot express.
      const sidebar: SidebarPref = merged.sidebarCollapsed ? "collapsed" : sidebarLocal === "collapsed" ? "auto" : sidebarLocal;
      state = { settings: merged, sidebar, loaded: true };
      safe(() => {
        localStorage.setItem(LS_THEME, merged.theme);
        localStorage.setItem(LS_SIDEBAR, sidebar);
      }, undefined);
      applyTheme(merged.theme);
      emit();
      return;
    } catch {
      /* fall back to the local copy */
    }
  }
  state = { ...state, loaded: true };
  emit();
}

/** The tray menu can change settings while the window is open: reload them when it says so. In the app only. */
export function watchSettingsChanged(): () => void {
  if (!inTauri) return () => {};
  const off = import("@tauri-apps/api/event").then(({ listen }) => listen("settings-changed", () => void loadSettings()));
  return () => void off.then((f) => f());
}

/** Applies at once. If the backend refuses (for example Start with Windows from a dev build), the change is rolled back and the error text is returned. */
export async function updateSettings(patch: Partial<AppSettings>): Promise<string | null> {
  const before = state.settings;
  const settings = { ...before, ...patch };
  if (patch.theme) applyTheme(patch.theme);
  state = { ...state, settings };
  emit();
  const err = await persist(settings, state.sidebar);
  if (err) {
    state = { ...state, settings: before };
    if (patch.theme) applyTheme(before.theme);
    safe(() => localStorage.setItem(LS, JSON.stringify(before)), undefined);
    emit();
  }
  return err;
}

export function setSidebarPref(sidebar: SidebarPref) {
  const settings = { ...state.settings, sidebarCollapsed: sidebar === "collapsed" };
  state = { ...state, settings, sidebar };
  emit();
  void persist(settings, sidebar);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
const snapshot = () => state;

export function useSettings() {
  const s = useSyncExternalStore(subscribe, snapshot);
  return { ...s, update: updateSettings, setSidebar: setSidebarPref };
}

/** Keep "system" live: re-apply when the OS scheme changes. Call once from App. */
export function watchSystemTheme(): () => void {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const on = () => {
    if (state.settings.theme === "system") applyTheme("system");
  };
  mq.addEventListener("change", on);
  return () => mq.removeEventListener("change", on);
}
