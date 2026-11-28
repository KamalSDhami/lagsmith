import { useEffect, useState } from "react";
import {
  ArrowDownloadRegular,
  ArrowRightRegular,
  CheckmarkRegular,
  DeveloperBoardRegular,
  FlashRegular,
  HardDriveRegular,
  InfoRegular,
  PlayRegular,
  PowerRegular,
  RamRegular,
  ShieldRegular,
  SpinnerIosRegular,
  StackRegular,
  TimerRegular,
  WarningRegular,
  XboxControllerRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import { scanSteps, useSys, value, type ScanCmdState, type ScanMode, type ScanRun, type ScanStep } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { IconTile } from "../components/ui/viz";
import { cn } from "../lib/cn";
import { formatElapsed, formatGB, plural } from "../lib/format";
import { FINDING_META, blueScreensLast7Days, deriveFindings, systemDrive } from "../lib/derive";
import { useFindingsStore } from "../lib/findings";
import laptop from "../assets/art/laptop.webp";
import type { Page as PageId } from "./nav";

type StepState = "pending" | "running" | "done" | "error";

function stepState(states: ScanCmdState[]): StepState {
  if (states.every((s) => s === "ok")) return "done";
  if (states.every((s) => s !== "pending")) return "error";
  return states.some((s) => s !== "pending") ? "running" : "pending";
}

/** Icon and one-line description per real scan step (SCAN_STEPS in lib/useSystemData.ts). */
const STEP_META: Record<string, { icon: FluentIcon; desc: string }> = {
  "Reading crash history": { icon: WarningRegular, desc: "Check recent system crashes and error logs." },
  "Checking hardware": { icon: DeveloperBoardRegular, desc: "Read CPU, GPU and device details." },
  "Measuring storage and caches": { icon: HardDriveRegular, desc: "Read drive space and cache sizes." },
  "Checking memory": { icon: RamRegular, desc: "Read RAM usage and configuration." },
  "Checking startup and Store apps": { icon: PowerRegular, desc: "Review startup items and Store apps." },
  "Measuring what fills your drive": { icon: HardDriveRegular, desc: "Size programs, WSL disks, app data and your folders." },
  "Checking driver updates": { icon: ArrowDownloadRegular, desc: "Ask Windows Update for newer display drivers." },
};

/**
 * Ring value 0..100. Completed steps count by their typical time (estMs), so a slow step gets a fair share.
 * Inside the running step the ring eases toward 90% of that step's share while Windows answers, and only
 * finished reads move it past that. The ring never shows a step done before its reads return.
 */
function progress(run: ScanRun, steps: ScanStep[], now: number): number {
  if (run.finishedAt) return 100;
  const total = steps.reduce((n, s) => n + s.estMs, 0);
  let base = 0;
  for (let i = 0; i < Math.min(run.current, steps.length); i++) base += steps[i].estMs / total;
  const step = steps[run.current];
  if (!step) return Math.round(base * 100);
  const share = step.estMs / total;
  const doneInStep = step.cmds.filter((c) => run.cmds[c] && run.cmds[c] !== "pending").length / step.cmds.length;
  const ease = 0.9 * (1 - Math.exp(-(now - run.stepStartedAt) / step.estMs));
  return Math.min(99, Math.floor((base + share * Math.max(doneInStep * 0.95, ease)) * 100));
}

const MODES: { id: ScanMode; title: string; text: string; time: string }[] = [
  { id: "quick", title: "Quick scan", text: "Crashes, hardware, storage, memory and startup.", time: "About 15 s" },
  { id: "deep", title: "Deep scan", text: "Everything in Quick, plus folder sizes and a Windows Update driver check.", time: "About 1 min" },
];

const FEATURES: { icon: FluentIcon; title: string; text: string }[] = [
  { icon: ShieldRegular, title: "Safe and read-only", text: "No changes are made to your system." },
  { icon: FlashRegular, title: "All-in-one scan", text: "Crash, hardware, storage, memory and startup in a single pass." },
  { icon: TimerRegular, title: "Quick or deep", text: "Quick takes about 15 seconds; Deep adds folder sizes and drivers." },
  { icon: XboxControllerRegular, title: "Game-ready findings", text: "Clear, actionable fixes for smoother gameplay." },
];

const SIZE = 320;
const STROKE = 12;

/** Big progress ring with the laptop art inside (v3 scan screen). */
function BigRing({ pct, caption }: { pct: number; caption: string }) {
  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className="relative mx-auto shrink-0"
      style={{ width: SIZE, height: SIZE }}
      role="progressbar"
      aria-label="Scan progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={STROKE} />
        {pct > 0 && (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={r}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${c * (pct / 100)} ${c}`}
            className="transition-[stroke-dasharray] duration-200 ease-linear"
          />
        )}
      </svg>
      <img src={laptop} alt="" aria-hidden className="art-blend pointer-events-none absolute bottom-6 left-1/2 w-[230px] max-w-none -translate-x-1/2 select-none" />
      <div className="absolute inset-x-0 top-[24%] text-center">
        <p className="tnum text-[3.5rem] leading-none font-bold tracking-tight">{pct}%</p>
        <p className="tnum mt-2 text-[1.0625rem] text-muted">{caption}</p>
      </div>
    </div>
  );
}

export function ScanPage({ onStart, onOpen }: { onStart: (mode: ScanMode) => void; onOpen: (p: PageId, focus?: string) => void }) {
  const [mode, setMode] = useState<ScanMode>("quick");
  const { scan, cancelScan, data, load } = useSys();
  const store = useFindingsStore();
  const [now, setNow] = useState(() => Date.now());
  const running = !!scan && !scan.finishedAt && !scan.cancelled;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [running]);

  const live = scan && !scan.cancelled ? scan : null;
  const idle = !live;
  const cmds = live?.cmds ?? {};
  const plan = scanSteps(live?.mode ?? mode);
  const steps = plan.map((s, i) => {
    const st = stepState(s.cmds.map((c) => cmds[c] ?? "pending"));
    return { ...s, state: live && st === "pending" && live.current === i && !live.finishedAt ? ("running" as const) : st };
  });
  const pct = idle ? 0 : progress(live, plan, now);
  const est = Math.round(plan.reduce((n, s) => n + s.estMs, 0) / 1000);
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
    >
      <div className="grid grid-cols-[minmax(0,320px)_minmax(0,1fr)] items-center gap-10 pt-1 max-[1180px]:gap-6">
        <div>
          <BigRing pct={pct} caption={idle ? "Ready to scan" : done ? "Complete" : "Scanning"} />
          <p className="tnum mt-2 h-[1.125rem] text-center text-secondary text-muted">
            {!idle && (
              <>
                {stepsDone} of {steps.length} steps, <span data-testid="elapsed">{formatElapsed(elapsed)}</span>
              </>
            )}
          </p>
        </div>
        <Card className="p-5">
          <div className="flex items-center gap-2.5">
            <StackRegular fontSize={22} className="text-accent" aria-hidden />
            <h2 className="text-[1.0625rem] font-semibold">Scan steps</h2>
            <span className="ml-auto text-secondary text-muted">
              {steps.length} steps, about {est >= 60 ? `${Math.round(est / 60)} min` : `${est} s`}
            </span>
          </div>
          <ul className="mt-3 flex flex-col gap-1" aria-label="Scan steps">
            {steps.map((s) => {
              const meta = STEP_META[s.label];
              const Icon = meta?.icon ?? StackRegular;
              return (
                <li key={s.label} className="flex min-h-[3.5rem] items-center gap-4 rounded-[12px] px-3 py-2 odd:bg-raised/40" data-state={s.state}>
                  <IconTile icon={Icon} tone={s.state === "error" ? "danger" : s.state === "done" ? "success" : "muted"} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-card font-medium">{s.label}</span>
                    <span className="block truncate text-secondary text-muted">{meta?.desc}</span>
                  </span>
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
                      "inline-flex h-8 min-w-[5rem] items-center justify-center gap-1 rounded-full px-3 text-secondary font-medium whitespace-nowrap",
                      s.state === "done" ? "bg-success-soft text-success" : s.state === "error" ? "bg-danger-soft text-danger" : s.state === "running" ? "bg-accent-soft text-accent" : "bg-subtle text-muted",
                    )}
                  >
                    {s.state === "done" && <CheckmarkRegular fontSize={14} aria-hidden />}
                    {s.state === "running" && <SpinnerIosRegular fontSize={14} className="motion-safe:animate-spin" aria-hidden />}
                    {{ done: "Done", error: "Couldn't read", running: "Reading…", pending: idle ? "Not run" : "Pending" }[s.state]}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="flex flex-col gap-3">
        {scan?.cancelled && <p className="text-body text-muted">Scan cancelled. Results that already arrived are kept.</p>}
        {idle && (
          <div role="radiogroup" aria-label="Scan type" className="grid max-w-3xl grid-cols-2 gap-3">
            {MODES.map((m) => (
              <button
                key={m.id}
                role="radio"
                aria-checked={mode === m.id}
                onClick={() => setMode(m.id)}
                className={cn(
                  "flex items-start gap-3 rounded-[14px] border p-4 text-left transition-colors",
                  mode === m.id ? "border-accent-line bg-accent-soft" : "border-line bg-surface hover:bg-hover",
                )}
              >
                <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2", mode === m.id ? "border-accent" : "border-strong")}>
                  {mode === m.id && <span className="size-2.5 rounded-full bg-accent" />}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-card font-semibold">
                    {m.title}
                    <span className="text-secondary font-normal text-muted">{m.time}</span>
                  </span>
                  <span className="block text-secondary text-muted">{m.text}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {idle && (
          <div className="flex items-center gap-5">
            <Button size="lg" onClick={() => onStart(mode)} className="min-w-[13.5rem]">
              <PlayRegular fontSize={20} aria-hidden />
              Start scan
            </Button>
            <span className="h-8 w-px bg-line" aria-hidden />
            <p className="flex items-center gap-2 text-body text-muted">
              <InfoRegular fontSize={20} aria-hidden />
              Lagsmith only reads. Nothing on your PC changes during a scan.
            </p>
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

      <ul className="grid grid-cols-4 gap-4 max-[1180px]:grid-cols-2" aria-label="About the scan">
        {FEATURES.map((f) => (
          <li key={f.title}>
            <Card className="flex h-full items-center gap-4 p-5">
              <IconTile icon={f.icon} size="lg" className="size-14" />
              <div className="min-w-0">
                <h3 className="text-card font-semibold">{f.title}</h3>
                <p className="mt-0.5 text-secondary text-muted">{f.text}</p>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </Page>
  );
}
