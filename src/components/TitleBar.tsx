import { useEffect, useState } from "react";
import {
  DismissRegular,
  PanelLeftContractRegular,
  PanelLeftExpandRegular,
  SquareMultipleRegular,
  SquareRegular,
  SubtractRegular,
} from "@fluentui/react-icons";
import { LogoMark } from "./Logo";
import { Tooltip } from "./ui/tooltip";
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
export function TitleBar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const [max, setMax] = useState(false);
  useEffect(() => {
    if (!inTauri) return;
    let off: (() => void) | undefined;
    void getWin().then(async (w) => {
      setMax(await w.isMaximized());
      off = await w.onResized(async () => setMax(await w.isMaximized()));
    });
    return () => off?.();
  }, []);

  const ToggleIcon = collapsed ? PanelLeftExpandRegular : PanelLeftContractRegular;
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const ctl = "grid h-full w-[46px] place-items-center text-muted transition-colors hover:bg-hover hover:text-ink";

  return (
    <div data-tauri-drag-region className="flex h-10 shrink-0 items-center border-b border-line bg-sidebar select-none">
      <div className="flex items-center gap-2 pl-3">
        <Tooltip label={`${toggleLabel} (Ctrl+B)`}>
          <button
            onClick={onToggle}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            aria-keyshortcuts="Control+B"
            className="grid size-8 place-items-center rounded-[8px] text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            <ToggleIcon fontSize={18} aria-hidden />
          </button>
        </Tooltip>
        <span data-tauri-drag-region className="pointer-events-none flex items-center gap-2 pl-1">
          <LogoMark className="size-5" />
          <span className="text-secondary font-semibold tracking-tight">Lagsmith</span>
        </span>
      </div>
      <div data-tauri-drag-region className="h-full flex-1" />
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
