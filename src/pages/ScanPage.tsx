import { useEffect, useState } from "react";
import {
  ArrowRightRegular,
  CheckmarkCircleRegular,
  CheckmarkRegular,
  DismissCircleRegular,
  PlayRegular,
  SpinnerIosRegular,
} from "@fluentui/react-icons";
import { SCAN_STEPS, useSys, value, type ScanCmdState } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { cn } from "../lib/cn";
import { formatElapsed, formatGB, plural } from "../lib/format";
import { FINDING_META, blueScreensLast7Days, deriveFindings, systemDrive } from "../lib/derive";
import { useFindingsStore } from "../lib/findings";
import type { Page as PageId } from "./nav";

type StepState = "pending" | "running" | "done" | "error";

function stepState(states: ScanCmdState[]): StepState {
  if (states.every((s) => s === "ok")) return "done";
  if (states.every((s) => s !== "pending")) return "error";
  return states.some((s) => s !== "pending") ? "running" : "pending";
}

function Ring({ pct }: { pct: number }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-[12.5rem] place-items-center" role="progressbar" aria-label="Scan progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <svg viewBox="0 0 160 160" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="80" cy="80" r={r} fill="none" className="stroke-subtle" strokeWidth="12" />
        <circle
          cx="80"
          cy="80"
          r={r}
          fill="none"
          className="stroke-accent-bar transition-[stroke-dashoffset] duration-300"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
        />
      </svg>
      <span className="tnum text-[2.5rem] leading-none font-semibold tracking-tight">{pct}%</span>
    </div>
  );
}

