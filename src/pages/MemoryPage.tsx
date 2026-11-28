import { useState } from "react";
import { ArrowSyncRegular, CheckmarkCircleRegular } from "@fluentui/react-icons";
import type { Load } from "../lib/useSystemData";
import { useSys, value } from "../lib/useSystemData";
import type { Memory, MemoryClean } from "../types";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Progress } from "../components/ui/progress";
import { Skeleton } from "../components/ui/skeleton";
import { Switch } from "../components/ui/switch";
import { ThresholdStepper } from "../components/ui/stepper";
import { Page } from "../components/Page";
import { InlineError } from "../components/Show";
import { act, errorMessage } from "../lib/api";
import { gameSessionRunning } from "../lib/derive";
import { formatGB } from "../lib/format";
import { useSettings } from "../lib/settings";
import { waitingLabel } from "../lib/adminLabels";

const TOP_N = 8;

function Summary({ m }: { m: Memory }) {
  const used = Math.max(0, m.totalBytes - m.availableBytes);
  const usedPct = m.totalBytes > 0 ? Math.round((used / m.totalBytes) * 100) : 0;
  const commitRatio = m.commitLimitBytes > 0 ? m.commitBytes / m.commitLimitBytes : 0;
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
        {[
          ["Total", formatGB(m.totalBytes)],
          ["Available", formatGB(m.availableBytes)],
          ["In use", `${formatGB(used)} (${usedPct}%)`],
        ].map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2">
            <span className="tnum text-metric font-semibold">{v}</span>
            <span className="text-secondary text-muted">{k}</span>
          </div>
        ))}
      </div>
      <div
        className="mt-3 flex h-3 overflow-hidden rounded-full bg-subtle"
        role="img"
        aria-label={`${usedPct}% of memory in use, ${formatGB(m.availableBytes)} available`}
      >
        <div className="bg-data-1" style={{ width: `${usedPct}%` }} />
      </div>
      <ul className="mt-2 flex gap-4 text-secondary text-muted" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full bg-data-1" />
          In use
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full bg-subtle ring-1 ring-line" />
          Available (free and standby)
        </li>
      </ul>
      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-baseline justify-between gap-4 text-body">
          <span className="font-medium">Commit charge</span>
          <span className="tnum">
            <span className="font-medium">{formatGB(m.commitBytes)}</span>
            <span className="text-muted"> of {formatGB(m.commitLimitBytes)} limit</span>
          </span>
        </div>
        <div className="mt-2">
          <Progress value={commitRatio} tone={commitRatio > 0.9 ? "warning" : "accent"} label="Commit charge" />
        </div>
        <p className="mt-1 text-caption text-muted">Memory that programs reserved, backed by RAM plus the page file. Near the limit, apps can fail to start.</p>
      </div>
    </Card>
  );
}

type CleanState =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "done"; r: MemoryClean; standby: string | null }
  | { kind: "error"; message: string };

