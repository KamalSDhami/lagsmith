import type { ReactNode } from "react";
import { BoxRegular, HistoryRegular, ShieldCheckmarkRegular, ShieldRegular, type FluentIcon } from "@fluentui/react-icons";
import type { AdminEvent, AdminTask, SfcResult } from "../types";
import { waitingLabel } from "../lib/adminLabels";
import { useSys, value, type AdminRunResult } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge, type Tone } from "../components/ui/badge";
import { Progress } from "../components/ui/progress";
import { BackgroundRepairBanner } from "../components/BackgroundRepairBanner";
import { Show } from "../components/Show";
import { formatDate, formatTime } from "../lib/format";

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
  icon: HistoryRegular,
  title: "1. Create a restore point (optional)",
  desc: "Saves a Windows restore point before you repair system files.",
  runLabel: "Create Restore Point",
  runningLabel: "Creating…",
};
const SFC: ToolSpec = {
  task: "sfc",
  icon: ShieldCheckmarkRegular,
  title: "2. Check system files (SFC)",
  desc: "Scans protected Windows files and repairs corrupt ones. Can take 10 to 60 minutes.",
  runLabel: "Run SFC",
  runningLabel: "Running SFC…",
};
const DISM: ToolSpec = {
  task: "dism-restorehealth",
  icon: BoxRegular,
  title: "3. Repair Windows image (DISM)",
  desc: "Repairs the component store that SFC repairs from. Can take 10 to 60 minutes.",
  runLabel: "Run DISM",
  runningLabel: "Running DISM…",
};

/** One section of the repair card: head, last result, the step's button. */
function Step({
  spec,
  primary,
  isRunning,
  blockedLabel,
  event,
  error,
  result,
  onRun,
}: {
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
    <section className="p-4" data-testid={`admin-card-${task}`} aria-label={title}>
      <div className="flex flex-wrap items-start gap-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-tile text-tile-ink">
          <Icon fontSize={22} aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="text-card font-semibold">{title}</h2>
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
          {!isRunning && !error && <div className="mt-3">{result}</div>}
        </div>
        <Button variant={primary ? "primary" : "outline"} disabled={isRunning || blockedLabel !== null} onClick={() => onRun(task)} className="shrink-0">
          <ShieldRegular fontSize={16} aria-hidden />
          {isRunning ? runningLabel : (blockedLabel ?? runLabel)}
        </Button>
      </div>
    </section>
  );
}

function RunResult({ run, label }: { run: AdminRunResult | undefined; label?: string }) {
  if (!run) return <p className="text-body text-muted">Not run in this session.</p>;
  const meta = outcomeMeta(run.result.outcome);
  const exitHex = formatExitHex(run.result.exitCode);
  return (
    <div role={run.result.ok ? undefined : "alert"} aria-label={label}>
      <div className="flex items-center gap-2">
        <Badge tone={meta.tone}>{meta.label}</Badge>
        <span className="text-secondary text-muted" title={formatTime(run.finishedAt)}>
          {formatDate(run.finishedAt)}
        </span>
        {exitHex && <span className="tnum text-caption text-muted">Exit {exitHex}</span>}
      </div>
      <p className={run.result.ok ? "mt-1 text-body text-muted" : "mt-1 text-body text-danger"}>{run.result.message}</p>
      <p className="mt-1 text-caption text-muted">Source: this session</p>
    </div>
  );
}

export function RepairPage() {
  const { data, load, admin, startAdminTask } = useSys();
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

  return (
    <Page
      title="System Repair"
      subtitle="Start with SFC. If it can't repair files, run DISM, then SFC again. Windows asks for admin permission first."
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
      <Card className="divide-y divide-line">
        <Step
          {...common(RESTORE)}
          primary={false}
          result={<RunResult run={admin.results["restore-point"]} />}
        />
        <Step
          {...common(SFC)}
          primary={!dismNext}
          result={
            sfcSession ? (
              <section aria-label="Last SFC result"><RunResult run={sfcSession} /></section>
            ) : (
              <Show load={data.get_system} what="the last SFC result" onRetry={() => load("get_system")}>
                {(s) =>
                  s.lastSfc ? (
                    <section aria-label="Last SFC result">
                      <div className="flex items-center gap-2">
                        <Badge tone={SFC_OUTCOME[s.lastSfc.outcome].tone}>{SFC_OUTCOME[s.lastSfc.outcome].label}</Badge>
                        <span className="text-secondary text-muted" title={formatTime(s.lastSfc.time)}>
                          {formatDate(s.lastSfc.time)}
                        </span>
                      </div>
                      <p className="mt-1 text-body text-muted">{SFC_OUTCOME[s.lastSfc.outcome].text} Source: CBS log.</p>
                    </section>
                  ) : (
                    <p className="text-body text-muted">Not run yet.</p>
                  )
                }
              </Show>
            )
          }
        />
        <Step {...common(DISM)} primary={dismNext} result={<section aria-label="Last DISM result"><RunResult run={admin.results["dism-restorehealth"]} /></section>} />
      </Card>
    </Page>
  );
}
