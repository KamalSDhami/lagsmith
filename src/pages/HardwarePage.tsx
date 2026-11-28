import { useState, type ReactNode } from "react";
import {
  ArrowClockwiseRegular,
  ArrowDownloadRegular,
  Battery10Regular,
  BroomRegular,
  CalendarRegular,
  CheckmarkCircleFilled,
  ChevronRightRegular,
  CopyRegular,
  DesktopRegular,
  DeveloperBoardRegular,
  DocumentTextRegular,
  FlashRegular,
  HardDriveRegular,
  HeartRegular,
  InfoRegular,
  PulseRegular,
  RamRegular,
  StackRegular,
  WarningFilled,
  type FluentIcon,
} from "@fluentui/react-icons";
import { useSys, value } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Button } from "../components/ui/button";
import { useNav } from "../lib/navContext";
import { Card } from "../components/ui/card";
import { Skeleton } from "../components/ui/skeleton";
import { Badge } from "../components/ui/badge";
import { Bar, IconTile, Ring, Sparkline, usePerf } from "../components/ui/viz";
import { cn } from "../lib/cn";
import laptop from "../assets/art/laptop-ui.webp";
import {
  LOW_DISK_RATIO,
  WORN_BATTERY,
  batteryHealth,
  blueScreensLast7Days,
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

/** "Intel(R) Core(TM) i7-8650U CPU @ 1.90GHz" -> "Intel Core i7-8650U". */
function shortCpu(name: string) {
  return name
    .replace(/\((R|TM)\)/gi, "")
    .replace(/\s+CPU\b.*$/i, "")
    .replace(/\s+@.*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}
const baseClock = (name: string) => /@\s*([\d.]+)\s*GHz/i.exec(name)?.[1];

/** v3 tile: icon + title + info hint, then content. Equal height in its row. */
function Tile({ icon, title, hint, aside, children, focusId, className }: { icon: FluentIcon; title: string; hint?: string; aside?: ReactNode; children: ReactNode; focusId?: string; className?: string }) {
  return (
    <Card className={cn("flex flex-col p-5", className)} data-focus-id={focusId}>
      <div className="flex items-center gap-2.5">
        <IconTile icon={icon} size="sm" className="border-0 bg-transparent" />
        <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
        <span className="ml-auto flex items-center gap-2 text-caption text-muted">
          {aside}
          {hint && (
            <span title={hint} aria-label={hint} role="img" className="grid place-items-center">
              <InfoRegular fontSize={18} aria-hidden />
            </span>
          )}
        </span>
      </div>
      <div className="mt-3 flex min-h-0 flex-1 flex-col">{children}</div>
    </Card>
  );
}

function Loading() {
  return (
    <div aria-hidden className="space-y-2">
      <Skeleton className="h-6 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  );
}

function Check({ ok, children }: { ok: boolean | null; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5">
      {ok === null ? (
        <span className="size-5 shrink-0 rounded-full border border-line" aria-hidden />
      ) : ok ? (
        <CheckmarkCircleFilled fontSize={20} className="shrink-0 text-success" aria-hidden />
      ) : (
        <WarningFilled fontSize={20} className="shrink-0 text-warning" aria-hidden />
      )}
      <span className="sr-only">{ok === null ? "Not checked: " : ok ? "OK: " : "Attention: "}</span>
      {children}
    </li>
  );
}

function LinkRow({ icon: Icon, children, onClick, disabled }: { icon: FluentIcon; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="group flex h-12 items-center gap-3 rounded-[12px] border border-line bg-raised px-4 text-left text-body font-medium transition-colors hover:border-strong hover:bg-hover disabled:opacity-50"
    >
      <Icon fontSize={20} className="shrink-0 text-accent" aria-hidden />
      <span className="flex-1 truncate">{children}</span>
      <ChevronRightRegular fontSize={16} className="text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
    </button>
  );
}

export function HardwarePage() {
  const { data, load } = useSys();
  const { go } = useNav();
  const perf = usePerf();
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const hw = data.get_hardware;
  const h = value(hw);
  const sys = value(data.get_system);
  const st = data.get_storage;
  const drives = st.status === "ok" ? st.data.drives : [];
  const mem = value(data.get_memory);
  const stab = value(data.get_stability);
  const gpu = h ? primaryGpu(h) : undefined;
  const p = sys?.power;
  const drivers = data.check_driver_updates;
  const prefs = value(data.get_gpu_preferences);
  const gpuPrefWarn = !!h && hasDualGpu(h) && !!prefs?.some((x) => x.preference === "power_saving");
  const c = systemDrive(drives);
  const health = p ? batteryHealth(p) : null;
  const showBattery = !(data.get_system.status === "ok" && p && !p.hasBattery && health === null);
  const driverUpdate = drivers.status === "ok" ? hasDisplayDriverUpdate(drivers.data) : null;

  const checks: { ok: boolean | null; text: string }[] = [
    {
      ok: driverUpdate === null ? null : !driverUpdate,
      text: drivers.status === "ok" ? (driverUpdate ? "Graphics driver update available" : "Drivers up to date") : drivers.status === "error" ? "Driver check failed" : "Checking drivers",
    },
    {
      ok: stab ? blueScreensLast7Days(stab) === 0 : null,
      text: stab ? (blueScreensLast7Days(stab) === 0 ? "No blue screens in 7 days" : `${plural(blueScreensLast7Days(stab), "blue screen", "blue screens")} in 7 days`) : "Reading crash history",
    },
    { ok: c ? freeRatio(c) >= LOW_DISK_RATIO : null, text: c ? (freeRatio(c) >= LOW_DISK_RATIO ? `Enough free space on ${c.letter}` : `${c.letter} is almost full`) : "Reading drives" },
    ...(h && needsRamUpgradeTip(h) ? [{ ok: false, text: `Add a matching ${formatRam(h.ramBytes)} stick for dual channel` }] : []),
    ...(health !== null ? [{ ok: health >= WORN_BATTERY, text: health >= WORN_BATTERY ? "Battery healthy" : `Battery worn (${Math.round(health * 100)}% of design)` }] : []),
  ];
  const known = checks.filter((x) => x.ok !== null);
  const allOk = known.length > 0 && known.every((x) => x.ok);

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
  const refresh = () => {
    for (const cmd of ["get_hardware", "get_system", "get_storage", "get_memory"] as const) load(cmd);
  };

  const used = mem ? 1 - mem.availableBytes / mem.totalBytes : null;
  const ghz = h ? baseClock(h.cpu) : undefined;

  return (
    <Page
      title="Hardware"
      subtitle="Your system details, health and performance at a glance."
      aside={
        <>
          <Button variant="outline" onClick={copy} disabled={!h}>
            <CopyRegular fontSize={18} aria-hidden />
            <span aria-live="polite">{copied === "ok" ? "Copied" : copied === "fail" ? "Couldn't copy" : "Copy system info"}</span>
          </Button>
          <Button onClick={refresh}>
            <ArrowClockwiseRegular fontSize={18} aria-hidden />
            Refresh
          </Button>
        </>
      }
    >
      {/* Hero: this PC */}
      <Card className="relative flex min-h-[172px] items-stretch overflow-hidden">
        <img src={laptop} alt="" aria-hidden className="pointer-events-none absolute top-1/2 left-1 w-[330px] max-w-none -translate-y-1/2 drop-shadow-[0_12px_30px_rgba(245,140,40,0.22)] select-none" />
        <div className="relative ml-[330px] flex min-w-0 flex-1 flex-col justify-center gap-4 py-5 pr-6">
          {hw.status === "error" ? (
            <p role="alert" className="text-body text-muted">
              Couldn't read hardware info.{" "}
              <button onClick={() => load("get_hardware")} className="font-medium text-accent hover:underline">
                Try again
              </button>
            </p>
          ) : !h ? (
            <Loading />
          ) : (
            <>
              <div className="min-w-0">
                <p className="truncate text-[1.75rem] leading-9 font-semibold tracking-tight" title={h.device}>
                  {h.device}
                </p>
                <p className="mt-0.5 flex items-center gap-2 truncate text-[0.9375rem] text-muted" title={h.os}>
                  <WindowsGlyph />
                  {h.os.replace(/^Microsoft\s+/i, "")}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div className="flex min-w-0 items-center gap-3">
                  <DeveloperBoardRegular fontSize={28} className="shrink-0 text-muted" aria-hidden />
                  <div className="min-w-0">
                    <p className="truncate text-body font-semibold" title={h.cpu}>
                      {shortCpu(h.cpu)}
                    </p>
                    <p className="truncate text-secondary text-muted">
                      {plural(h.cpuCores, "core", "cores")}, {plural(h.cpuThreads, "thread", "threads")}
                      {ghz ? `, up to ${ghz} GHz` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex min-w-0 items-center gap-3">
                  <DeveloperBoardRegular fontSize={28} className="shrink-0 text-muted" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-body font-semibold">BIOS</p>
                    <p className="truncate text-secondary text-muted" title={h.biosVersion}>
                      {h.biosVersion || "Unknown"}
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
        <div className="relative my-5 w-px shrink-0 bg-line" aria-hidden />
        <div className="relative flex w-[340px] shrink-0 flex-col justify-center px-6 py-5">
          <div className="flex items-center gap-2.5">
            <PulseRegular fontSize={22} className="text-accent" aria-hidden />
            <h2 className="text-[1.0625rem] font-semibold">System check</h2>
            {known.length > 0 && (
              <Badge tone={allOk ? "success" : "warning"} className="ml-auto h-7 px-3 text-secondary">
                {allOk ? "Good" : "Needs attention"}
              </Badge>
            )}
          </div>
          <ul className="mt-3 space-y-2 text-secondary">
            {checks.map((x) => (
              <Check key={x.text} ok={x.ok}>
                {x.text}
              </Check>
            ))}
          </ul>
        </div>
      </Card>

      {/* Four tiles */}
      <div className="grid grid-cols-4 gap-4">
        <Tile icon={DeveloperBoardRegular} title="CPU" hint="Live load, sampled every 2 seconds">
          {!h ? (
            <Loading />
          ) : (
            <>
              <p className="truncate text-[1.125rem] font-semibold" title={h.cpu}>
                {shortCpu(h.cpu)}
              </p>
              <div className="mt-2 flex items-end gap-3">
                <Sparkline values={perf.history.map((x) => x.cpu)} className="flex-1" height={36} />
                <span className="tnum text-[1.0625rem] font-semibold">{perf.now ? `${perf.now.cpu}%` : "--"}</span>
              </div>
              <p className="mt-auto pt-2 text-secondary text-muted">
                {plural(h.cpuCores, "core", "cores")}, {plural(h.cpuThreads, "thread", "threads")}
                {ghz && <span className="block">{ghz} GHz (base)</span>}
              </p>
            </>
          )}
        </Tile>

        <Tile icon={DesktopRegular} title="Graphics" hint="Driver status is checked via Windows Update" focusId="graphics">
          {!h ? (
            <Loading />
          ) : !gpu ? (
            <p className="text-body text-muted">No graphics adapter found</p>
          ) : (
            <>
              <p className="truncate text-[1.125rem] font-semibold" title={gpu.name}>
                {shortGpuName(gpu.name)}
              </p>
              {perf.now?.gpu !== null && perf.now?.gpu !== undefined ? (
                <div className="mt-2 flex items-end gap-3">
                  <Sparkline values={perf.history.map((x) => x.gpu ?? 0)} tone="data" className="flex-1" height={36} />
                  <span className="tnum text-[1.0625rem] font-semibold">{perf.now.gpu}%</span>
                </div>
              ) : (
                <div className="h-11" />
              )}
              <div className="mt-auto space-y-1 pt-2 text-secondary text-muted">
                <p className="flex items-center justify-between gap-2">
                  <span className="truncate">Driver {gpu.driverVersion}</span>
                  {drivers.status === "ok" ? (
                    <span title="Checked via Windows Update" data-source="windows-update">
                      <Badge tone={driverUpdate ? "warning" : "success"}>{driverUpdate ? "Update available" : "Up to date"}</Badge>
                    </span>
                  ) : (
                    <Badge tone="neutral">{drivers.status === "error" ? "Not checked" : "Checking"}</Badge>
                  )}
                </p>
                <p>Video memory: {gpu.dedicatedBytes > 0 ? formatGB(gpu.dedicatedBytes) : "shared with RAM"}</p>
                {realGpus(h).length > 1 && (
                  <ul aria-label="Graphics adapters" className="mt-1 space-y-0.5 border-t border-line pt-1.5">
                    {realGpus(h).map((g) => (
                      <li key={g.name} className="flex justify-between gap-2">
                        <span className="truncate" title={g.name}>
                          {shortGpuName(g.name)}
                        </span>
                        <span className="shrink-0">{g.kind === "dedicated" ? "Games" : g.kind === "integrated" ? "Display" : "Software"}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {gpuPrefWarn && (
                  <button onClick={() => go("gaming", "gpu-pref", "hardware")} className="font-medium text-accent hover:underline">
                    Set GPU preference
                  </button>
                )}
              </div>
            </>
          )}
        </Tile>

        <Tile icon={RamRegular} title="Memory" hint="Installed memory and current use" focusId="ram-tip">
          {!h ? (
            <Loading />
          ) : (
            <>
              <p className="text-[1.125rem] font-semibold">
                {formatRam(h.ramBytes)}
                {h.ramSpeedMhz > 0 && <span className="text-body font-normal text-muted"> {h.ramSpeedMhz} MHz</span>}
              </p>
              <div className="mt-2 flex items-center gap-4">
                {used !== null ? (
                  <Ring value={used} size={68} stroke={7} label="Memory in use" tone={used > 0.85 ? "warning" : "accent"}>
                    <span className="text-[1.0625rem] font-semibold">{Math.round(used * 100)}%</span>
                  </Ring>
                ) : (
                  <Skeleton className="size-[68px] rounded-full" />
                )}
                <dl className="min-w-0 flex-1 space-y-1.5 text-secondary">
                  <div className="flex justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-muted">
                      <span className="size-2 rounded-full bg-accent" aria-hidden />
                      In use
                    </dt>
                    <dd className="tnum font-medium">{mem ? formatGB(mem.totalBytes - mem.availableBytes) : "--"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-muted">
                      <span className="size-2 rounded-full bg-strong" aria-hidden />
                      Available
                    </dt>
                    <dd className="tnum font-medium">{mem ? formatGB(mem.availableBytes) : "--"}</dd>
                  </div>
                </dl>
              </div>
              <div className="mt-auto space-y-0.5 pt-2 text-secondary text-muted">
                <p>
                  {`${h.ramSticks > 0 ? `${h.ramSticks} of ${h.ramSlots} slots, ` : ""}${channelLabel(h)}`}
                  {sys?.pageFile ? <span className="tnum">{` · Page file ${formatGB(sys.pageFile.allocatedBytes)}`}</span> : null}
                </p>
                {h.ramSticks === 0 && <p className="text-caption">Lagsmith couldn't read how many memory sticks are installed.</p>}
              </div>
            </>
          )}
        </Tile>

        <Tile icon={HardDriveRegular} title="Storage" aside={drives.length > 0 && plural(drives.length, "drive", "drives")} focusId="storage-tile">
          {st.status !== "ok" ? (
            <Loading />
          ) : !c ? (
            <p className="text-body text-muted">No drives found</p>
          ) : (
            <>
              <p className="text-[1.125rem] font-semibold">
                {formatGB(c.freeBytes)} free <span className="text-body font-normal text-muted">of {formatGB(c.totalBytes)} ({c.letter})</span>
              </p>
              <ul className="mt-3 space-y-3">
                {drives.map((d) => {
                  const u = d.totalBytes > 0 ? 1 - d.freeBytes / d.totalBytes : 0;
                  return (
                    <li key={d.letter}>
                      <div className="flex justify-between text-secondary">
                        <span className="text-muted">
                          {d.letter} {formatGB(d.totalBytes - d.freeBytes)} of {formatGB(d.totalBytes)}
                        </span>
                        <span className="tnum font-medium">{Math.round(u * 100)}%</span>
                      </div>
                      <Bar value={u} tone={u > 0.85 ? "warning" : "data"} className="mt-1.5" label={`${d.letter} used space`} />
                    </li>
                  );
                })}
              </ul>
              {c && freeRatio(c) < LOW_DISK_RATIO && (
                <button onClick={() => go("storage", "c-drive", "hardware")} className="mt-auto self-start pt-3 text-secondary font-medium text-accent hover:underline">
                  Free up space
                </button>
              )}
            </>
          )}
        </Tile>
      </div>

      {/* Battery + more details */}
      <div className={cn("grid gap-4", showBattery ? "grid-cols-[1.2fr_1fr]" : "grid-cols-1")}>
        {showBattery && (
          <Card className="flex p-5" data-focus-id="battery">
            <div className="flex w-[42%] min-w-0 flex-col pr-6">
              <div className="flex items-center gap-2.5">
                <IconTile icon={Battery10Regular} size="sm" className="border-0 bg-transparent" />
                <h2 className="text-[1.0625rem] font-semibold">Battery</h2>
              </div>
              {!p ? (
                <div className="mt-4">
                  <Loading />
                </div>
              ) : (
                <>
                  <p className={cn("tnum mt-4 font-semibold tracking-tight", p.batteryPercent !== null ? "text-[2.75rem] leading-none" : "text-metric")}>
                    {p.batteryPercent !== null ? `${p.batteryPercent}%` : "Charge not reported"}
                  </p>
                  <p className="mt-2 text-body text-muted">
                    {p.onBattery ? "On battery" : "Plugged in"}, {p.plan} plan
                  </p>
                  {p.batteryPercent !== null && <Bar value={p.batteryPercent / 100} tone="accent" className="mt-auto" label="Battery charge" />}
                </>
              )}
            </div>
            <div className="w-px shrink-0 bg-line" aria-hidden />
            <dl className="flex flex-1 flex-col justify-center gap-3 pl-6 text-body">
              {(
                [
                  [CalendarRegular, "Design capacity", p?.batteryDesignWh != null ? `${p.batteryDesignWh} Wh` : "Not reported"],
                  [FlashRegular, "Full charge capacity", p?.batteryFullWh != null ? `${p.batteryFullWh} Wh` : "Not reported"],
                  [ArrowClockwiseRegular, "Cycle count", p?.cycleCount ? String(p.cycleCount) : "Not reported"],
                ] as const
              ).map(([Icon, k, v]) => (
                <div key={k} className="flex items-center gap-3">
                  <Icon fontSize={18} className="text-muted" aria-hidden />
                  <dt className="flex-1 text-muted">{k}</dt>
                  <dd className="tnum font-medium">{v}</dd>
                </div>
              ))}
              <div className="flex items-center gap-3">
                <HeartRegular fontSize={18} className="text-muted" aria-hidden />
                <dt className="flex-1 text-muted">Health</dt>
                <dd>
                  {health !== null ? (
                    <Badge tone={health < WORN_BATTERY ? "warning" : "success"}>{Math.round(health * 100)}%</Badge>
                  ) : (
                    <span className="text-muted">Not reported</span>
                  )}
                </dd>
              </div>
            </dl>
          </Card>
        )}
        <Card className="p-5">
          <div className="flex items-center gap-2.5">
            <IconTile icon={StackRegular} size="sm" className="border-0 bg-transparent" />
            <h2 className="text-[1.0625rem] font-semibold">More details</h2>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <LinkRow icon={RamRegular} onClick={() => go("memory", undefined, "hardware")}>
              Memory details
            </LinkRow>
            <LinkRow icon={BroomRegular} onClick={() => go("storage", undefined, "hardware")}>
              Storage cleaner
            </LinkRow>
            <LinkRow icon={ArrowDownloadRegular} onClick={() => load("check_driver_updates")} disabled={drivers.status === "loading"}>
              {drivers.status === "loading" ? "Checking drivers…" : "Check driver update"}
            </LinkRow>
            <LinkRow icon={DocumentTextRegular} onClick={copy} disabled={!h}>
              Copy system report
            </LinkRow>
          </div>
        </Card>
      </div>
    </Page>
  );
}

/** Four-pane window mark (generic, drawn from squares, not a vendor logo file). */
function WindowsGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden>
      <rect x="1" y="1" width="6.5" height="6.5" rx="0.6" fill="#4cc2ff" />
      <rect x="8.5" y="1" width="6.5" height="6.5" rx="0.6" fill="#4cc2ff" />
      <rect x="1" y="8.5" width="6.5" height="6.5" rx="0.6" fill="#4cc2ff" />
      <rect x="8.5" y="8.5" width="6.5" height="6.5" rx="0.6" fill="#4cc2ff" />
    </svg>
  );
}
