import { useState, type ReactNode } from "react";
import {
  ArrowRightRegular,
  Battery10Regular,
  CopyRegular,
  DesktopRegular,
  DeveloperBoardRegular,
  HardDriveRegular,
  RamRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import type { DiskUsage, Gpu } from "../types";
import { useSys, value, type Cmd } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Button } from "../components/ui/button";
import { useNav } from "../lib/navContext";
import { Card } from "../components/ui/card";
import { Progress } from "../components/ui/progress";
import { Skeleton } from "../components/ui/skeleton";
import { Badge } from "../components/ui/badge";
import { cn } from "../lib/cn";
import {
  LOW_DISK_RATIO,
  WORN_BATTERY,
  batteryHealth,
  channelLabel,
  freeRatio,
  hasDisplayDriverUpdate,
  hasDualGpu,
  needsRamUpgradeTip,
  primaryGpu,
  realGpus,
  systemDrive,
} from "../lib/derive";
import { formatGB, formatRam, plural, shortGpuName } from "../lib/format";

/** Same slots in every tile (spec E1): head, value, sub, visual, footer. A slot may hold a quiet "no data" line. */
function Tile({
  icon: Icon,
  title,
  focusId,
  load,
  what,
  cmd,
  value: big,
  bigTitle,
  sub,
  visual,
  footer,
  className,
}: {
  className?: string;
  icon: FluentIcon;
  title: string;
  focusId?: string;
  load: { status: string };
  what: string;
  cmd: Cmd;
  value?: ReactNode;
  bigTitle?: string;
  sub?: ReactNode;
  visual?: ReactNode;
  footer?: ReactNode;
}) {
  const { load: reload } = useSys();
  return (
    <Card className={cn("flex flex-col p-5", className)} data-focus-id={focusId}>
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-[10px] bg-tile text-tile-ink">
          <Icon fontSize={20} aria-hidden />
        </span>
        <h2 className="text-card font-semibold">{title}</h2>
      </div>
      {load.status === "error" ? (
        <div className="mt-3 text-body" role="alert">
          <p className="text-muted">Couldn't read {what}</p>
          <button onClick={() => reload(cmd)} className="font-medium text-accent hover:underline">
            Try again
          </button>
        </div>
      ) : load.status === "ok" ? (
        <>
          {big !== undefined && (
            <div title={bigTitle} className="mt-4 truncate text-metric font-semibold tracking-tight">
              {big}
            </div>
          )}
          {sub !== undefined && <div className="mt-1 text-body text-muted">{sub}</div>}
          {visual && <div className={big !== undefined ? "mt-4" : "mt-4"}>{visual}</div>}
          {footer && <div className="mt-auto flex items-center gap-2 pt-5">{footer}</div>}
        </>
      ) : (
        <div aria-hidden className="mt-3">
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="mt-2 h-4 w-1/2" />
        </div>
      )}
    </Card>
  );
}

function gpuRole(g: Gpu) {
  return g.kind === "dedicated" ? "Used by games" : g.kind === "integrated" ? "Used for the display" : "Software renderer";
}

