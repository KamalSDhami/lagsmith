import { useEffect, useState } from "react";
import {
  DismissRegular,
  SquareMultipleRegular,
  SquareRegular,
  SubtractRegular,
} from "@fluentui/react-icons";
import { LogoMark } from "./Logo";
import { SampleBanner } from "./SampleBanner";
import pkg from "../../package.json";
import { inTauri } from "../lib/api";
import { cn } from "../lib/cn";

type Win = import("@tauri-apps/api/window").Window;
let win: Promise<Win> | null = null;
const getWin = () => (win ??= import("@tauri-apps/api/window").then((m) => m.getCurrentWindow()));

/**
 * Custom title bar (window decorations are off in tauri.conf.json). The whole bar drags the window and a double-click
 * maximizes (data-tauri-drag-region). Close goes through window.close(), so Rust's CloseRequested guard still asks
 * before closing during an admin task. In the browser preview the window buttons are hidden.
 */
/** Sidebar collapse is automatic per page and window width; Ctrl+B and Settings override it (no button, as in the mockups). */
export function TitleBar() {
  const [max, setMax] = useState(false);
  useEffect(() => {
    if (!inTauri) return;
    let off: (() => void) | undefined;
    void getWin().then(async (w) => {
      // First open on a small screen (e.g. 1366x768 with a taskbar): the default 1366x700 window plus borders
      // doesn't fit the work area, so start maximized instead of spilling past the screen edge.
      try {
        const { currentMonitor } = await import("@tauri-apps/api/window");
        const m = await currentMonitor();
        const size = await w.outerSize();
        if (m && (size.width >= m.workArea.size.width || size.height >= m.workArea.size.height)) await w.maximize();
      } catch {
        /* monitor info unavailable: keep the configured size */
      }
      setMax(await w.isMaximized());
      off = await w.onResized(async () => setMax(await w.isMaximized()));
    });
    return () => off?.();
  }, []);

  const ctl = "grid h-full w-[52px] place-items-center text-muted transition-colors hover:bg-hover hover:text-ink";

  return (
    <div data-tauri-drag-region className="flex h-14 shrink-0 items-center bg-sidebar select-none">
      <span data-tauri-drag-region className="pointer-events-none flex items-center gap-2.5 pl-5">
        <LogoMark className="size-7" />
        <span className="text-[1.25rem] font-semibold tracking-tight">Lagsmith</span>
        <span className="tnum rounded-full border border-line bg-raised px-2 py-0.5 text-caption font-medium text-muted">v{pkg.version}</span>
      </span>
      <div data-tauri-drag-region className="flex h-full flex-1 items-center justify-center">
        <SampleBanner />
      </div>
      {inTauri && (
        <div className="flex h-full">
          <button aria-label="Minimize" className={ctl} onClick={() => void getWin().then((w) => w.minimize())}>
            <SubtractRegular fontSize={16} aria-hidden />
          </button>
          <button aria-label={max ? "Restore" : "Maximize"} className={ctl} onClick={() => void getWin().then((w) => w.toggleMaximize())}>
            {max ? <SquareMultipleRegular fontSize={14} aria-hidden /> : <SquareRegular fontSize={14} aria-hidden />}
          </button>
          <button
            aria-label="Close"
            className={cn(ctl, "hover:bg-[#c42b1c] hover:text-white")}
            onClick={() => void getWin().then((w) => w.close())}
          >
            <DismissRegular fontSize={16} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