function FreeUp({ m, onRefresh }: { m: Memory; onRefresh: () => void }) {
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
    <Card className="grid md:grid-cols-2 md:divide-x md:divide-line" aria-label="Free up memory">
      <section className="p-4" aria-labelledby="clean-title">
        <h2 id="clean-title" className="text-card font-semibold">
          Clean memory
        </h2>
        <p className="mt-1 text-body text-muted">
          Frees memory held by background apps right now. Windows refills RAM as you work, so the effect fades, and apps can feel slower for a moment while they reload.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={run} disabled={running || paused || (!!waiting && admin.running !== "purge-standby")}>
            {running ? "Cleaning…" : standby ? "Clean memory (asks for admin)" : "Clean memory"}
          </Button>
          {paused && <span className="text-secondary text-muted">Paused while a game or anti-cheat is running</span>}
        </div>
        <label className="mt-3 flex items-center gap-2 text-body">
          <input
            type="checkbox"
            checked={standby}
            onChange={(e) => setStandby(e.currentTarget.checked)}
            className="size-[1.125rem] accent-accent-bar"
          />
          Also clear the standby list (needs admin permission)
        </label>
        <p className="mt-1 text-caption text-muted">Never touches game or anti-cheat processes. Each run is logged in History and can't be undone.</p>
        <div aria-live="polite" className="mt-3 empty:hidden">
          {clean.kind === "done" && (
            <p className="flex items-start gap-2 rounded-[10px] bg-success-soft px-3 py-2 text-body text-success" data-testid="clean-result">
              <CheckmarkCircleRegular fontSize={16} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                {clean.r.afterAvailableBytes - clean.r.beforeAvailableBytes < 0.1 * 1024 ** 3
                  ? "Not much to free: your apps are already using little extra memory."
                  : `Freed ${formatGB(clean.r.afterAvailableBytes - clean.r.beforeAvailableBytes)}. Available memory ${formatGB(clean.r.beforeAvailableBytes)} to ${formatGB(clean.r.afterAvailableBytes)}. Windows will use it again.`}
              </span>
            </p>
          )}
          {clean.kind === "error" && (
            <p role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-body text-danger">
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
      </section>

      <section className="border-t border-line p-4 md:border-t-0" aria-labelledby="auto-title">
        <div className="flex items-start justify-between gap-4">
          <h2 id="auto-title" className="text-card font-semibold">
            Auto-clean
          </h2>
          <Switch label="Auto-clean memory" checked={autoClean.enabled} onChange={(enabled) => void changeAuto({ enabled })} />
        </div>
        <p className="mt-1 text-body text-muted">
          Off by default. When on, cleans once when memory use passes your level, then waits until it drops 10 points. No timer. Can cause brief slowdowns when apps reload.
        </p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-body font-medium">Clean when memory use passes</span>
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
        <p className="mt-1 text-caption text-muted">It only runs while Lagsmith is open, never touches game or anti-cheat processes, and never clears the standby list.</p>
        {saveErr && (
          <p role="alert" className="mt-2 text-secondary text-danger">
            {saveErr}
          </p>
        )}
      </section>
    </Card>
  );
}

function TopApps({ m }: { m: Memory }) {
  const [all, setAll] = useState(false);
  const apps = all ? m.topApps : m.topApps.slice(0, TOP_N);
  return (
    <Card className="overflow-hidden">
      <h2 className="px-4 pt-3 pb-2 text-card font-semibold">Top apps by memory</h2>
      <table className="w-full text-body">
        <thead>
          <tr className="border-y border-line text-left text-secondary text-muted">
            <th scope="col" className="px-4 py-2 font-medium">
              App
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Processes
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Memory
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {apps.map((a, i) => (
            <tr key={`${a.name}-${i}`} className="h-11">
              <td className="px-4 font-medium">{a.name}</td>
              <td className="tnum px-4 text-right text-muted">{a.processes}</td>
              <td className="tnum px-4 text-right">{formatGB(a.bytes)}</td>
            </tr>
          ))}
          {m.topApps.length === 0 && (
            <tr>
              <td colSpan={3} className="px-4 py-4 text-muted">
                No app data.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {m.topApps.length > TOP_N && (
        <button
          onClick={() => setAll((v) => !v)}
          className="flex h-11 w-full items-center justify-center border-t border-line text-body font-medium text-accent hover:bg-subtle"
        >
          {all ? "Show fewer" : `Show all ${m.topApps.length}`}
        </button>
      )}
    </Card>
  );
}

export function MemoryPage({ mem, onRefresh }: { mem: Load<Memory>; onRefresh: () => void }) {
  const loading = mem.status === "loading";
  return (
    <Page
      title="Memory"
      subtitle="How your RAM is being used right now."
      aside={
        <Button variant="ghost" onClick={onRefresh} disabled={loading} aria-label="Refresh">
          <ArrowSyncRegular fontSize={16} aria-hidden className={loading ? "motion-safe:animate-spin" : ""} />
          Refresh
        </Button>
      }
    >
      {(mem.status === "loading" || mem.status === "idle") && !mem.data && (
        <Card className="p-4" aria-hidden>
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="mt-3 h-3 w-full" />
        </Card>
      )}
      {mem.status === "error" && (
        <Card className="p-4">
          <InlineError what="memory info" onRetry={onRefresh} />
        </Card>
      )}
      {mem.data && mem.status !== "error" && (
        <>
          <Summary m={mem.data} />
          <FreeUp m={mem.data} onRefresh={onRefresh} />
          <TopApps m={mem.data} />
        </>
      )}
    </Page>
  );
}
