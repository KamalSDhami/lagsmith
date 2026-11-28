import { useEffect, useState } from "react";
import {
  ArrowRightRegular,
  CheckmarkCircleRegular,
  ChevronDownRegular,
  ChevronRightRegular,
  InfoRegular,
  WarningRegular,
} from "@fluentui/react-icons";
import type { SystemData, Cmd } from "../lib/useSystemData";
import { FINDING_META, deriveFindings, type Finding, type Severity } from "../lib/derive";
import type { FindingRecord } from "../types";
import { useFindingsStore } from "../lib/findings";
import { inTauri } from "../lib/api";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Skeleton } from "./ui/skeleton";
import { cn } from "../lib/cn";
import type { Page } from "../pages/nav";

const SOURCES: Cmd[] = [
  "get_stability",
  "get_storage",
  "get_hardware",
  "get_startup",
  "get_security",
  "get_system",
  "get_anticheat",
  "get_gpu_preferences",
];

const tile: Record<Severity, string> = {
  critical: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning-icon",
  info: "bg-info-soft text-info",
};
const severityLabel: Record<Severity, string> = { critical: "Critical", warning: "Warning", info: "Info" };
const rank: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

/**
 * Rows of 56 px that fit under the header, hero and tiles (spec 7 height budget). 1366x768 with the sample
 * banner leaves 5, 1100x700 leaves 4. More than that offers "Show N more", which expands in place.
 */
