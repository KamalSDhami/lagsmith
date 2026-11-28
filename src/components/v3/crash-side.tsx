import type { ReactNode } from "react";
import {
  AppsRegular,
  CheckmarkCircleRegular,
  ChevronRightRegular,
  DocumentRegular,
  DesktopRegular,
  LightbulbRegular,
  PowerRegular,
  WarningRegular,
  WrenchRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import type { DumpAnalysis, Stability } from "../../types";
import { Card } from "../ui/card";
import { blueScreensLast7Days, localDay, sinceDay } from "../../lib/derive";
import { formatTime, plural } from "../../lib/format";
import { cn } from "../../lib/cn";

type Tone = "danger" | "warning" | "success" | "info";
const TONE: Record<Tone, { box: string; icon: string }> = {
  danger: { box: "bg-danger-soft", icon: "text-danger" },
  warning: { box: "bg-warning-soft", icon: "text-warning" },
  success: { box: "bg-success-soft", icon: "text-success" },
  info: { box: "bg-subtle", icon: "text-data-1" },
};

function Head({ icon: Icon, title, note }: { icon: FluentIcon; title: string; note?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon fontSize={22} className="shrink-0 text-accent" aria-hidden />
      <h2 className="text-[1.0625rem] font-semibold">
        {title}
        {note && <span className="ml-1.5 text-body font-normal text-muted">{note}</span>}
      </h2>
    </div>
  );
}

/** Plain-language read of the real counts. Nothing here is inferred beyond what the Windows log says. */
export function Insights({ s, range, counts }: { s: Stability; range: 7 | 30; counts: { blue: number; shutdown: number; app: number } }) {
  const blue7 = blueScreensLast7Days(s);
  const recent = s.crashes.find((c) => localDay(c.time) >= sinceDay(7));
  const items: { tone: Tone; icon: FluentIcon; title: string; text: string }[] = [];
  if (blue7 > 0)
    items.push({
      tone: "danger",
      icon: WarningRegular,
      title: "Recent blue screens detected",
      text: `${plural(blue7, "blue screen", "blue screens")} in the last 7 days.${recent?.meaning ? ` Latest: ${recent.meaning}` : ""}`,
    });
  else
    items.push({ tone: "success", icon: CheckmarkCircleRegular, title: "No blue screens in the last 7 days", text: counts.blue > 0 ? `${plural(counts.blue, "blue screen", "blue screens")} earlier in the last ${range} days.` : `None in the last ${range} days.` });
  if (counts.shutdown > 0)
    items.push({ tone: "warning", icon: PowerRegular, title: "Unexpected shutdowns", text: `${plural(counts.shutdown, "shutdown", "shutdowns")} in the last ${range} days, where Windows stopped without a normal shutdown.` });
  if (counts.app > 0) items.push({ tone: "info", icon: AppsRegular, title: "App crashes", text: `${plural(counts.app, "app crash", "app crashes")} in the last ${range} days.` });
  if (s.driverResets > 0)
    items.push({ tone: "warning", icon: DesktopRegular, title: "Graphics driver resets", text: `${plural(s.driverResets, "reset", "resets")} in the last 30 days.` });
  return (
    <Card className="p-5">
      <Head icon={LightbulbRegular} title="Insights" />
      <ul className="mt-3 space-y-2" aria-label="Insights">
        {items.slice(0, 4).map((it) => (
          <li key={it.title} className={cn("flex items-start gap-3 rounded-[12px] p-3", TONE[it.tone].box)}>
            <it.icon fontSize={22} className={cn("mt-0.5 shrink-0", TONE[it.tone].icon)} aria-hidden />
            <div className="min-w-0">
              <p className="text-body font-semibold">{it.title}</p>
              <p className="text-secondary text-muted">{it.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Actions({
  busy,
  onAnalyze,
  onMemory,
  onDrivers,
  onDumps,
}: {
  busy: boolean;
  onAnalyze: () => void;
  onMemory: () => void;
  onDrivers: () => void;
  onDumps: () => void;
}) {
  const rows: { icon: FluentIcon; label: string; onClick: () => void; disabled?: boolean }[] = [
    { icon: WarningRegular, label: "Identify faulty driver", onClick: onAnalyze, disabled: busy },
    { icon: DesktopRegular, label: "Check memory use", onClick: onMemory },
    { icon: WrenchRegular, label: "Update graphics driver", onClick: onDrivers },
    { icon: DocumentRegular, label: "View dump files", onClick: onDumps },
  ];
  return (
    <Card className="p-5">
      <Head icon={WrenchRegular} title="Recommended actions" />
      <div className="mt-3 flex flex-col gap-2">
        {rows.map((r) => (
          <button
            key={r.label}
            onClick={r.onClick}
            disabled={r.disabled}
            className="group flex h-11 items-center gap-3 rounded-[12px] border border-line bg-raised px-3.5 text-left text-body font-medium transition-colors hover:border-strong hover:bg-hover disabled:opacity-50"
          >
            <r.icon fontSize={20} className="shrink-0 text-muted" aria-hidden />
            <span className="flex-1 truncate">{r.label}</span>
            <ChevronRightRegular fontSize={16} className="text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
          </button>
        ))}
      </div>
    </Card>
  );
}

export function SystemContext({ s, analyses }: { s: Stability; analyses: DumpAnalysis[] }) {
  const c = s.crashes[0];
  const file = c?.dumpFile?.split("\\").pop();
  const a = file ? analyses.find((x) => x.file === file) : undefined;
  const rows: [string, ReactNode][] = c
    ? [
        ["Time", formatTime(c.time)],
        ["Bugcheck", <span key="b" className="tnum">{c.code}</span>],
        ["Dump file", file ? <code key="d" className="font-code text-secondary">{file}</code> : "No dump saved"],
        ...(a?.suspectModule ? ([["Suspect driver", <code key="s" className="font-code text-secondary">{a.suspectModule}</code>]] as [string, ReactNode][]) : []),
      ]
    : [];
  return (
    <Card className="p-5">
      <Head icon={DesktopRegular} title="System context" note="(last crash)" />
      {!c ? (
        <p className="mt-3 text-body text-muted">No crash on record.</p>
      ) : (
        <dl className="mt-3 divide-y divide-line text-body">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-2.5 first:pt-1 last:pb-0">
              <dt className="text-muted">{k}</dt>
              <dd className="min-w-0 truncate text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