/** "Intel(R) Core(TM) i7-8650U CPU @ 1.90GHz" -> "Intel Core i7-8650U". */
function shortCpu(name: string) {
  return name
    .replace(/\((R|TM)\)/gi, "")
    .replace(/\s+CPU\b.*$/i, "")
    .replace(/\s+@.*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cpuSub(name: string, cores: number, threads: number) {
  const ghz = /@\s*([\d.]+\s*GHz)/i.exec(name)?.[1];
  return `${plural(cores, "core", "cores")}, ${plural(threads, "thread", "threads")}${ghz ? `, ${ghz} base` : ""}`;
}

const SEGMENTS: { key: keyof DiskUsage; label: string; cls: string }[] = [
  { key: "programs", label: "Programs", cls: "bg-data-1" },
  { key: "wslDisks", label: "WSL disks", cls: "bg-data-2" },
  { key: "appData", label: "App data", cls: "bg-data-3" },
  { key: "userFolders", label: "Your folders", cls: "bg-data-4" },
];

function MiniBreakdown({ u }: { u: DiskUsage }) {
  const parts = SEGMENTS.map((s) => ({ ...s, bytes: u[s.key].reduce((n, i) => n + i.bytes, 0) }));
  const total = parts.reduce((n, p) => n + p.bytes, 0);
  if (total <= 0) return null;
  const big = [...parts].sort((a, b) => b.bytes - a.bytes)[0];
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-subtle" role="img" aria-label="What fills the system drive">
        {parts.map((p) => (
          <div key={p.key} className={p.cls} style={{ width: `${(p.bytes / total) * 100}%` }} />
        ))}
      </div>
      <p className="mt-1 text-caption text-muted">
        Biggest: {big.label}, {formatGB(big.bytes)}
      </p>
    </div>
  );
}

/** Label over value, for spec sheets. Values truncate with the full text on hover. */
function Facts({ items, cols = 2 }: { items: { label: string; value: ReactNode; title?: string; sub?: ReactNode }[]; cols?: 1 | 2 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4", cols === 2 ? "grid-cols-2" : "grid-cols-1")}>
      {items.map((f) => (
        <div key={f.label} className="min-w-0">
          <dt className="text-caption font-medium text-muted">{f.label}</dt>
          <dd title={f.title} className="mt-0.5 truncate text-card font-semibold">
            {f.value}
          </dd>
          {f.sub && <dd className="truncate text-secondary text-muted">{f.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function HardwarePage() {
  const { data, load } = useSys();
  const { go } = useNav();
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const hw = data.get_hardware;
  const st = data.get_storage;
  const sy = data.get_system;
  const h = hw.status === "ok" ? hw.data : undefined;
  const drives = st.status === "ok" ? st.data.drives : [];
  const sys = sy.status === "ok" ? sy.data : undefined;
  const gpu = h ? primaryGpu(h) : undefined;
  const p = sys?.power;
  const drivers = data.check_driver_updates;
  const usage = value(data.get_disk_usage);
  const prefs = value(data.get_gpu_preferences);
  const gpuPrefWarn = !!h && hasDualGpu(h) && !!prefs?.some((x) => x.preference === "power_saving");
  const c = systemDrive(drives);
  const showBattery = !(sy.status === "ok" && p && !p.hasBattery && batteryHealth(p) === null);

  const copy = async () => {
    if (!h) return;
    const lines = [
      `Device: ${h.device}`,
      `OS: ${h.os}`,
      `CPU: ${h.cpu} (${h.cpuCores} cores, ${h.cpuThreads} threads)`,
      `RAM: ${formatRam(h.ramBytes)}${h.ramSpeedMhz > 0 ? ` ${h.ramSpeedMhz} MHz` : ""}, ${channelLabel(h)}`,
      ...realGpus(h).map((g) => `GPU: ${g.name}, driver ${g.driverVersion}`),
      `BIOS: ${h.biosVersion || "unknown"}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    window.setTimeout(() => setCopied("idle"), 2500);
  };

  return (
    <Page
      title="Hardware"
      subtitle="Your system details, read from Windows."
      aside={
        <Button variant="outline" onClick={copy} disabled={!h}>
          <CopyRegular fontSize={16} aria-hidden />
          <span aria-live="polite">{copied === "ok" ? "Copied" : copied === "fail" ? "Couldn't copy" : "Copy system info"}</span>
        </Button>
      }
    >
      <div className="grid grid-cols-3 gap-4">
        <Tile
          icon={DeveloperBoardRegular}
          title="This PC"
          className={showBattery ? "col-span-2" : "col-span-3"}
          load={hw}
          what="hardware info"
          cmd="get_hardware"
          visual={
            h && (
              <Facts
                items={[
                  { label: "Processor", value: shortCpu(h.cpu), title: h.cpu, sub: cpuSub(h.cpu, h.cpuCores, h.cpuThreads) },
                  { label: "Windows", value: h.os.replace(/^Microsoft\s+/i, ""), title: h.os },
                  { label: "Device", value: h.device, title: h.device },
                  { label: "BIOS", value: h.biosVersion || "Unknown", title: h.biosVersion },
                ]}
              />
            )
          }
        />
        {showBattery && (
          <Tile
            icon={Battery10Regular}
            title="Battery"
            focusId="battery"
            load={sy}
            what="power info"
            cmd="get_system"
            value={p && (p.batteryPercent !== null ? `${p.batteryPercent}%` : batteryHealth(p) !== null ? (p.onBattery ? "On battery" : "Plugged in") : "No data")}
            sub={
              p &&
              (batteryHealth(p) !== null || p.batteryPercent !== null
                ? `${p.onBattery ? "On battery" : "Plugged in"}, ${p.plan} plan`
                : "Battery details aren't available on this PC")
            }
            visual={
              p &&
              batteryHealth(p) !== null && (
                <div>
                  <Progress value={batteryHealth(p)!} tone={batteryHealth(p)! < WORN_BATTERY ? "warning" : "accent"} label="Battery health" />
                  <p className="mt-1 flex items-center gap-2 text-caption text-muted">
                    {p.batteryFullWh} of {p.batteryDesignWh} Wh design
                    <Badge tone={batteryHealth(p)! < WORN_BATTERY ? "warning" : "neutral"}>Health {Math.round(batteryHealth(p)! * 100)}%</Badge>
                  </p>
                </div>
              )
            }
          />
        )}
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Tile
          icon={DesktopRegular}
          title="Graphics"
          focusId="graphics"
          load={hw}
          what="hardware info"
          cmd="get_hardware"
          value={h && (gpu ? shortGpuName(gpu.name) : "No adapter")}
          bigTitle={gpu?.name}
          sub={
            h && (
              <span className="flex flex-wrap items-center gap-2">
                {gpu ? `Driver ${gpu.driverVersion}` : "No graphics adapter found"}
                {gpu &&
                  (drivers.status === "ok" ? (
                    <span title="Checked via Windows Update" data-source="windows-update">
                      <Badge tone={hasDisplayDriverUpdate(drivers.data) ? "warning" : "success"}>
                        {hasDisplayDriverUpdate(drivers.data) ? "Update available" : "Up to date"}
                      </Badge>
                    </span>
                  ) : drivers.status === "error" ? (
                    <Badge tone="neutral">Not checked</Badge>
                  ) : (
                    <Badge tone="neutral">Checking</Badge>
                  ))}
              </span>
            )
          }
          visual={
            h &&
            (() => {
              const list = realGpus(h).length ? realGpus(h) : h.gpus;
              return (
<div className="space-y-4">
                {gpu && (
                  <Facts
                    items={[
                      { label: "Video memory", value: gpu.dedicatedBytes > 0 ? formatGB(gpu.dedicatedBytes) : "Shared with RAM" },
                      { label: "Driver date", value: gpu.driverDate ? gpu.driverDate.slice(0, 10) : "Not reported" },
                    ]}
                  />
                )}
                                {list.length > 1 && (
                <ul className="divide-y divide-line border-t border-line" aria-label="Graphics adapters">
                  {list.slice(0, 2).map((g, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 py-1.5 text-secondary">
                      <span className="truncate" title={g.name}>
                        {shortGpuName(g.name)}
                      </span>
                      <span className="shrink-0 text-muted">{gpuRole(g)}</span>
                    </li>
                  ))}
                  {list.length > 2 && <li className="py-1.5 text-secondary text-muted">+{list.length - 2} more</li>}
                </ul>
                )}
                </div>
              );
            })()
          }
          footer={
            gpuPrefWarn ? (
              <Button variant="outline" size="sm" onClick={() => go("gaming", "gpu-pref", "hardware")}>
                Set GPU preference
                <ArrowRightRegular fontSize={16} aria-hidden />
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={drivers.status === "loading"}
                onClick={() => load("check_driver_updates")}
              >
                {drivers.status === "loading" ? "Checking…" : "Check driver update"}
              </Button>
            )
          }
        />
        <Tile
          icon={RamRegular}
          title="Memory"
          focusId="ram-tip"
          load={hw}
          what="hardware info"
          cmd="get_hardware"
          value={
            h && (
              <>
                {formatRam(h.ramBytes)}
                {h.ramSpeedMhz > 0 && <span className="text-body font-normal text-muted"> {h.ramSpeedMhz} MHz</span>}
              </>
            )
          }
          sub={h && `${h.ramSticks > 0 ? `${h.ramSticks} of ${h.ramSlots} slots, ` : ""}${channelLabel(h)}`}
          visual={
            h && (
              <div className="space-y-1.5 text-secondary">
                {sys?.pageFile ? (
                  <p className="tnum flex justify-between text-muted">
                    <span>Page file {formatGB(sys.pageFile.allocatedBytes)}</span>
                    <span>{formatGB(sys.pageFile.usedBytes)} in use</span>
                  </p>
                ) : (
                  <p className="text-muted">{sy.status === "ok" ? "No page file is configured." : "Reading page file…"}</p>
                )}
                <p className="text-muted">
                  {needsRamUpgradeTip(h)
                    ? `Add a matching ${formatRam(h.ramBytes)} stick for dual channel: more memory bandwidth for your integrated graphics.`
                    : h.ramSticks === 0
                      ? "Lagsmith couldn't read how many memory sticks are installed."
                      : "No memory upgrade tip for this PC."}
                </p>
              </div>
            )
          }
          footer={
            <Button variant="outline" size="sm" onClick={() => go("memory", undefined, "hardware")}>
              Memory details
              <ArrowRightRegular fontSize={16} aria-hidden />
            </Button>
          }
        />
        <Tile
          icon={HardDriveRegular}
          title="Storage"
          focusId="storage-tile"
          load={st}
          what="storage info"
          cmd="get_storage"
          value={c ? `${formatGB(c.freeBytes)} free` : "No drives"}
          sub={c ? `of ${formatGB(c.totalBytes)} on ${c.letter}` : "No drives found"}
          visual={
            drives.length > 0 && (
              <div className="space-y-2.5">
                <ul className="space-y-2">
                  {drives.map((d) => {
                    const used = d.totalBytes > 0 ? 1 - d.freeBytes / d.totalBytes : 0;
                    return (
                      <li key={d.letter}>
                        <div className="flex justify-between text-secondary">
                          <span className="font-medium">
                            {d.letter} {formatGB(d.totalBytes)}
                          </span>
                          <span className="tnum text-muted">{Math.round(used * 100)}% used</span>
                        </div>
                        <div className="mt-1">
                          <Progress value={used} tone={used > 0.85 ? "warning" : "accent"} label={`${d.letter} used space`} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {usage ? <MiniBreakdown u={usage} /> : <Skeleton className="h-2 w-full" />}
              </div>
            )
          }
          footer={
            c && freeRatio(c) < LOW_DISK_RATIO ? (
              <Button variant="outline" size="sm" onClick={() => go("storage", "c-drive", "hardware")}>
                Free up space
                <ArrowRightRegular fontSize={16} aria-hidden />
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => go("storage", undefined, "hardware")}>
                Storage Cleaner
                <ArrowRightRegular fontSize={16} aria-hidden />
              </Button>
            )
          }
        />
      </div>
    </Page>
  );
}