function useCapacity(): number {
  const calc = () => {
    const spare = window.innerHeight - (inTauri ? 0 : 28) - 40 - 364 - 44;
    return Math.max(3, Math.floor(spare / 56));
  };
  const [n, setN] = useState(calc);
  useEffect(() => {
    const on = () => setN(calc());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return n;
}

type Open = (p: Page, focus?: string) => void;

function OpenRow({ f, onOpen }: { f: Finding; onOpen: Open }) {
  const Icon = f.severity === "info" ? InfoRegular : WarningRegular;
  return (
    <li className="grid min-h-14 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-2" data-finding={f.id}>
      <span className={cn("grid size-9 place-items-center rounded-[10px]", tile[f.severity])}>
        <Icon fontSize={20} aria-label={severityLabel[f.severity]} />
      </span>
      <div className="min-w-0" title={f.body}>
        <h3 className="truncate text-card font-medium">{f.title}</h3>
        <p className="truncate text-secondary text-muted">
          {f.evidence ? `${f.evidence} · ` : ""}
          {f.source}
        </p>
      </div>
      <div className="flex justify-end">
        {f.action ? (
          <Button variant="outline" size="sm" onClick={() => onOpen(f.action!.page, f.action!.focus)}>
            {f.action.label}
            <ArrowRightRegular fontSize={16} aria-hidden />
          </Button>
        ) : (
          <Badge tone="info">Info</Badge>
        )}
      </div>
    </li>
  );
}

function ResolvedRow({ r, onOpen }: { r: FindingRecord; onOpen: Open }) {
  const meta = FINDING_META[r.id];
  return (
    <li className="grid min-h-14 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-2" data-finding={r.id} data-resolved>
      <span className="grid size-9 place-items-center rounded-[10px] bg-success-soft text-success">
        <CheckmarkCircleRegular fontSize={20} aria-label="Resolved" />
      </span>
      <div className="min-w-0">
        <h3 className="truncate text-card font-medium text-muted">{meta.title}</h3>
        <p className="truncate text-secondary text-muted">
          {r.resolvedEvidence ?? "Condition no longer present"}
          {r.lastEvidence ? ` · was: ${r.lastEvidence}` : ""}
        </p>
      </div>
      <div className="flex items-center justify-end gap-2">
        <Badge tone="success">Resolved</Badge>
        {meta.action && (
          <Button variant="ghost" size="sm" onClick={() => onOpen(meta.action!.page, meta.action!.focus)}>
            {meta.action.label}
          </Button>
        )}
      </div>
    </li>
  );
}

function SkeletonRow() {
  return (
    <li aria-hidden className="grid h-14 grid-cols-[2.25rem_1fr_9.5rem] items-center gap-x-4 px-4">
      <Skeleton className="size-9 rounded-[10px]" />
      <div>
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="mt-1.5 h-3.5 w-2/3" />
      </div>
      <Skeleton className="h-8 w-full rounded-[8px]" />
    </li>
  );
}

export function TopFindings({ data, retry, onOpen }: { data: SystemData; retry: (c: Cmd) => void; onOpen: Open }) {
  const [expanded, setExpanded] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const capacity = useCapacity();
  const store = useFindingsStore();
  const loading = SOURCES.some((c) => data[c].status === "loading");
  const failed = SOURCES.filter((c) => data[c].status === "error");
  const ok = <K extends Cmd>(c: K) => {
    const s = data[c];
    return s.status === "ok" ? s.data : undefined;
  };
  const findings = loading
    ? []
    : deriveFindings({
        stability: ok("get_stability"),
        storage: ok("get_storage"),
        hardware: ok("get_hardware"),
        startup: ok("get_startup"),
        security: ok("get_security"),
        system: ok("get_system"),
        anticheat: ok("get_anticheat"),
        gpuPreferences: ok("get_gpu_preferences"),
      }).sort((a, b) => rank[a.severity] - rank[b.severity]);
  const openIds = new Set(findings.map((f) => f.id));
  const resolved = store.resolved.filter((r) => !openIds.has(r.id));
  const shown = expanded ? findings : findings.slice(0, capacity);
  const hiddenCount = findings.length - shown.length;

  return (
    <section aria-labelledby="findings-title" className="min-h-0">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 id="findings-title" className="text-h2 font-semibold tracking-tight">
          Top findings
        </h2>
        {!loading && findings.length > 0 && (
          <span className="text-body text-muted">{findings.length === 1 ? "1 item" : `${findings.length} items`}</span>
        )}
      </div>
      <Card className="overflow-hidden">
        <ul id="findings-list" className="divide-y divide-line" aria-busy={loading}>
          {loading && [0, 1, 2].map((i) => <SkeletonRow key={i} />)}
          {!loading && shown.map((f) => <OpenRow key={f.id} f={f} onOpen={onOpen} />)}
          {!loading && findings.length === 0 && failed.length === 0 && (
            <li className="flex min-h-14 items-center gap-3 px-4 py-2 text-body">
              <span className="grid size-9 place-items-center rounded-[10px] bg-success-soft text-success">
                <CheckmarkCircleRegular fontSize={20} aria-hidden />
              </span>
              <span className="font-medium">No issues found</span>
              <span className="text-muted">in this scan.</span>
            </li>
          )}
        </ul>
        {!loading && hiddenCount > 0 && (
          <button
            onClick={() => setExpanded(true)}
            className="flex h-11 w-full items-center justify-center gap-1 border-t border-line text-body font-medium text-accent hover:bg-subtle"
          >
            Show {hiddenCount} more
          </button>
        )}
        {!loading && expanded && findings.length > capacity && (
          <button
            onClick={() => setExpanded(false)}
            className="flex h-11 w-full items-center justify-center border-t border-line text-body font-medium text-accent hover:bg-subtle"
          >
            Show fewer
          </button>
        )}
        {!loading && resolved.length > 0 && (
          <div className="border-t border-line">
            <button
              onClick={() => setShowResolved((s) => !s)}
              aria-expanded={showResolved}
              className="flex h-11 w-full items-center gap-2 px-4 text-body font-medium text-muted hover:bg-subtle"
            >
              {showResolved ? <ChevronDownRegular fontSize={16} aria-hidden /> : <ChevronRightRegular fontSize={16} aria-hidden />}
              Resolved ({resolved.length})
            </button>
            {showResolved && (
              <ul className="divide-y divide-line border-t border-line">
                {resolved.map((r) => (
                  <ResolvedRow key={r.id} r={r} onOpen={onOpen} />
                ))}
              </ul>
            )}
          </div>
        )}
        {!loading && failed.length > 0 && (
          <div className="flex items-center gap-3 border-t border-line px-4 py-2.5 text-body" role="alert">
            <span className="text-muted">Some checks couldn't run, so this list may be incomplete.</span>
            <button onClick={() => failed.forEach(retry)} className="font-medium text-accent underline-offset-2 hover:underline">
              Try again
            </button>
          </div>
        )}
      </Card>
    </section>
  );
}
