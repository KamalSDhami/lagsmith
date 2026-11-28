import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowRightRegular,
  CheckmarkCircleRegular,
  ChevronDownRegular,
  ChevronRightRegular,
  OpenRegular,
  ShieldRegular,
  WarningRegular,
} from "@fluentui/react-icons";
import type { AppCrash, Crash, DumpAnalysis, Stability } from "../types";
import { useSys, value } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Progress } from "../components/ui/progress";
import { Skeleton } from "../components/ui/skeleton";
import { Show } from "../components/Show";
import { Segmented } from "../components/ui/segmented";
import { FindingChip } from "../components/ui/finding-chip";
import { useNav } from "../lib/navContext";
import { act, call, errorMessage } from "../lib/api";
import { crashSeverity, localDay, shortCode, sinceDay } from "../lib/derive";
import { useFindingsStore } from "../lib/findings";
import { isProtected } from "../lib/protected";
import { formatSize, formatTime, isoDay } from "../lib/format";
import { waitingLabel } from "../lib/adminLabels";

/** Rust reads 30 days of events, so 30 is the longest range there is data for. */
type Range = 7 | 30;

const SERIES = [
  { key: "blue", label: "Blue screen", color: "var(--color-data-1)" },
  { key: "shutdown", label: "Unexpected shutdown", color: "var(--color-warning-icon)" },
  { key: "app", label: "App crash", color: "var(--color-data-2)" },
] as const;

const RIOT_SUPPORT = "https://support.riotgames.com/hc/en-us";
const APPS_SETTINGS = "ms-settings:appsfeatures";
const APP_CRASHES_SHOWN = 5;

/** Dot plot of the chosen range. Driver resets have no per-day dates in the contract, so they're not plotted. */
function Timeline({ s, range }: { s: Stability; range: Range }) {
  const DAYS = range;
  const today = new Date();
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (DAYS - 1 - i));
    return d;
  });
  const keys = days.map(isoDay);
  const byDay = new Map(s.days.map((d) => [d.date.slice(0, 10), d]));
  const appByDay = new Map<string, number>();
  for (const a of s.appCrashes) {
    const k = localDay(a.time);
    appByDay.set(k, (appByDay.get(k) ?? 0) + 1);
  }
  const W = 900;
  const H = 96;
  const x = (i: number) => 20 + (i * (W - 40)) / (DAYS - 1);
  const rows = { blue: 26, shutdown: 50, app: 74 };
  const dots: { cx: number; cy: number; color: string; title: string }[] = [];
  keys.forEach((k, i) => {
    const d = byDay.get(k);
    const label = days[i].toLocaleDateString(undefined, { day: "numeric", month: "short" });
    if (d?.blueScreens) dots.push({ cx: x(i), cy: rows.blue, color: SERIES[0].color, title: `${label}: ${d.blueScreens} blue screen(s)` });
    if (d?.unexpectedShutdowns)
      dots.push({ cx: x(i), cy: rows.shutdown, color: SERIES[1].color, title: `${label}: ${d.unexpectedShutdowns} unexpected shutdown(s)` });
    const a = appByDay.get(k);
    if (a) dots.push({ cx: x(i), cy: rows.app, color: SERIES[2].color, title: `${label}: ${a} app crash(es)` });
  });
  const ticks = range === 7 ? [0, 1, 2, 3, 4, 5, 6] : [0, 5, 10, 15, 20, 25, 29];
  return (
    <figure aria-label={`Crash timeline, last ${range} days`}>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="h-[6.5rem] w-full" role="img" aria-label={`${dots.length} days with events in the last ${range} days`}>
        {Object.values(rows).map((y) => (
          <line key={y} x1={20} x2={W - 20} y1={y} y2={y} className="stroke-line" strokeWidth={1} />
        ))}
        {dots.map((d, i) => (
          <circle key={i} cx={d.cx} cy={d.cy} r={6} fill={d.color}>
            <title>{d.title}</title>
          </circle>
        ))}
        {ticks.map((i) => (
          <text key={i} x={x(i)} y={H + 14} textAnchor="middle" fontSize="12" className="fill-muted">
            {days[i].toLocaleDateString(undefined, { day: "numeric", month: "short" })}
          </text>
        ))}
      </svg>
    </figure>
  );
}

const VANGUARD = /^vgk(\.sys)?$/i;
const isVgk = (m: string | null | undefined) => !!m && VANGUARD.test(m.trim());
const isGraphicsModule = (m: string) => /^(nv|ig|atik|amdk|dxgk)/i.test(m);
const isVideoTimeout = (c: Crash) => {
  const n = parseInt(c.code, 16);
  return n === 0x116 || n === 0x117;
};

