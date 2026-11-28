import type { ReactNode } from "react";
import {
  ArrowSyncRegular,
  BoxRegular,
  CalendarRegular,
  CheckmarkCircleFilled,
  DesktopCheckmarkRegular,
  HistoryRegular,
  InfoRegular,
  LightbulbRegular,
  PlayRegular,
  ShieldRegular,
  StackRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import type { AdminEvent, AdminTask, SfcResult } from "../types";
import { waitingLabel } from "../lib/adminLabels";
import { useSys, value, type AdminRunResult } from "../lib/useSystemData";
import { useNav } from "../lib/navContext";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge, type Tone } from "../components/ui/badge";
import { Progress } from "../components/ui/progress";
import { BackgroundRepairBanner } from "../components/BackgroundRepairBanner";
import { Show } from "../components/Show";
import { formatTime } from "../lib/format";
import { cn } from "../lib/cn";

const SFC_OUTCOME: Record<SfcResult["outcome"], { label: string; tone: Tone; text: string }> = {
  no_problems: { label: "No problems", tone: "success", text: "Windows Resource Protection found no integrity violations." },
  repaired: { label: "Repaired", tone: "success", text: "SFC found corrupt files and repaired them." },
  could_not_repair: {
    label: "Could not repair",
    tone: "danger",
    text: "SFC found corrupt files it couldn't fix. Running DISM first usually gives SFC a clean source.",
  },
  unknown: { label: "Unknown", tone: "neutral", text: "The last SFC result couldn't be read from the CBS log." },
};

const ADMIN_OUTCOME: Record<string, { label: string; tone: Tone }> = {
  no_problems: { label: "No problems", tone: "success" },
  repaired: { label: "Repaired", tone: "success" },
  could_not_repair: { label: "Could not repair", tone: "danger" },
  source_missing: { label: "Source missing", tone: "danger" },
  created: { label: "Created", tone: "success" },
  already_exists: { label: "Already exists", tone: "info" },
  protection_off: { label: "Protection off", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
};

function outcomeMeta(outcome: string): { label: string; tone: Tone } {
  return ADMIN_OUTCOME[outcome] ?? { label: outcome, tone: "neutral" };
}

function formatExitHex(code: number | null): string | null {
  if (code === null || code === 0) return null;
  return `0x${code.toString(16).toUpperCase()}`;
}

interface ToolSpec {
  task: AdminTask;
  icon: FluentIcon;
  title: string;
  desc: string;
  runLabel: string;
  runningLabel: string;
}

const RESTORE: ToolSpec = {
  task: "restore-point",
  icon: ShieldRegular,
  title: "Create a restore point (optional)",
  desc: "Saves a Windows restore point before you repair system files.",
  runLabel: "Create restore point",
  runningLabel: "Creating…",
};
const SFC: ToolSpec = {
  task: "sfc",
  icon: ArrowSyncRegular,
  title: "Check system files (SFC)",
  desc: "Scans protected Windows files and repairs corrupt ones.",
  runLabel: "Run SFC",
  runningLabel: "Running SFC…",
};
const DISM: ToolSpec = {
  task: "dism-restorehealth",
  icon: BoxRegular,
  title: "Repair Windows image (DISM)",
  desc: "Repairs the component store that SFC relies on.",
  runLabel: "Run DISM",
  runningLabel: "Running DISM…",
};

const Pill = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex h-7 items-center rounded-full bg-surface px-3 text-secondary text-muted">{children}</span>
);

/** One numbered step: number on the rail, then a card with head, last result and the step's button. */
function Step({
  step,
  spec,
  primary,
  isRunning,
  blockedLabel,
  event,
  error,
  result,
  onRun,
}: {
  step: number;
  spec: ToolSpec;
  primary: boolean;
  isRunning: boolean;
  blockedLabel: string | null;
  event: AdminEvent | null;
  error: string | null;
  result: ReactNode;
  onRun: (task: AdminTask) => void;
}) {
  const { task, icon: Icon, title, desc, runLabel, runningLabel } = spec;
  return (
    <li className="relative flex gap-4">
      <span
        aria-hidden
        className="relative z-[1] mt-5 grid size-8 shrink-0 place-items-center rounded-full border-2 border-accent bg-surface text-secondary font-semibold text-accent"
      >
        {step}
      </span>
      <section className="min-w-0 flex-1 rounded-[14px] border border-line bg-raised/50 p-4" data-testid={`admin-card-${task}`} aria-label={title}>
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-[12px] border border-line bg-surface text-accent">
            <Icon fontSize={22} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
            <p className="mt-0.5 text-body text-muted">{desc}</p>
            {isRunning && (
              <div className="mt-3 max-w-xl">
                <Progress value={(event?.percent ?? 0) / 100} label={`${title} progress`} />
                <div className="mt-1.5 flex items-center justify-between gap-2 text-secondary text-muted">
                  <span className="truncate">{event?.stage ?? "Starting…"}</span>
                  {event?.percent !== null && event?.percent !== undefined && <span className="tnum shrink-0">{Math.round(event.percent)}%</span>}
                </div>
              </div>
            )}
            {!isRunning && error && (
              <div role="alert" className="mt-3 rounded-[10px] bg-danger-soft px-3 py-2 text-secondary text-danger">
                {error}
              </div>
            )}
            {!isRunning && <div className="mt-2.5">{result}</div>}
          </div>
          <Button
            variant={primary ? "primary" : "outline"}
            disabled={isRunning || blockedLabel !== null}
            onClick={() => onRun(task)}
            className="w-48 shrink-0"
          >
            {task === "restore-point" ? <ShieldRegular fontSize={18} aria-hidden /> : <PlayRegular fontSize={18} aria-hidden />}
            {isRunning ? runningLabel : (blockedLabel ?? runLabel)}
          </Button>
        </div>
      </section>
    </li>
  );
}

