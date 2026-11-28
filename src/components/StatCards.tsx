import type { ReactNode } from "react";
import {
  CheckmarkCircleFilled,
  LeafOneRegular,
  HardDriveRegular,
  DesktopRegular,
  PowerRegular,
  PulseRegular,
  RamRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import type { SystemData, Cmd } from "../lib/useSystemData";
import { Card } from "./ui/card";
import { Badge, type Tone } from "./ui/badge";
import { Skeleton } from "./ui/skeleton";
import { Ring } from "./ui/viz";
import { cn } from "../lib/cn";
import { formatGB, formatRam, plural, shortGpuName } from "../lib/format";
import {
  LOW_DISK_RATIO,
  blueScreensLast7Days,
  enabledStartup,
  freeRatio,
  channelLabel,
  hasDisplayDriverUpdate,
  needsRamUpgradeTip,
  primaryGpu,
  realGpus,
  systemDrive,
} from "../lib/derive";
import { useFindingsStore } from "../lib/findings";
import type { Page } from "../pages/nav";

type Retry = (cmd: Cmd) => void;
type OpenPage = (page: Page, focus?: string) => void;

interface TileState {
  loading?: boolean;
  error?: { what: string; retry: () => void };
}

/** Same rows in every tile (spec E1): head, value, sub line, chip row. The whole tile is the link. */
function Tile({
  icon: Icon,
  title,
  danger,
  label,
  onOpen,
  value,
  sub,
  chip,
  state,
  tint,
  visual,
}: {
  tint?: "danger" | "success" | "warning" | "neutral";
  visual?: ReactNode;
  icon: FluentIcon;
  title: string;
  danger?: boolean;
  label: string;
  onOpen: () => void;
  value?: ReactNode;
  sub?: ReactNode;
  chip?: ReactNode;
  state?: TileState;
}) {
  return (
    <Card
      className={cn(
        "group relative flex min-h-[124px] flex-col gap-0.5 overflow-hidden p-3.5 text-left transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-strong",
        tint && TINT[tint],
      )}
    >
      {visual && !state?.loading && !state?.error && <div className="pointer-events-none absolute top-2.5 right-2.5">{visual}</div>}
      <button onClick={onOpen} aria-label={label} className="absolute inset-0 z-[1] rounded-[16px]" />
      <div className="flex items-center gap-2">
        <span className={cn("grid size-6 shrink-0 place-items-center rounded-[7px] border border-line bg-raised", danger ? "text-danger" : "text-accent")}>
          <Icon fontSize={14} aria-hidden />
        </span>
        <h3 className={cn("truncate text-secondary font-semibold", visual ? "pr-9" : "")}>{title}</h3>
      </div>
      {state?.loading && (
        <div aria-hidden className="mt-1">
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="mt-2 h-4 w-1/2" />
          <Skeleton className="mt-2 h-6 w-24 rounded-full" />
        </div>
      )}
      {state?.error && (
        <div className="text-body" role="alert">
          <p className="text-muted">Couldn't read {state.error.what}</p>
          <button onClick={state.error.retry} className="relative z-[2] font-medium text-accent underline-offset-2 hover:underline">
            Try again
          </button>
        </div>
      )}
      {!state?.loading && !state?.error && (
        <>
          <div className="mt-2 shrink-0 truncate text-[1.1875rem] leading-6 font-semibold tracking-tight">{value}</div>
          <div className="shrink-0 truncate text-secondary text-muted">{sub}</div>
          <div className="mt-auto flex h-6 items-center gap-2 pt-1">{chip}</div>
        </>
      )}
    </Card>
  );
}

const TINT = {
  danger: "bg-[linear-gradient(165deg,color-mix(in_oklab,var(--color-danger)_14%,var(--color-surface)),var(--color-surface)_75%)]",
  success: "bg-[linear-gradient(165deg,color-mix(in_oklab,var(--color-success)_10%,var(--color-surface)),var(--color-surface)_75%)]",
  warning: "bg-[linear-gradient(165deg,color-mix(in_oklab,var(--color-warning)_10%,var(--color-surface)),var(--color-surface)_75%)]",
  neutral: "",
};

const tileState = (s: { status: string }, what: string, retry: () => void): TileState | undefined =>
  s.status === "loading" || s.status === "idle" ? { loading: true } : s.status === "error" ? { error: { what, retry } } : undefined;

export function StatCards({ data, retry, onOpen }: { data: SystemData; retry: Retry; onOpen: OpenPage }) {
  const findings = useFindingsStore();
  const stab = data.get_stability;
  const stored = data.get_storage;
  const hw = data.get_hardware;
  const start = data.get_startup;
  const n = stab.status === "ok" ? blueScreensLast7Days(stab.data) : 0;
  const c = stored.status === "ok" ? systemDrive(stored.data.drives) : undefined;
  const low = c ? freeRatio(c) < LOW_DISK_RATIO : false;
  const gpu = hw.status === "ok" ? primaryGpu(hw.data) : undefined;
  const extra = hw.status === "ok" ? realGpus(hw.data).length - 1 : 0;
  const drv = data.check_driver_updates;
  const driver: { tone: Tone; text: string } =
    drv.status === "ok"
      ? hasDisplayDriverUpdate(drv.data)
        ? { tone: "warning", text: "Update available" }
        : { tone: "success", text: "Driver up to date" }
      : drv.status === "error"
        ? { tone: "neutral", text: "Driver not checked" }
        : { tone: "neutral", text: "Checking driver" };
  const crashResolved = findings.byId("crashes")?.state === "resolved";
  const mem = data.get_memory.status === "ok" ? data.get_memory.data : undefined;
  const memUsed = mem ? 1 - mem.availableBytes / mem.totalBytes : null;

  return (
    <section aria-label="System summary" className="grid grid-cols-5 gap-3">
      <Tile
        icon={PulseRegular}
        title="Stability"
        danger={stab.status === "ok" && n > 0}
        label="Stability: open Crash Detective"
        onOpen={() => onOpen("crash")}
        tint={stab.status === "ok" ? (n > 0 ? "danger" : "success") : undefined}
        state={tileState(stab, "stability info", () => retry("get_stability"))}
        value={plural(n, "blue screen", "blue screens")}
        sub="in the last 7 days"
        chip={
          n > 0 ? (
            <Badge tone="danger">Needs attention</Badge>
          ) : crashResolved ? (
            <Badge tone="success">Resolved</Badge>
          ) : (
            <Badge tone="success">Stable</Badge>
          )
        }
      />
      <Tile
        icon={HardDriveRegular}
        title="Storage"
        label="Storage: open Storage Cleaner"
        onOpen={() => onOpen("storage")}
        tint={c ? (low ? "warning" : "success") : undefined}
        visual={
          c && (
            <Ring value={1 - freeRatio(c)} size={34} stroke={3} tone={low ? "warning" : "success"} label="System drive used">
              <span className="text-[0.5625rem] leading-none font-semibold tracking-tighter">{Math.round((1 - freeRatio(c)) * 100)}%</span>
            </Ring>
          )
        }
        state={tileState(stored, "storage info", () => retry("get_storage"))}
        value={c ? `${formatGB(c.freeBytes)} free` : "No system drive"}
        sub={c ? `of ${formatGB(c.totalBytes)} (${c.letter})` : ""}
        chip={c && (low ? <Badge tone="warning">Low space</Badge> : <Badge tone="success">Enough space</Badge>)}
      />
      <Tile
        icon={RamRegular}
        title="Memory"
        label="Memory: open Memory"
        onOpen={() => onOpen("memory")}
        tint={hw.status === "ok" && needsRamUpgradeTip(hw.data) ? "warning" : undefined}
        visual={
          memUsed !== null && (
            <Ring value={memUsed} size={34} stroke={3} tone="accent" label="Memory in use">
              <span className="text-[0.5625rem] leading-none font-semibold tracking-tighter">{Math.round(memUsed * 100)}%</span>
            </Ring>
          )
        }
        state={tileState(hw, "hardware info", () => retry("get_hardware"))}
        value={hw.status === "ok" ? formatRam(hw.data.ramBytes) : ""}
        sub={hw.status === "ok" ? `${hw.data.ramSticks > 0 ? `${plural(hw.data.ramSticks, "stick", "sticks")}, ` : ""}${channelLabel(hw.data)}` : ""}
        chip={
          hw.status === "ok" &&
          (needsRamUpgradeTip(hw.data) ? (
            <Badge tone="warning">
              {hw.data.ramSlots > hw.data.ramSticks ? `${plural(hw.data.ramSlots - hw.data.ramSticks, "slot", "slots")} free` : "Single channel"}
            </Badge>
          ) : hw.data.ramSticks === 0 ? (
            <Badge tone="neutral">Not read</Badge>
          ) : (
            <Badge tone="success">OK</Badge>
          ))
        }
      />
      <Tile
        icon={DesktopRegular}
        title="Graphics"
        label={`Graphics: ${gpu?.name ?? "none"}. Open Hardware`}
        onOpen={() => onOpen("hardware", "graphics")}
        tint={drv.status === "ok" ? (hasDisplayDriverUpdate(drv.data) ? "warning" : "success") : undefined}
        visual={drv.status === "ok" && !hasDisplayDriverUpdate(drv.data) && <CheckmarkCircleFilled fontSize={22} className="text-success" aria-hidden />}
        state={tileState(hw, "hardware info", () => retry("get_hardware"))}
        value={gpu ? <span title={gpu.name}>{shortGpuName(gpu.name)}</span> : "No adapter"}
        sub={gpu ? `Driver ${gpu.driverVersion}${extra > 0 ? `, +${extra} more` : ""}` : ""}
        chip={
          gpu && (
            <>
              <Badge tone={driver.tone}>{driver.text}</Badge>
              {drv.status === "error" && (
                <button
                  onClick={() => retry("check_driver_updates")}
                  aria-label="Retry the driver update check"
                  className="relative z-[2] text-secondary font-medium text-accent hover:underline"
                >
                  Retry
                </button>
              )}
            </>
          )
        }
      />
      <Tile
        icon={PowerRegular}
        title="Startup"
        label="Startup: open Startup Manager"
        onOpen={() => onOpen("startup")}
        tint={start.status === "ok" ? (enabledStartup(start.data) > 6 ? "warning" : "success") : undefined}
        visual={start.status === "ok" && enabledStartup(start.data) <= 6 && <LeafOneRegular fontSize={22} className="text-success" aria-hidden />}
        state={tileState(start, "startup apps", () => retry("get_startup"))}
        value={start.status === "ok" ? plural(enabledStartup(start.data), "app", "apps") : ""}
        sub={start.status === "ok" ? `on at startup, ${start.data.length} listed` : ""}
        chip={start.status === "ok" && (enabledStartup(start.data) > 6 ? <Badge tone="warning">Many apps</Badge> : <Badge tone="success">Light</Badge>)}
      />
    </section>
  );
}
