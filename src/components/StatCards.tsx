import type { ReactNode } from "react";
import {
  ArrowRightRegular,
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
}: {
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
    <Card className="group relative flex h-36 flex-col gap-1 p-4 text-left transition-colors hover:border-strong">
      <button onClick={onOpen} aria-label={label} className="absolute inset-0 z-[1] rounded-[16px]" />
      <div className="flex items-center gap-2.5">
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-[10px]", danger ? "bg-danger-soft text-danger" : "bg-tile text-tile-ink")}>
          <Icon fontSize={20} aria-hidden />
        </span>
        <h3 className="truncate text-card font-semibold">{title}</h3>
        <ArrowRightRegular
          fontSize={16}
          aria-hidden
          className="ml-auto text-muted opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
        />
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
          <div className="mt-1 shrink-0 truncate text-metric font-semibold tracking-tight">{value}</div>
          <div className="shrink-0 truncate text-secondary text-muted">{sub}</div>
          <div className="mt-auto flex h-6 items-center gap-2">{chip}</div>
        </>
      )}
    </Card>
  );
}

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

  return (
    <section aria-label="System summary" className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-4">
      <Tile
        icon={PulseRegular}
        title="Stability"
        danger={stab.status === "ok" && n > 0}
        label="Stability: open Crash Detective"
        onOpen={() => onOpen("crash")}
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
        state={tileState(start, "startup apps", () => retry("get_startup"))}
        value={start.status === "ok" ? plural(enabledStartup(start.data), "app", "apps") : ""}
        sub={start.status === "ok" ? `on at startup, ${start.data.length} listed` : ""}
        chip={start.status === "ok" && (enabledStartup(start.data) > 6 ? <Badge tone="warning">Many apps</Badge> : <Badge tone="success">Light</Badge>)}
      />
    </section>
  );
}