function RunResult({ run, label }: { run: AdminRunResult | undefined; label?: string }) {
  if (!run) return <Pill>Not run in this session</Pill>;
  const meta = outcomeMeta(run.result.outcome);
  const exitHex = formatExitHex(run.result.exitCode);
  return (
    <div role={run.result.ok ? undefined : "alert"} aria-label={label}>
      <div className="flex items-center gap-2">
        <Badge tone={meta.tone} className="h-7 px-3 text-secondary">
          {meta.label}
        </Badge>
        <span className="text-secondary text-muted">{formatTime(run.finishedAt)}</span>
        {exitHex && <span className="tnum text-caption text-muted">Exit {exitHex}</span>}
      </div>
      <p className={run.result.ok ? "mt-1.5 text-body text-muted" : "mt-1.5 text-body text-danger"}>{run.result.message}</p>
      <p className="mt-1 text-caption text-muted">Source: this session</p>
    </div>
  );
}

function SideCard({ icon: Icon, title, children }: { icon: FluentIcon; title: string; children: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2.5">
        <Icon fontSize={22} className="text-accent" aria-hidden />
        <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
      </div>
      {children}
    </Card>
  );
}

export function RepairPage() {
  const { data, load, admin, startAdminTask } = useSys();
  const { go } = useNav();
  const background = admin.running ? [] : (value(data.get_background_repair) ?? []);
  const waiting = waitingLabel(admin, background);
  const lastSfc = value(data.get_system)?.lastSfc ?? null;
  const sfcSession = admin.results["sfc"];
  // The sequence decides the one filled button: SFC first, DISM once SFC could not repair.
  const sfcOutcome = sfcSession?.result.outcome ?? lastSfc?.outcome;
  const dismNext = sfcOutcome === "could_not_repair" && !admin.results["dism-restorehealth"];

  const blocked = (spec: ToolSpec) =>
    admin.running === spec.task ? null : spec.task === "restore-point" ? waitingLabel(admin, []) : waiting;
  const common = (spec: ToolSpec) => ({
    spec,
    isRunning: admin.running === spec.task,
    blockedLabel: blocked(spec),
    event: admin.running === spec.task ? admin.event : null,
    error: admin.error?.task === spec.task ? admin.error.message : null,
    onRun: startAdminTask,
  });

  // Status strip: the latest SFC result, from this session or the CBS log. No score: SFC is the only evidence here.
  const status = sfcSession
    ? { ...outcomeMeta(sfcSession.result.outcome), time: sfcSession.finishedAt }
    : lastSfc
      ? { label: SFC_OUTCOME[lastSfc.outcome].label, tone: SFC_OUTCOME[lastSfc.outcome].tone, time: lastSfc.time }
      : null;
  const ok = status?.tone === "success";

  return (
    <Page
      title="System Repair"
      subtitle="Find and fix corrupted Windows files, repair the component store and keep your system healthy."
      aside={
        <Button variant="outline" onClick={() => go("history", undefined, "repair")}>
          <HistoryRegular fontSize={18} aria-hidden />
          History & Undo
        </Button>
      }
    >
      {background.length > 0 && (
        <BackgroundRepairBanner
          tools={background}
          onRefresh={() => {
            void load("get_background_repair");
            void load("get_system");
          }}
        />
      )}

      <Card className="flex items-center gap-5 px-5 py-4">
        <span
          className={cn(
            "grid size-12 shrink-0 place-items-center rounded-[12px] border border-line",
            ok ? "bg-success-soft text-success" : "bg-raised text-muted",
          )}
        >
          <DesktopCheckmarkRegular fontSize={26} aria-hidden />
        </span>
        <div className="w-44 shrink-0">
          <h2 className="text-[1.0625rem] font-semibold">System files</h2>
          <p className="text-body text-muted">{status ? (ok ? "No issues found" : status.label) : "No SFC run found"}</p>
        </div>
        <div aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
          {status && (
            <div className={cn("h-full w-full rounded-full", ok ? "bg-success" : status.tone === "danger" ? "bg-danger" : "bg-warning")} />
          )}
        </div>
        <div className="h-10 w-px shrink-0 bg-line" aria-hidden />
        <div className="flex shrink-0 items-center gap-3">
          <CalendarRegular fontSize={24} className="text-muted" aria-hidden />
          <div>
            <p className="text-secondary text-muted">Last checked</p>
            <p className="text-body font-medium">{status ? formatTime(status.time) : "Never"}</p>
          </div>
        </div>
        <Button
          variant="outline"
          disabled={admin.running !== null || waiting !== null}
          onClick={() => startAdminTask("sfc")}
          className="shrink-0"
        >
          <PlayRegular fontSize={18} aria-hidden />
          Check again
        </Button>
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-4">
        <Card className="p-5">
          <div className="flex items-start gap-3">
            <StackRegular fontSize={24} className="mt-0.5 text-accent" aria-hidden />
            <div>
              <h2 className="text-[1.125rem] font-semibold">Repair tools</h2>
              <p className="text-body text-muted">Run these tools in order for the best results.</p>
            </div>
          </div>
          <ol className="relative mt-4 space-y-3 before:absolute before:top-9 before:bottom-9 before:left-[15px] before:w-0.5 before:bg-accent/40">
            <Step {...common(RESTORE)} step={1} primary={false} result={<RunResult run={admin.results["restore-point"]} />} />
            <Step
              {...common(SFC)}
              step={2}
              primary={!dismNext}
              result={
                sfcSession ? (
                  <section aria-label="Last SFC result">
                    <RunResult run={sfcSession} />
                  </section>
                ) : (
                  <Show load={data.get_system} what="the last SFC result" onRetry={() => load("get_system")}>
                    {(s) =>
                      s.lastSfc ? (
                        <section aria-label="Last SFC result">
                          <div className="flex items-center gap-2">
                            <Badge tone={SFC_OUTCOME[s.lastSfc.outcome].tone} className="h-7 gap-1.5 px-3 text-secondary">
                              {SFC_OUTCOME[s.lastSfc.outcome].tone === "success" && <CheckmarkCircleFilled fontSize={16} aria-hidden />}
                              {SFC_OUTCOME[s.lastSfc.outcome].label}
                            </Badge>
                            <span className="text-secondary text-muted">{formatTime(s.lastSfc.time)}</span>
                          </div>
                          <p className="mt-1.5 text-body text-muted">{SFC_OUTCOME[s.lastSfc.outcome].text} Source: CBS log.</p>
                        </section>
                      ) : (
                        <Pill>No SFC run found in the CBS log.</Pill>
                      )
                    }
                  </Show>
                )
              }
            />
            <Step
              {...common(DISM)}
              step={3}
              primary={dismNext}
              result={
                <section aria-label="Last DISM result">
                  <RunResult run={admin.results["dism-restorehealth"]} />
                </section>
              }
            />
          </ol>
          <div className="mt-4 flex items-start gap-3 rounded-[12px] border border-warning/30 bg-warning-soft px-4 py-3">
            <InfoRegular fontSize={22} className="mt-0.5 shrink-0 text-warning" aria-hidden />
            <div className="text-body">
              <p className="font-semibold text-warning">Run SFC first, then DISM if needed.</p>
              <p className="text-ink/90">DISM repairs the Windows component store, which SFC uses to fix system files.</p>
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <SideCard icon={InfoRegular} title="How it works">
            <ul className="mt-4 space-y-4">
              {(
                [
                  [ShieldRegular, "Restore point", "Lets you roll Windows back if something goes wrong."],
                  [ArrowSyncRegular, "SFC (System File Checker)", "Scans and repairs protected Windows files."],
                  [BoxRegular, "DISM (Deployment Image Servicing and Management)", "Repairs the Windows component store (system image)."],
                ] as [FluentIcon, string, string][]
              ).map(([Icon, t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-line bg-raised text-accent">
                    <Icon fontSize={20} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-body font-semibold">{t}</p>
                    <p className="text-secondary text-muted">{d}</p>
                  </div>
                </li>
              ))}
            </ul>
          </SideCard>
          <SideCard icon={LightbulbRegular} title="Good to know">
            <ul className="mt-4 space-y-3 text-body">
              {[
                "Windows asks for admin permission each time.",
                "These tools are built into Windows.",
                "SFC and DISM can each take 10 to 60 minutes.",
                "DISM may need an internet connection (Windows Update).",
                "A repair keeps running if you close Lagsmith.",
              ].map((t) => (
                <li key={t} className="flex items-start gap-2.5">
                  <CheckmarkCircleFilled fontSize={20} className="mt-px shrink-0 text-success" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </SideCard>
        </div>
      </div>
    </Page>
  );
}