export function ScanPage({ onStart, onOpen }: { onStart: () => void; onOpen: (p: PageId, focus?: string) => void }) {
  const { scan, cancelScan, data, load } = useSys();
  const store = useFindingsStore();
  const [now, setNow] = useState(() => Date.now());
  const running = !!scan && !scan.finishedAt && !scan.cancelled;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);

  const live = scan && !scan.cancelled ? scan : null;
  const idle = !live;
  const cmds = live?.cmds ?? {};
  const steps = SCAN_STEPS.map((s) => ({ ...s, state: stepState(s.cmds.map((c) => cmds[c] ?? "pending")) }));
  const doneCmds = Object.values(cmds).filter((s) => s !== "pending").length;
  const total = SCAN_STEPS.reduce((n, s) => n + s.cmds.length, 0);
  const pct = idle ? 0 : Math.round((doneCmds / total) * 100);
  const elapsed = live ? (live.finishedAt ?? now) - live.startedAt : 0;
  const stepsDone = steps.filter((s) => s.state === "done" || s.state === "error").length;
  const failed = steps.filter((s) => s.state === "error").length;

  const stab = value(data.get_stability);
  const storage = value(data.get_storage);
  const drive = storage ? systemDrive(storage.drives) : undefined;
  const findings = deriveFindings({
    stability: stab,
    storage,
    hardware: value(data.get_hardware),
    startup: value(data.get_startup),
    security: value(data.get_security),
    system: value(data.get_system),
    anticheat: value(data.get_anticheat),
    gpuPreferences: value(data.get_gpu_preferences),
  });
  const top = findings.find((f) => f.severity !== "info") ?? findings[0];
  const done = !!live && !!live.finishedAt;
  const openIds = new Set(findings.map((f) => f.id));
  // Resolved by this scan: the store marked them resolved after the scan began.
  const resolvedNow = store.resolved.filter(
    (r) => !openIds.has(r.id) && live && r.resolvedAt && new Date(r.resolvedAt).getTime() >= live.startedAt - 1000,
  );

  return (
    <Page
      title={idle ? "Scan PC" : running ? "Scanning your PC" : "Scan complete"}
      subtitle={idle ? "Read crash history, hardware, storage, memory and startup in one pass." : "Reading crash history, hardware, storage, memory and startup data."}
      rootClassName="mx-auto w-full max-w-[50rem]"
    >
      <div className="grid grid-cols-[12.5rem_minmax(0,1fr)] items-center gap-8 pt-2">
        <div className="flex flex-col items-center gap-3">
          <Ring pct={pct} />
          <p className="tnum text-secondary text-muted">
            {stepsDone} of {steps.length} steps, <span data-testid="elapsed">{formatElapsed(elapsed)}</span>
          </p>
        </div>
        <Card>
          <ul className="divide-y divide-line" aria-label="Scan steps">
            {steps.map((s) => (
              <li key={s.label} className="flex min-h-14 items-center gap-3 px-4 py-3" data-state={s.state}>
                {s.state === "done" && <CheckmarkCircleRegular fontSize={20} className="text-success" aria-hidden />}
                {s.state === "error" && <DismissCircleRegular fontSize={20} className="text-danger" aria-hidden />}
                {s.state === "running" && <SpinnerIosRegular fontSize={20} className="text-muted motion-safe:animate-spin" aria-hidden />}
                {s.state === "pending" && <span aria-hidden className="size-5 rounded-full border-2 border-line" />}
                <span className="flex-1 text-card">{s.label}</span>
                {s.state === "error" && (
                  <button
                    onClick={() => s.cmds.forEach((c) => cmds[c] === "error" && void load(c))}
                    className="text-body font-medium text-accent underline-offset-2 hover:underline"
                  >
                    Try again
                  </button>
                )}
                <span
                  className={cn(
                    "flex items-center gap-1 text-body",
                    s.state === "done" ? "text-success" : s.state === "error" ? "text-danger" : "text-muted",
                  )}
                >
                  {s.state === "done" && <CheckmarkRegular fontSize={16} aria-hidden />}
                  {{ done: "Done", error: "Couldn't read", running: "Reading…", pending: idle ? "Not run" : "Pending" }[s.state]}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="flex flex-col gap-3">
        {scan?.cancelled && <p className="text-body text-muted">Scan cancelled. Results that already arrived are kept.</p>}
        {idle && (
          <div className="flex items-center gap-4">
            <Button size="lg" onClick={onStart}>
              <PlayRegular fontSize={20} aria-hidden />
              Start scan
            </Button>
            <p className="text-body text-muted">Lagsmith only reads. Nothing on your PC changes during a scan.</p>
          </div>
        )}
        {running && (
          <div>
            <Button variant="outline" onClick={cancelScan}>
              Cancel scan
            </Button>
          </div>
        )}
        {done && (
          <Card className="flex flex-col gap-3 p-4" data-testid="scan-summary">
            <div className="flex items-center justify-between gap-6">
              <div className="min-w-0 text-body">
                <div className="text-card font-semibold">
                  {findings.length === 0 ? "No findings" : plural(findings.length, "finding", "findings")}
                  {top ? `. Top: ${top.title}` : ""}
                </div>
                <div className="text-muted">
                  {stab ? `${plural(blueScreensLast7Days(stab), "blue screen", "blue screens")} in 7 days` : "Crash history unavailable"}
                  {drive ? ` · ${formatGB(drive.freeBytes)} free on ${drive.letter}` : ""}
                  {failed > 0 ? ` · ${plural(failed, "step", "steps")} couldn't read` : ""}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {top?.action && (
                  <Button onClick={() => onOpen(top.action!.page, top.action!.focus)}>
                    {top.action.label}
                    <ArrowRightRegular fontSize={16} aria-hidden />
                  </Button>
                )}
                <Button variant={top?.action ? "outline" : "primary"} onClick={() => onOpen("dashboard")}>
                  {findings.length === 0 ? "Back to Dashboard" : findings.length > 1 ? `View all ${findings.length} findings` : "View results"}
                </Button>
              </div>
            </div>
            {resolvedNow.length > 0 && (
              <ul className="flex flex-col gap-2 border-t border-line pt-3" aria-label="Resolved since last scan">
                {resolvedNow.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 text-body">
                    <Badge tone="success">Resolved since last scan</Badge>
                    <span className="font-medium">{FINDING_META[r.id].title}</span>
                    <span className="truncate text-muted">{r.resolvedEvidence}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </Page>
  );
}
