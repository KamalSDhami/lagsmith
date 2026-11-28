import { useEffect, useMemo, useRef, useState } from "react";
import {
  AppsRegular,
  ChevronDownRegular,
  ChevronRightRegular,
  DesktopRegular,
  PowerRegular,
  WarningRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import type { DumpAnalysis } from "../types";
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
import { CrashTimeline } from "../components/v3/crash-timeline";
import { EventLog, buildEvents, isVgk, type Filter } from "../components/v3/crash-events";
import { Actions, Insights, SystemContext } from "../components/v3/crash-side";
import { useNav } from "../lib/navContext";
import { call } from "../lib/api";
import { localDay, shortCode, sinceDay } from "../lib/derive";
import { useFindingsStore } from "../lib/findings";
import { formatSize, formatTime } from "../lib/format";
import { waitingLabel } from "../lib/adminLabels";
import { cn } from "../lib/cn";

/** Rust reads 30 days of events, so 30 is the longest range there is data for. */
type Range = 7 | 30;

const RANGES = [
  { id: "7" as const, label: "Last 7 days" },
  { id: "30" as const, label: "Last 30 days" },
];

function Stat({ icon: Icon, tone, label, n, note }: { icon: FluentIcon; tone: "danger" | "warning" | "data" | "success"; label: string; n: number | null; note?: string }) {
  const tint = { danger: "bg-danger-soft text-danger", warning: "bg-warning-soft text-warning", data: "bg-subtle text-data-1", success: "bg-success-soft text-success" }[tone];
  return (
    <Card className="flex items-center gap-3.5 p-4">
      <span className={cn("grid size-12 shrink-0 place-items-center rounded-[12px]", tint)}>
        <Icon fontSize={26} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-secondary leading-tight font-medium text-muted">{label}</p>
        <p className="mt-0.5 flex items-baseline gap-1.5">
          <span className="tnum text-[1.75rem] leading-8 font-semibold">{n ?? "-"}</span>
          {note && <span className="text-secondary text-muted">{note}</span>}
        </p>
      </div>
    </Card>
  );
}

export function CrashPage() {
  const { data, load, admin, startAdminTask } = useSys();
  const { go } = useNav();
  const store = useFindingsStore();
  const [range, setRange] = useState<Range>(30);
  const [filter, setFilter] = useState<Filter>("all");
  const [dumpsOpen, setDumpsOpen] = useState(false);
  const [saved, setSaved] = useState<DumpAnalysis[]>([]);
  const dumpsRef = useRef<HTMLDivElement>(null);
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
  const appCrashes = s?.appCrashes.filter((a) => inRange(a.time)) ?? [];
  const daysIn = s?.days.filter((d) => d.date.slice(0, 10) >= from) ?? [];
  const counts = {
    blue: s ? daysIn.reduce((n, d) => n + d.blueScreens, 0) : null,
    shutdown: s ? daysIn.reduce((n, d) => n + d.unexpectedShutdowns, 0) : null,
    app: s ? appCrashes.length : null,
    driver: s ? s.driverResets : null,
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

  const events = useMemo(() => (s ? buildEvents(s, from) : []), [s, from]);
  const analyze = () => startAdminTask("analyze-dumps");
  const busy = admin.running !== null;

  const openDumps = () => {
    setDumpsOpen(true);
    requestAnimationFrame(() => dumpsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  return (
    <Page
      title="Crash Detective"
      subtitle="Blue screens, unexpected shutdowns, driver resets and app crashes from the Windows Event Log."
      aside={
        <>
          <Segmented label="Time range" value={String(range) as "7" | "30"} onChange={(v) => setRange(Number(v) as Range)} items={RANGES} />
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
            {admin.event?.percent !== null && admin.event?.percent !== undefined && <span className="tnum shrink-0">{Math.round(admin.event.percent)}%</span>}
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

      <div className="grid grid-cols-[minmax(0,1fr)_19rem] items-start gap-4 max-[1000px]:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid grid-cols-4 gap-4 max-[1000px]:grid-cols-2">
            <Stat icon={WarningRegular} tone="danger" label="Blue screens" n={counts.blue} />
            <Stat icon={PowerRegular} tone="warning" label="Unexpected shutdowns" n={counts.shutdown} />
            <Stat icon={AppsRegular} tone="data" label="App crashes" n={counts.app} />
            <Stat icon={DesktopRegular} tone="success" label="Driver resets" n={counts.driver} note="(30 days)" />
          </div>

          {st.status === "error" ? (
            <Card className="p-5">
              <Show load={st} what="crash history" onRetry={() => load("get_stability")}>
                {() => null}
              </Show>
            </Card>
          ) : s ? (
            <CrashTimeline s={s} range={range} counts={counts} />
          ) : (
            <Card className="p-5">
              <Skeleton className="h-[14rem] w-full" />
            </Card>
          )}

          <Show load={st} what="crash reports" onRetry={() => load("get_stability")}>
            {(d) => (
              <EventLog
                events={events}
                filter={filter}
                onFilter={setFilter}
                range={range}
                stab={d}
                badge={
                  analyzed && vgkCount > 0 ? (
                    <Badge tone="neutral">
                      vgk.sys in {vgkCount} of {analyses.length}
                    </Badge>
                  ) : undefined
                }
                ctx={{
                  analysis,
                  analyses,
                  analyzing,
                  onAnalyze: analyze,
                  onRepair: () => go("repair", "sfc", "crash"),
                  onDriver: () => go("hardware", "graphics", "crash"),
                }}
              />
            )}
          </Show>

          <div ref={dumpsRef}>
            <Card>
              <button
                onClick={() => setDumpsOpen((o) => !o)}
                aria-expanded={dumpsOpen}
                className="flex h-12 w-full items-center gap-2 px-5 text-card font-semibold"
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
                        <p className="px-5 py-3 text-body text-muted">No crash dumps on this PC.</p>
                      ) : analyzed ? (
                        <ul className="divide-y divide-line" aria-label="Analyzed crash dumps">
                          {analyses.map((a) => (
                            <DumpAnalysisRow key={a.file} a={a} />
                          ))}
                        </ul>
                      ) : (
                        <ul className="divide-y divide-line" aria-label="Dump files">
                          {otherDumps.map((d) => (
                            <li key={d.file} className="flex min-h-11 items-center justify-between gap-3 px-5 py-2 text-secondary">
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
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {s && counts.blue !== null && counts.shutdown !== null && counts.app !== null && (
            <Insights s={s} range={range} counts={{ blue: counts.blue, shutdown: counts.shutdown, app: counts.app }} />
          )}
          <Actions
            busy={busy}
            onAnalyze={analyze}
            onMemory={() => go("memory", undefined, "crash")}
            onDrivers={() => go("hardware", "graphics", "crash")}
            onDumps={openDumps}
          />
          {s && <SystemContext s={s} analyses={analyses} />}
        </div>
      </div>
    </Page>
  );
}

function DumpAnalysisRow({ a }: { a: DumpAnalysis }) {
  const driversPrefix = a.driversLabel === "cause" ? "Cause" : "Drivers present";
  return (
    <li className="px-5 py-2 text-secondary">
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