function ExternalButton({ url, children, variant }: { url: string; children: ReactNode; variant: "primary" | "outline" }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        variant={variant}
        onClick={() => {
          setErr(null);
          act("open_external", { url }).catch((e) => setErr(errorMessage(e)));
        }}
      >
        {children}
        <OpenRegular fontSize={16} aria-hidden />
      </Button>
      {err && (
        <span role="alert" className="text-caption text-danger">
          {err}
        </span>
      )}
    </span>
  );
}

/** The advice-only card (spec 9.1). Lagsmith never changes Vanguard and never claims its files are damaged. */
function VanguardAdvice({ analyses }: { analyses: DumpAnalysis[] }) {
  const m = analyses.length;
  const cause = analyses.filter((a) => isVgk(a.suspectModule)).length;
  const present = analyses.filter((a) => isVgk(a.suspectModule) || a.drivers.some((d) => isVgk(d))).length;
  const n = cause > 0 ? cause : present;
  return (
    <div role="note" data-testid="vanguard-advice" className="rounded-[12px] bg-subtle p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-surface text-muted">
          <ShieldRegular fontSize={20} aria-hidden />
        </span>
        <div className="min-w-0">
          <h4 className="text-card font-semibold">
            Riot Vanguard (vgk.sys) was named in {n} of {m} {m === 1 ? "dump" : "dumps"}
          </h4>
          <p className="mt-0.5 text-body text-muted">
            {cause > 0
              ? `It was the driver Windows pointed to when it crashed${cause === m ? " every time" : ""}.`
              : "It was loaded when Windows crashed. That alone does not show it caused the crash."}{" "}
            Lagsmith never changes Vanguard. A clean reinstall is the usual next step:
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-body">
            <li>Open Settings, Apps, Installed apps, find Riot Vanguard and uninstall it.</li>
            <li>Restart your PC.</li>
            <li>Open the Riot client and start VALORANT. It installs Vanguard again.</li>
          </ol>
          <div className="mt-3 flex flex-wrap items-start gap-2">
            <ExternalButton url={RIOT_SUPPORT} variant="primary">
              Open Riot support
            </ExternalButton>
            <ExternalButton url={APPS_SETTINGS} variant="outline">
              Open Apps settings
            </ExternalButton>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Inline, per crash. State decides the text and the one next step (spec 9.1 table). */
function HowToFix({
  c,
  a,
  analyses,
  analyzing,
  onAnalyze,
  onRepair,
  onDriver,
}: {
  c: Crash;
  a: DumpAnalysis | undefined;
  analyses: DumpAnalysis[];
  analyzing: boolean;
  onAnalyze: () => void;
  onRepair: () => void;
  onDriver: () => void;
}) {
  const suspect = a?.suspectModule ?? null;
  let body: ReactNode;
  if (isVgk(suspect) || (!!suspect && isProtected(suspect))) {
    return <VanguardAdvice analyses={analyses} />;
  } else if (isVideoTimeout(c) || (suspect && isGraphicsModule(suspect))) {
    body = (
      <>
        <p className="text-body">
          {suspect ? `${suspect} was named. ` : ""}This is a video timeout: the graphics driver stopped responding. Update the graphics driver first.
        </p>
        <Button className="mt-3" onClick={onDriver}>
          Check driver update
          <ArrowRightRegular fontSize={16} aria-hidden />
        </Button>
      </>
    );
  } else if (!c.dumpFile) {
    body = (
      <>
        <p className="text-body">No dump was saved, so the driver can't be named. Windows may not be set to save dumps.</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-body">
          <li>Update the graphics driver in Hardware.</li>
          <li>Run SFC in System Repair to check Windows files.</li>
        </ol>
        <Button className="mt-3" onClick={onRepair}>
          Open System Repair
          <ArrowRightRegular fontSize={16} aria-hidden />
        </Button>
      </>
    );
  } else if (!a) {
    body = (
      <>
        <p className="text-body">Find out which driver was involved. Windows will ask for admin permission to read the dump file.</p>
        <Button className="mt-3" variant="outline" disabled={analyzing} onClick={onAnalyze}>
          {analyzing ? "Analyzing…" : "Find the driver"}
        </Button>
      </>
    );
  } else if (suspect) {
    body = (
      <>
        <p className="text-body">
          <code className="font-code">{suspect}</code> was named. Update or reinstall the software that installs it.
        </p>
      </>
    );
  } else {
    body = (
      <>
        <p className="text-body">No single driver was named in this dump. Update the graphics driver, then run SFC and DISM.</p>
        <Button className="mt-3" onClick={onRepair}>
          Open System Repair
          <ArrowRightRegular fontSize={16} aria-hidden />
        </Button>
      </>
    );
  }
  return <div className="rounded-[12px] bg-subtle p-4">{body}</div>;
}

function CrashRow({
  c,
  first,
  a,
  analyses,
  analyzing,
  onAnalyze,
  onRepair,
  onDriver,
  defaultOpen,
}: {
  c: Crash;
  first: boolean;
  a: DumpAnalysis | undefined;
  analyses: DumpAnalysis[];
  analyzing: boolean;
  onAnalyze: () => void;
  onRepair: () => void;
  onDriver: () => void;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const sev = crashSeverity(c);
  return (
    <li data-focus-id={first ? "crash-latest" : undefined}>
      <div className="flex min-h-14 items-center gap-3 px-4 py-2">
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`${shortCode(c.code)} ${open ? "hide" : "show"} details`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-danger-soft text-danger">
            <WarningRegular fontSize={20} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className="text-card font-medium tnum">{shortCode(c.code)}</span>
              <span className="truncate text-secondary text-muted" title={c.meaning}>
                {c.meaning || "No description"}
              </span>
            </span>
            <span className="block truncate text-caption text-muted">
              {formatTime(c.time)}
              {c.dumpFile ? (
                <>
                  {" · "}
                  <code className="font-code text-caption">{c.dumpFile.split("\\").pop()}</code>
                </>
              ) : (
                " · No dump saved"
              )}
            </span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-2">
          {a?.suspectModule && <Badge tone="danger">Suspect {a.suspectModule}</Badge>}
          <Badge tone={sev === "High" ? "danger" : "warning"}>{sev}</Badge>
          <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            How to fix
            {open ? <ChevronDownRegular fontSize={16} aria-hidden /> : <ChevronRightRegular fontSize={16} aria-hidden />}
          </Button>
        </div>
      </div>
      {open && (
        <div className="px-4 pb-4 pl-16">
          <HowToFix c={c} a={a} analyses={analyses} analyzing={analyzing} onAnalyze={onAnalyze} onRepair={onRepair} onDriver={onDriver} />
        </div>
      )}
    </li>
  );
}

function AppCrashTable({ list }: { list: AppCrash[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, APP_CRASHES_SHOWN);
  return (
    <>
      <ul className="divide-y divide-line">
        {shown.map((a, i) => (
          <li key={i} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2">
            <div className="min-w-0">
              <span className="text-body font-medium">{a.app}</span>{" "}
              {a.hang && <span className="text-secondary text-muted">(stopped responding)</span>}
              <span className="ml-2 text-secondary text-muted">
                {a.module ? (
                  <>
                    in <code className="font-code text-secondary">{a.module}</code>
                  </>
                ) : (
                  "Faulting module not recorded"
                )}
              </span>
            </div>
            <span className="shrink-0 text-secondary text-muted">{formatTime(a.time)}</span>
          </li>
        ))}
      </ul>
      {list.length > APP_CRASHES_SHOWN && (
        <button
          onClick={() => setAll((v) => !v)}
          className="flex h-11 w-full items-center justify-center border-t border-line text-body font-medium text-accent hover:bg-subtle"
        >
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      )}
    </>
  );
}

const RANGES = [
  { id: "7" as const, label: "Last 7 days" },
  { id: "30" as const, label: "Last 30 days" },
];

export function CrashPage() {
  const { data, load, admin, startAdminTask } = useSys();
  const { go } = useNav();
  const store = useFindingsStore();
  const [range, setRange] = useState<Range>(30);
  const [dumpsOpen, setDumpsOpen] = useState(false);
  const [saved, setSaved] = useState<DumpAnalysis[]>([]);
  const st = data.get_stability;
  const s = st.status === "ok" || st.status === "loading" ? st.data : undefined;
  const analyzing = admin.running === "analyze-dumps";
  const dumpRun = admin.results["analyze-dumps"];
  const dumpError = admin.error?.task === "analyze-dumps" ? admin.error.message : null;

  useEffect(() => {
    call("get_dump_analysis").then(
      (r) => setSaved(r?.dumps ?? []),
      () => {},
    );
  }, []);

  const from = sinceDay(range);
  const inRange = (t: string) => localDay(t) >= from;
  const crashes = s?.crashes.filter((c) => inRange(c.time)) ?? [];
  const appCrashes = s?.appCrashes.filter((a) => inRange(a.time)) ?? [];
  const daysIn = s?.days.filter((d) => d.date.slice(0, 10) >= from) ?? [];
  const counts = {
    blue: s ? daysIn.reduce((n, d) => n + d.blueScreens, 0) : null,
    shutdown: s ? daysIn.reduce((n, d) => n + d.unexpectedShutdowns, 0) : null,
    app: s ? appCrashes.length : null,
  };

  // This session's run wins; the saved one survives a restart.
  const analyses: DumpAnalysis[] = useMemo(() => (dumpRun ? dumpRun.result.dumps : saved), [dumpRun, saved]);
  const analysis = new Map(analyses.map((a) => [a.file, a]));
  const analyzed = analyses.length > 0;
  const vgkCount = analyses.filter((a) => isVgk(a.suspectModule) || a.drivers.some((d) => isVgk(d))).length;
  const dumps = value(data.list_crash_dumps);
  const reported = new Set((s?.crashes ?? []).map((c) => c.dumpFile?.split("\\").pop()).filter(Boolean));
  const otherDumps = (dumps ?? []).filter((d) => !reported.has(d.file.split("\\").pop()));
  const dumpFiles = analyzed ? analyses : otherDumps;
  const crashResolved = store.byId("crashes")?.state === "resolved" && counts.blue === 0;
  const rec = store.byId("crashes");

  const analyze = () => startAdminTask("analyze-dumps");
  const busy = admin.running !== null;

  return (
    <Page
      title="Crash Detective"
      subtitle="Blue screens, unexpected shutdowns, driver resets and app crashes from the Windows Event Log."
      aside={
        <>
          <Segmented
            label="Time range"
            value={String(range) as "7" | "30"}
            onChange={(v) => setRange(Number(v) as Range)}
            items={RANGES}
          />
          <Button variant={analyzed ? "outline" : "primary"} disabled={busy} onClick={analyze}>
            {analyzing ? "Analyzing…" : (waitingLabel(admin, []) ?? (analyzed ? "Re-analyze" : "Analyze dumps"))}
          </Button>
        </>
      }
    >
      {analyzing ? (
        <Card className="px-4 py-3">
          <Progress value={(admin.event?.percent ?? 0) / 100} label="Dump analysis progress" />
          <div className="mt-1 flex items-center justify-between gap-2 text-caption text-muted">
            <span className="truncate">{admin.event?.stage ?? "Starting…"}</span>
            {admin.event?.percent !== null && admin.event?.percent !== undefined && (
              <span className="tnum shrink-0">{Math.round(admin.event.percent)}%</span>
            )}
          </div>
        </Card>
      ) : (
        <p className="-mt-2 text-secondary text-muted" data-testid="crash-status">
          {dumpError ? (
            <span role="alert" className="text-danger">
              {dumpError}
            </span>
          ) : crashResolved ? (
            <span className="inline-flex items-center gap-2">
              <FindingChip state="resolved" />
              <span>{rec?.resolvedEvidence ?? "No blue screen in this range"}</span>
            </span>
          ) : dumpRun && dumpRun.result.dumps.length === 0 ? (
            dumpRun.result.ok ? (
              dumpRun.result.message
            ) : (
              <span role="alert" className="text-danger">
                {dumpRun.result.message}
              </span>
            )
          ) : (
            "Windows will ask for admin permission to read dump files."
          )}
        </p>
      )}

      <Card className="px-4 pt-3 pb-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 className="text-card font-semibold">Crash timeline</h2>
          <ul className="flex flex-wrap justify-end gap-x-4 text-secondary text-muted" aria-label="Legend">
            {SERIES.map((x) => (
              <li key={x.key} className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-full" style={{ background: x.color }} />
                {x.label}
                <span className="tnum font-medium text-ink">{counts[x.key] ?? "-"}</span>
              </li>
            ))}
            <li>
              Driver resets <span className="tnum font-medium text-ink">{s ? s.driverResets : "-"}</span> (30 days, no dates)
            </li>
          </ul>
        </div>
        {st.status === "error" ? (
          <Show load={st} what="crash history" onRetry={() => load("get_stability")}>
            {() => null}
          </Show>
        ) : s ? (
          <Timeline s={s} range={range} />
        ) : (
          <Skeleton className="my-3 h-[6rem] w-full" />
        )}
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="text-card font-semibold">Blue screens</h2>
            {s && <span className="tnum text-secondary text-muted">{crashes.length}</span>}
            {analyzed && vgkCount > 0 && (
              <Badge tone="neutral">
                vgk.sys in {vgkCount} of {analyses.length}
              </Badge>
            )}
          </div>
        </div>
        <div className="border-t border-line">
          <Show load={st} what="crash reports" onRetry={() => load("get_stability")}>
            {(d) =>
              d.crashes.length === 0 ? (
                <Success>No blue screens recorded.</Success>
              ) : crashes.length === 0 ? (
                <Success>
                  No blue screens in the last {range} days. Last one: {new Date(d.crashes[0].time).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.
                </Success>
              ) : (
                <ul className="divide-y divide-line">
                  {crashes.map((c, i) => (
                    <CrashRow
                      key={`${c.time}-${i}`}
                      c={c}
                      first={i === 0}
                      defaultOpen={i === 0}
                      a={c.dumpFile ? analysis.get(c.dumpFile.split("\\").pop() ?? "") : undefined}
                      analyses={analyses}
                      analyzing={analyzing}
                      onAnalyze={analyze}
                      onRepair={() => go("repair", "sfc", "crash")}
                      onDriver={() => go("hardware", "graphics", "crash")}
                    />
                  ))}
                </ul>
              )
            }
          </Show>
        </div>
      </Card>

      <Show load={st} what="app crashes" onRetry={() => load("get_stability")}>
        {(d) =>
          d.appCrashes.length === 0 ? (
            <Card className="px-4 py-3 text-body text-muted">No app crashes recorded.</Card>
          ) : appCrashes.length === 0 ? (
            <Card className="px-4 py-3 text-body text-muted">No app crashes in the last {range} days.</Card>
          ) : (
            <Card>
              <div className="flex items-center gap-3 px-4 py-3">
                <h2 className="text-card font-semibold">App crashes</h2>
                <span className="tnum text-secondary text-muted">{appCrashes.length}</span>
              </div>
              <div className="border-t border-line">
                <AppCrashTable list={appCrashes} />
              </div>
            </Card>
          )
        }
      </Show>

      <Card>
        <button
          onClick={() => setDumpsOpen((o) => !o)}
          aria-expanded={dumpsOpen}
          className="flex h-12 w-full items-center gap-2 px-4 text-card font-semibold"
        >
          {dumpsOpen ? <ChevronDownRegular fontSize={16} aria-hidden /> : <ChevronRightRegular fontSize={16} aria-hidden />}
          Dump files
          <span className="tnum text-secondary font-normal text-muted">{dumpFiles.length}</span>
        </button>
        {dumpsOpen && (
          <div className="border-t border-line">
            <Show load={data.list_crash_dumps} what="crash dumps" onRetry={() => load("list_crash_dumps")}>
              {() =>
                dumpFiles.length === 0 ? (
                  <p className="px-4 py-3 text-body text-muted">No crash dumps on this PC.</p>
                ) : analyzed ? (
                  <ul className="divide-y divide-line" aria-label="Analyzed crash dumps">
                    {analyses.map((a) => (
                      <DumpAnalysisRow key={a.file} a={a} />
                    ))}
                  </ul>
                ) : (
                  <ul className="divide-y divide-line" aria-label="Dump files">
                    {otherDumps.map((d) => (
                      <li key={d.file} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-secondary">
                        <code className="truncate font-code text-secondary" title={d.file}>
                          {d.file.split("\\").pop()}
                        </code>
                        <span className="shrink-0 text-muted">
                          {formatTime(d.time)} · {formatSize(d.bytes)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )
              }
            </Show>
          </div>
        )}
      </Card>
    </Page>
  );
}

function Success({ children }: { children: ReactNode }) {
  return (
    <p className="flex min-h-14 items-center gap-3 px-4 py-2 text-body">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-success-soft text-success">
        <CheckmarkCircleRegular fontSize={20} aria-hidden />
      </span>
      {children}
    </p>
  );
}

function DumpAnalysisRow({ a }: { a: DumpAnalysis }) {
  const driversPrefix = a.driversLabel === "cause" ? "Cause" : "Drivers present";
  return (
    <li className="px-4 py-2 text-secondary">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <code className="truncate font-code font-medium" title={a.file}>
            {a.file}
          </code>
          <span className="tnum shrink-0 text-muted" title={a.bugcheckCode}>
            {shortCode(a.bugcheckCode)}
          </span>
        </div>
        {a.suspectModule && (
          <Badge tone="danger">
            {a.suspectModule}
            {a.suspectFrom ? ` · ${a.suspectFrom}` : ""}
          </Badge>
        )}
      </div>
      {a.drivers.length > 0 && (
        <div className="mt-0.5 truncate text-caption text-muted">
          {driversPrefix}: {a.drivers.join(", ")}
        </div>
      )}
      {a.error && (
        <div role="alert" className="mt-0.5 text-caption text-danger">
          {a.error}
        </div>
      )}
    </li>
  );
}
