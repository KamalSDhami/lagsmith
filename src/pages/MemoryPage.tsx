import { useEffect, useId, useState, type ReactNode } from "react";
import {
  ArrowRightRegular,
  ArrowSyncRegular,
  ArrowTrendingRegular,
  CheckmarkCircleRegular,
  FlashRegular,
  GaugeRegular,
  InfoRegular,
  PulseRegular,
  RamRegular,
  StackRegular,
  TopSpeedRegular,
  AppsListRegular,
} from "@fluentui/react-icons";
import type { Load } from "../lib/useSystemData";
import { useSys, value } from "../lib/useSystemData";
import type { Memory, MemoryClean, MemoryHistory } from "../types";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { Switch } from "../components/ui/switch";
import { ThresholdStepper } from "../components/ui/stepper";
import { Bar, IconTile, Ring } from "../components/ui/viz";
import { Page } from "../components/Page";
import { InlineError } from "../components/Show";
import { act, call, errorMessage } from "../lib/api";
import { channelLabel, gameSessionRunning } from "../lib/derive";
import { formatGB, formatRam } from "../lib/format";
import { useSettings } from "../lib/settings";
import { waitingLabel } from "../lib/adminLabels";
import { cn } from "../lib/cn";

const TOP_N = 5;

/** Card head: icon, title, optional text next to the title and an aside on the right. */
function Head({ icon: Icon, title, note, aside, id }: { icon: typeof RamRegular; title: string; note?: string; aside?: ReactNode; id?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon fontSize={22} className="shrink-0 text-accent" aria-hidden />
      <h2 id={id} className="text-[1.0625rem] font-semibold">
        {title}
        {note && <span className="ml-1.5 text-body font-normal text-muted">{note}</span>}
      </h2>
      {aside && <span className="ml-auto">{aside}</span>}
    </div>
  );
}

function Summary({ m }: { m: Memory }) {
  const { data } = useSys();
  const h = value(data.get_hardware);
  const used = Math.max(0, m.totalBytes - m.availableBytes);
  const usedRatio = m.totalBytes > 0 ? used / m.totalBytes : 0;
  const usedPct = Math.round(usedRatio * 100);
  const commitRatio = m.commitLimitBytes > 0 ? m.commitBytes / m.commitLimitBytes : 0;
  const stats = [
    { icon: RamRegular, tone: "data", k: "Total RAM", v: formatGB(m.totalBytes) },
    { icon: PulseRegular, tone: "warning", k: "In use", v: formatGB(used) },
    { icon: CheckmarkCircleRegular, tone: "success", k: "Available", v: formatGB(m.availableBytes) },
  ] as const;
  return (
    <Card className="flex items-stretch p-5">
      <div className="flex min-w-0 flex-1 items-center gap-8">
        <Ring value={usedRatio} size={150} stroke={14} tone={usedRatio > 0.9 ? "warning" : "accent"} label="Memory in use">
          <span className="block text-center">
            <span className="block text-[2rem] leading-9 font-semibold">{usedPct}%</span>
            <span className="block text-secondary text-muted">In use</span>
          </span>
        </Ring>
        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-3 gap-4">
            {stats.map((s) => (
              <div key={s.k} className="flex min-w-0 items-center gap-3">
                <IconTile icon={s.icon} tone={s.tone} size="md" />
                <div className="min-w-0">
                  <p className="tnum text-[1.375rem] leading-7 font-semibold whitespace-nowrap">{s.v}</p>
                  <p className="text-secondary text-muted">{s.k}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <div className="flex items-baseline gap-2 text-body">
              <span className="font-semibold">Commit charge</span>
              <span className="tnum text-secondary text-muted">
                {formatGB(m.commitBytes)} of {formatGB(m.commitLimitBytes)} limit
              </span>
              <span
                title="Memory that programs reserved, backed by RAM plus the page file. Near the limit, apps can fail to start."
                role="img"
                aria-label="Commit charge is memory that programs reserved, backed by RAM plus the page file. Near the limit, apps can fail to start."
                className="self-center text-muted"
              >
                <InfoRegular fontSize={16} aria-hidden />
              </span>
              <span className="tnum ml-auto font-medium">{Math.round(commitRatio * 100)}%</span>
            </div>
            <Bar value={commitRatio} tone={commitRatio > 0.9 ? "warning" : "data"} className="mt-2" label="Commit charge" />
          </div>
        </div>
      </div>
      {h && (
        <>
          <div className="mx-6 w-px shrink-0 bg-line max-[1000px]:hidden" aria-hidden />
          <div className="flex w-[17rem] shrink-0 items-center gap-4 max-[1000px]:hidden" aria-label="Installed memory">
            <IconTile icon={RamRegular} size="lg" className="size-16 shrink-0 rounded-[14px] bg-raised [&_svg]:size-9" />
            <div className="min-w-0">
              <p className="text-[1.375rem] leading-7 font-semibold">{formatRam(h.ramBytes)}</p>
              {h.ramSpeedMhz > 0 && (
                <p className="mt-1 flex items-center gap-2 text-secondary text-muted">
                  <TopSpeedRegular fontSize={16} aria-hidden />
                  <span className="tnum">{h.ramSpeedMhz} MHz</span>
                </p>
              )}
              <p className="mt-1 flex items-center gap-2 text-secondary text-muted">
                <StackRegular fontSize={16} aria-hidden />
                <span>{h.ramSticks > 0 ? `${h.ramSticks} of ${h.ramSlots} slots (${channelLabel(h)})` : `${h.ramSlots} slots`}</span>
              </p>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

/** Used-memory chart from get_memory_history (30 s samples since the app started). */
function UsageChart({ refreshKey, totalBytes }: { refreshKey: unknown; totalBytes: number }) {
  const [hist, setHist] = useState<MemoryHistory | null | "error">(null);
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId();

  useEffect(() => {
    let alive = true;
    const pull = () =>
      call("get_memory_history").then(
        (r) => alive && setHist(r),
        () => alive && setHist((p) => p ?? "error"),
      );
    void pull();
    const t = window.setInterval(() => !document.hidden && void pull(), 30_000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [refreshKey]);

  const samples = hist && hist !== "error" ? hist.samples : [];
  const n = samples.length;
  const spanMin = n > 1 ? (new Date(samples[n - 1].t).getTime() - new Date(samples[0].t).getTime()) / 60_000 : 0;
  const note = spanMin >= 59 ? "(last 60 minutes)" : "(since Lagsmith opened)";
  const at = hover ?? n - 1;
  const cur = n > 0 ? samples[at] : null;
  const xOf = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 100);
  const pts = samples.map((s, i) => `${xOf(i).toFixed(2)},${(100 - Math.min(100, Math.max(0, s.usedPercent))).toFixed(2)}`);
  const ticks = n > 1 ? [0, 1, 2, 3, 4, 5, 6].map((k) => Math.round((k * (n - 1)) / 6)) : [];

  return (
    <Card className="p-5">
      <Head icon={ArrowTrendingRegular} title="Memory usage" note={note} />
      {hist === "error" ? (
        <p className="mt-6 text-body text-muted">Not available. Lagsmith couldn't read the memory history.</p>
      ) : n < 2 ? (
        <p className="mt-6 text-body text-muted">{hist ? "Collecting samples. One is taken every 30 seconds." : "Reading history…"}</p>
      ) : (
        <div className="mt-4 flex" role="img" aria-label={`Memory in use over time, now ${samples[n - 1].usedPercent}%`}>
          <div className="relative h-[250px] w-10 shrink-0 text-caption text-muted" aria-hidden>
            {[100, 75, 50, 25, 0].map((v) => (
              <span key={v} className="tnum absolute right-2 -translate-y-1/2" style={{ top: `${100 - v}%` }}>
                {v}%
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div
              className="relative h-[250px] cursor-crosshair"
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setHover(Math.min(n - 1, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
              }}
              onMouseLeave={() => setHover(null)}
            >
              {[0, 25, 50, 75, 100].map((v) => (
                <div key={v} className="absolute inset-x-0 border-t border-line/70" style={{ top: `${100 - v}%` }} />
              ))}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
                <defs>
                  <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="var(--color-data-1)" stopOpacity="0.5" />
                    <stop offset="1" stopColor="var(--color-data-1)" stopOpacity="0.04" />
                  </linearGradient>
                </defs>
                <polygon points={`0,100 ${pts.join(" ")} 100,100`} fill={`url(#${gid})`} />
                <polyline points={pts.join(" ")} fill="none" stroke="var(--color-data-1)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              </svg>
              {cur && (
                <>
                  <span
                    className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-data-1"
                    style={{ left: `${xOf(at)}%`, top: `${100 - cur.usedPercent}%` }}
                    aria-hidden
                  />
                  <div
                    className="pointer-events-none absolute top-0 whitespace-nowrap rounded-[10px] border border-line bg-raised px-3 py-2 text-secondary shadow-pop"
                    style={{ left: `${Math.min(88, Math.max(12, xOf(at)))}%`, transform: "translateX(-50%)" }}
                  >
                    <p className="text-muted">{hover === null || at === n - 1 ? "Now" : hhmm(cur.t)}</p>
                    <p className="tnum flex items-center gap-1.5 font-medium">
                      <span className="size-2 rounded-full bg-data-1" aria-hidden />
                      {cur.usedPercent}% ({formatGB((cur.usedPercent / 100) * totalBytes)})
                    </p>
                  </div>
                </>
              )}
            </div>
            <div className="relative mt-2 h-4 text-caption text-muted" aria-hidden>
              {ticks.map((idx, k) => (
                <span
                  key={k}
                  className="tnum absolute"
                  style={{ left: `${(k / 6) * 100}%`, transform: k === 0 ? undefined : k === 6 ? "translateX(-100%)" : "translateX(-50%)" }}
                >
                  {k === 6 ? "Now" : hhmm(samples[idx].t)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

type CleanState =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "done"; r: MemoryClean; standby: string | null }
  | { kind: "error"; message: string };

function Tools({ m, onRefresh }: { m: Memory; onRefresh: () => void }) {
  const { data, load, admin, startAdminTask } = useSys();
  const { settings, update } = useSettings();
  const [standby, setStandby] = useState(false);
  const [clean, setClean] = useState<CleanState>({ kind: "idle" });
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const paused = gameSessionRunning(value(data.get_anticheat));
  const running = clean.kind === "running" || admin.running === "purge-standby";
  const { autoClean } = settings;
  const usePct = m.totalBytes > 0 ? Math.round(((m.totalBytes - m.availableBytes) / m.totalBytes) * 100) : 0;

  const run = async () => {
    setClean({ kind: "running" });
    try {
      const r = await act("clean_memory", {});
      let standbyMsg: string | null = null;
      if (standby) {
        startAdminTask("purge-standby");
        standbyMsg = "Standby list: waiting for admin permission.";
      }
      setClean({ kind: "done", r, standby: standbyMsg });
    } catch (e) {
      setClean({ kind: "error", message: errorMessage(e) });
    } finally {
      onRefresh();
      if (data.get_history.status !== "idle") void load("get_history");
    }
  };

  const standbyResult = admin.results["purge-standby"]?.result;
  const standbyError = admin.error?.task === "purge-standby" ? admin.error.message : null;
  const waiting = waitingLabel(admin, []);

  const changeAuto = async (patch: Partial<typeof autoClean>) => {
    setSaveErr(await update({ autoClean: { ...autoClean, ...patch } }));
  };

  return (
    <Card className="p-5" aria-label="Free up memory">
      <Head icon={StackRegular} title="Memory tools" />
      <div className="mt-3 divide-y divide-line">
        <div className="py-3">
          <div className="flex items-center gap-4">
            <IconTile icon={FlashRegular} tone="accent" size="lg" />
            <div className="min-w-0 flex-1">
              <h3 className="text-card font-semibold">Clean memory</h3>
              <p className="text-secondary text-muted">Frees memory held by background apps right now.</p>
            </div>
            <Button
              variant="outline"
              onClick={run}
              disabled={running || paused || (!!waiting && admin.running !== "purge-standby")}
              aria-label={running ? "Cleaning" : standby ? "Clean memory (asks for admin)" : "Clean memory"}
              className="border-accent-line text-accent hover:bg-accent-soft"
            >
              {running ? "Cleaning…" : standby ? "Clean now (admin)" : "Clean now"}
            </Button>
          </div>
          {paused && <p className="mt-2 text-secondary text-muted">Paused while a game or anti-cheat is running</p>}
          <label className="mt-3 flex items-center gap-2 text-secondary">
            <input type="checkbox" checked={standby} onChange={(e) => setStandby(e.currentTarget.checked)} className="size-[1.125rem] accent-accent-bar" />
            Also clear the standby list (needs admin permission)
          </label>
          <p className="mt-1.5 text-caption text-muted">
            Windows refills RAM as you work, so the effect fades. Never touches game or anti-cheat processes. Each run is logged in History and can't be undone.
          </p>
          <div aria-live="polite" className="empty:hidden">
            {clean.kind === "done" && (
              <p className="mt-3 flex items-start gap-2 rounded-[10px] bg-success-soft px-3 py-2 text-body text-success" data-testid="clean-result">
                <CheckmarkCircleRegular fontSize={16} className="mt-0.5 shrink-0" aria-hidden />
                <span>
                  {clean.r.afterAvailableBytes - clean.r.beforeAvailableBytes < 0.1 * 1024 ** 3
                    ? "Not much to free: your apps are already using little extra memory."
                    : `Freed ${formatGB(clean.r.afterAvailableBytes - clean.r.beforeAvailableBytes)}. Available memory ${formatGB(clean.r.beforeAvailableBytes)} to ${formatGB(clean.r.afterAvailableBytes)}. Windows will use it again.`}
                </span>
              </p>
            )}
            {clean.kind === "error" && (
              <p role="alert" className="mt-3 rounded-[10px] bg-danger-soft px-3 py-2 text-body text-danger">
                {clean.message}
              </p>
            )}
            {clean.kind === "done" && clean.standby && admin.running === "purge-standby" && (
              <p className="mt-2 text-secondary text-muted">{admin.event?.stage ?? "Waiting for admin permission…"}</p>
            )}
            {standbyResult && admin.running === null && <p className="mt-2 text-secondary text-muted">{standbyResult.message}</p>}
            {standbyError && (
              <p role="alert" className="mt-2 text-secondary text-danger">
                {standbyError}
              </p>
            )}
          </div>
        </div>

        <div className="pt-3">
          <div className="flex items-center gap-4">
            <IconTile icon={ArrowSyncRegular} tone="muted" size="lg" />
            <div className="min-w-0 flex-1">
              <h3 className="text-card font-semibold">Auto-clean</h3>
              <p className="text-secondary text-muted">Clean when memory usage is high.</p>
            </div>
            <Switch label="Auto-clean memory" checked={autoClean.enabled} onChange={(enabled) => void changeAuto({ enabled })} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-body font-medium">Clean when usage passes</span>
            <ThresholdStepper
              value={autoClean.thresholdPercent}
              disabled={!autoClean.enabled}
              onChange={(thresholdPercent) => void changeAuto({ thresholdPercent })}
            />
          </div>
          <p className="tnum mt-2 text-secondary text-muted" data-testid="auto-status">
            {!autoClean.enabled
              ? `Now ${usePct}%. Turn on to set a level.`
              : paused
                ? "Paused while a game or anti-cheat is running."
                : `Now ${usePct}%. Cleans above ${autoClean.thresholdPercent}%.`}
          </p>
          <p className="mt-1 text-caption text-muted">
            Off by default. Cleans once, then waits until use drops 10 points. No timer. Only runs while Lagsmith is open and never clears the standby list.
          </p>
          {saveErr && (
            <p role="alert" className="mt-2 text-secondary text-danger">
              {saveErr}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

function Breakdown({ m }: { m: Memory }) {
  const b = m.breakdown;
  const rows = b
    ? [
        { label: "Apps and processes", bytes: b.appsBytes, color: "var(--color-data-1)" },
        { label: "System (Windows)", bytes: b.systemBytes, color: "var(--color-data-2)" },
        { label: "Standby (cache)", bytes: b.standbyBytes, color: "var(--color-accent)" },
        { label: "Free", bytes: b.freeBytes, color: "var(--color-strong)" },
      ]
    : [];
  const sum = rows.reduce((n, r) => n + r.bytes, 0);
  return (
    <Card className="p-5">
      <Head icon={GaugeRegular} title="Memory breakdown" />
      {!b || sum <= 0 ? (
        <p className="mt-4 text-body text-muted">Not available. Windows didn't report the memory counters.</p>
      ) : (
        <>
          <div className="mt-4 flex h-6 overflow-hidden rounded-[8px] bg-raised" role="img" aria-label="Memory breakdown">
            {rows.map((r) => (
              <div key={r.label} style={{ width: `${(r.bytes / sum) * 100}%`, background: r.color }} />
            ))}
          </div>
          <ul className="mt-4 space-y-2.5" aria-label="Memory breakdown legend">
            {rows.map((r) => (
              <li key={r.label} className="flex items-center gap-3 text-body">
                <span className="size-3 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />
                <span className="flex-1 text-muted">{r.label}</span>
                <span className="tnum font-medium">{formatGB(r.bytes)}</span>
                <span className="tnum w-12 text-right text-muted">({Math.round((r.bytes / m.totalBytes) * 100)}%)</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

/** App names are display names ("Google Chrome"); icons are keyed by exe name, so a miss is normal. */
function AppIcon({ name, icons }: { name: string; icons: Record<string, string> }) {
  const key = name.toLowerCase();
  const src = icons[key] ?? icons[`${key}.exe`];
  return src ? (
    <img src={src} alt="" aria-hidden className="size-7 shrink-0 rounded-[6px] object-contain" />
  ) : (
    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-[8px] bg-raised text-secondary font-semibold text-muted uppercase">
      {name.trim().charAt(0) || "?"}
    </span>
  );
}

function TopApps({ m }: { m: Memory }) {
  const [all, setAll] = useState(false);
  const [icons, setIcons] = useState<Record<string, string>>({});
  useEffect(() => {
    call("get_app_icons").then(
      (r) => setIcons(r ?? {}),
      () => {},
    );
  }, [m.topApps.length]);
  const apps = all ? m.topApps : m.topApps.slice(0, TOP_N);
  return (
    <Card className="p-5">
      <Head
        icon={AppsListRegular}
        title="Top apps by memory"
        aside={
          m.topApps.length > TOP_N && (
            <button onClick={() => setAll((v) => !v)} className="inline-flex items-center gap-1 text-secondary font-medium hover:text-accent">
              {all ? "Show fewer" : `View all ${m.topApps.length}`}
              {!all && <ArrowRightRegular fontSize={16} aria-hidden />}
            </button>
          )
        }
      />
      <table className="mt-3 w-full text-body">
        <thead>
          <tr className="text-left text-secondary text-muted">
            <th scope="col" className="py-2 font-normal">
              App
            </th>
            <th scope="col" className="w-24 py-2 text-center font-normal">
              Processes
            </th>
            <th scope="col" className="w-24 py-2 text-right font-normal">
              Memory
            </th>
            <th scope="col" className="w-48 py-2 pl-6 text-right font-normal max-[1000px]:hidden">
              Share of RAM
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">
          {apps.map((a, i) => {
            const share = m.totalBytes > 0 ? a.bytes / m.totalBytes : 0;
            return (
              <tr key={`${a.name}-${i}`} className="h-12">
                <td className="py-1.5">
                  <span className="flex items-center gap-3">
                    <AppIcon name={a.name} icons={icons} />
                    <span className="truncate font-medium">{a.name}</span>
                  </span>
                </td>
                <td className="tnum text-center text-muted">{a.processes}</td>
                <td className="tnum text-right">{formatGB(a.bytes)}</td>
                <td className="py-1.5 pl-6 max-[1000px]:hidden">
                  <span className="flex items-center gap-3">
                    <Bar value={share} tone="accent" className="flex-1" label={`${a.name} share of RAM`} />
                    <span className="tnum w-9 text-right text-muted">{Math.round(share * 100)}%</span>
                  </span>
                </td>
              </tr>
            );
          })}
          {m.topApps.length === 0 && (
            <tr>
              <td colSpan={4} className="py-4 text-muted">
                No app data.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Card>
  );
}

export function MemoryPage({ mem, onRefresh }: { mem: Load<Memory>; onRefresh: () => void }) {
  const loading = mem.status === "loading";
  const [tick, setTick] = useState(0);
  const refresh = () => {
    setTick((t) => t + 1);
    onRefresh();
  };
  return (
    <Page
      title="Memory"
      subtitle="How your RAM is being used right now."
      aside={
        <Button variant="outline" onClick={refresh} disabled={loading} aria-label="Refresh">
          <ArrowSyncRegular fontSize={18} aria-hidden className={cn(loading && "motion-safe:animate-spin")} />
          Refresh
        </Button>
      }
    >
      {(mem.status === "loading" || mem.status === "idle") && !mem.data && (
        <Card className="p-5" aria-hidden>
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="mt-3 h-3 w-full" />
        </Card>
      )}
      {mem.status === "error" && (
        <Card className="p-5">
          <InlineError what="memory info" onRetry={onRefresh} />
        </Card>
      )}
      {mem.data && mem.status !== "error" && (
        <>
          <Summary m={mem.data} />
          <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-4 max-[1000px]:grid-cols-1">
            <UsageChart refreshKey={tick} totalBytes={mem.data.totalBytes} />
            <Tools m={mem.data} onRefresh={refresh} />
          </div>
          <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-4 max-[1000px]:grid-cols-1">
            <Breakdown m={mem.data} />
            <TopApps m={mem.data} />
          </div>
        </>
      )}
    </Page>
  );
}
