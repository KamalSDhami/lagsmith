import { useState, type ReactNode } from "react";
import {
  AppsRegular,
  ArrowRightRegular,
  ChevronDownRegular,
  ChevronRightRegular,
  OpenRegular,
  PowerRegular,
  SearchRegular,
  ShieldRegular,
  TextBulletListRegular,
  WarningRegular,
} from "@fluentui/react-icons";
import type { AppCrash, Crash, DumpAnalysis, Stability } from "../../types";
import { Card } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Select } from "../ui/select";
import { act, errorMessage } from "../../lib/api";
import { crashSeverity, localDay, shortCode } from "../../lib/derive";
import { isProtected } from "../../lib/protected";
import { formatTime, plural } from "../../lib/format";
import { cn } from "../../lib/cn";

const RIOT_SUPPORT = "https://support.riotgames.com/hc/en-us";
const APPS_SETTINGS = "ms-settings:appsfeatures";
const SHOWN = 10;

const VANGUARD = /^vgk(\.sys)?$/i;
export const isVgk = (m: string | null | undefined) => !!m && VANGUARD.test(m.trim());
const isGraphicsModule = (m: string) => /^(nv|ig|atik|amdk|dxgk)/i.test(m);
const isVideoTimeout = (c: Crash) => {
  const n = parseInt(c.code, 16);
  return n === 0x116 || n === 0x117;
};

export type EventKind = "blue" | "shutdown" | "app";
export type Ev =
  | { kind: "blue"; ts: number; c: Crash; first: boolean }
  | { kind: "shutdown"; ts: number; date: string; n: number }
  | { kind: "app"; ts: number; a: AppCrash };

/** One list from the three real sources, newest first. Shutdowns only have a date (no time) in the Windows summary we read. */
export function buildEvents(s: Stability, from: string): Ev[] {
  const out: Ev[] = [];
  s.crashes
    .filter((c) => localDay(c.time) >= from)
    .forEach((c) => out.push({ kind: "blue", ts: new Date(c.time).getTime(), c, first: false }));
  for (const d of s.days) {
    const day = d.date.slice(0, 10);
    if (d.unexpectedShutdowns > 0 && day >= from) out.push({ kind: "shutdown", ts: new Date(`${day}T12:00:00`).getTime(), date: day, n: d.unexpectedShutdowns });
  }
  s.appCrashes.filter((a) => localDay(a.time) >= from).forEach((a) => out.push({ kind: "app", ts: new Date(a.time).getTime(), a }));
  out.sort((x, y) => y.ts - x.ts);
  let seen = false;
  for (const e of out) if (e.kind === "blue" && !seen) ((e.first = true), (seen = true));
  return out;
}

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
      <p className="text-body">
        <code className="font-code">{suspect}</code> was named. Update or reinstall the software that installs it.
      </p>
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

const KIND = {
  blue: { bar: "var(--color-danger)", tile: "bg-danger-soft text-danger", Icon: WarningRegular, label: "Blue screen" },
  shutdown: { bar: "var(--color-warning-icon)", tile: "bg-warning-soft text-warning", Icon: PowerRegular, label: "Unexpected shutdown" },
  app: { bar: "var(--color-data-1)", tile: "bg-raised text-data-1", Icon: AppsRegular, label: "App crash" },
} as const;

function Shell({ kind, focusId, children }: { kind: EventKind; focusId?: string; children: ReactNode }) {
  return (
    <li data-focus-id={focusId} className="relative">
      <span className="absolute top-3 bottom-3 left-4 w-[3px] rounded-full" style={{ background: KIND[kind].bar }} aria-hidden />
      {children}
    </li>
  );
}

function Tile({ kind }: { kind: EventKind }) {
  const { Icon, tile } = KIND[kind];
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-[10px]", tile)}>
      <Icon fontSize={22} aria-hidden />
    </span>
  );
}

interface RowCtx {
  analysis: Map<string, DumpAnalysis>;
  analyses: DumpAnalysis[];
  analyzing: boolean;
  onAnalyze: () => void;
  onRepair: () => void;
  onDriver: () => void;
}

function BlueRow({ c, first, ctx }: { c: Crash; first: boolean; ctx: RowCtx }) {
  const [open, setOpen] = useState(first);
  const a = c.dumpFile ? ctx.analysis.get(c.dumpFile.split("\\").pop() ?? "") : undefined;
  const sev = crashSeverity(c);
  return (
    <Shell kind="blue" focusId={first ? "crash-latest" : undefined}>
      <div className="flex min-h-[4.5rem] items-center gap-3 py-2 pr-4 pl-8">
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`${shortCode(c.code)} ${open ? "hide" : "show"} details`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <Tile kind="blue" />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-3">
              <span className="text-card font-semibold tnum">{shortCode(c.code)}</span>
              <span className="truncate text-body" title={c.meaning}>
                {c.meaning || "No description"}
              </span>
            </span>
            <span className="block truncate text-secondary text-muted">
              Blue screen · {formatTime(c.time)}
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
          <Badge tone={sev === "High" ? "danger" : "warning"} className="h-7 px-3 text-secondary">
            {sev}
          </Badge>
          <Button variant="outline" size="sm" className="h-9 px-3" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            How to fix
            {open ? <ChevronDownRegular fontSize={16} aria-hidden /> : <ChevronRightRegular fontSize={16} aria-hidden />}
          </Button>
        </div>
      </div>
      {open && (
        <div className="pr-4 pb-4 pl-[5.25rem]">
          <HowToFix c={c} a={a} analyses={ctx.analyses} analyzing={ctx.analyzing} onAnalyze={ctx.onAnalyze} onRepair={ctx.onRepair} onDriver={ctx.onDriver} />
        </div>
      )}
    </Shell>
  );
}

function ShutdownRow({ date, n }: { date: string; n: number }) {
  const label = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return (
    <Shell kind="shutdown">
      <div className="flex min-h-[4.5rem] items-center gap-3 py-2 pr-4 pl-8">
        <Tile kind="shutdown" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span className="text-card font-semibold">Unexpected shutdown</span>
            {n > 1 && <span className="tnum text-body text-muted">{n} times</span>}
          </span>
          <span className="block truncate text-secondary text-muted">Windows stopped without a normal shutdown · {label} (time not recorded)</span>
        </span>
        <Badge tone="warning" className="h-7 px-3 text-secondary">
          Medium
        </Badge>
      </div>
    </Shell>
  );
}

function AppRow({ a }: { a: AppCrash }) {
  const [open, setOpen] = useState(false);
  return (
    <Shell kind="app">
      <div className="flex min-h-[4.5rem] items-center gap-3 py-2 pr-4 pl-8">
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`${a.app} ${open ? "hide" : "show"} details`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <Tile kind="app" />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-3">
              <span className="truncate text-card font-semibold">{a.app}</span>
              <span className="truncate text-body">
                {a.hang ? (
                  "Stopped responding"
                ) : a.module ? (
                  <>
                    in <code className="font-code text-secondary">{a.module}</code>
                  </>
                ) : (
                  "Faulting module not recorded"
                )}
              </span>
            </span>
            <span className="block truncate text-secondary text-muted">App crash · {formatTime(a.time)}</span>
          </span>
        </button>
        <Badge tone="warning" className="h-7 px-3 text-secondary">
          Medium
        </Badge>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-hidden
          tabIndex={-1}
          className="grid size-9 place-items-center rounded-[10px] text-muted hover:bg-subtle"
        >
          {open ? <ChevronDownRegular fontSize={16} /> : <ChevronRightRegular fontSize={16} />}
        </button>
      </div>
      {open && (
        <div className="pr-4 pb-4 pl-[5.25rem]">
          <div className="rounded-[12px] bg-subtle p-4 text-body">
            <p>
              {a.module ? (
                <>
                  Windows named <code className="font-code">{a.module}</code> as the faulting module.{" "}
                </>
              ) : (
                "Windows did not record a faulting module. "
              )}
              If {a.app} keeps crashing, update or reinstall it.
            </p>
            <div className="mt-3">
              <ExternalButton url={APPS_SETTINGS} variant="outline">
                Open Apps settings
              </ExternalButton>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

export type Filter = "all" | EventKind;
const FILTERS = [
  { value: "all" as const, label: "All events" },
  { value: "blue" as const, label: "Blue screens" },
  { value: "shutdown" as const, label: "Unexpected shutdowns" },
  { value: "app" as const, label: "App crashes" },
];

const matches = (e: Ev, q: string) => {
  const hay =
    e.kind === "blue"
      ? `${shortCode(e.c.code)} ${e.c.code} ${e.c.meaning} ${e.c.dumpFile ?? ""} blue screen`
      : e.kind === "app"
        ? `${e.a.app} ${e.a.module} app crash ${e.a.hang ? "stopped responding" : ""}`
        : "unexpected shutdown";
  return hay.toLowerCase().includes(q);
};

export function EventLog({
  events,
  filter,
  onFilter,
  ctx,
  range,
  stab,
  badge,
}: {
  events: Ev[];
  filter: Filter;
  onFilter: (f: Filter) => void;
  ctx: RowCtx;
  range: number;
  stab: Stability;
  badge?: ReactNode;
}) {
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const needle = q.trim().toLowerCase();
  const list = events.filter((e) => (filter === "all" || e.kind === filter) && (!needle || matches(e, needle)));
  const shown = all ? list : list.slice(0, SHOWN);
  const nothingEver = stab.crashes.length === 0 && stab.appCrashes.length === 0;
  const lastBlue = stab.crashes[0];

  let empty: ReactNode = null;
  if (list.length === 0) {
    if (needle) empty = <p className="px-5 py-6 text-body text-muted">No events match your search.</p>;
    else if (nothingEver && filter !== "shutdown")
      empty = (
        <div className="space-y-1 px-5 py-6 text-body text-muted">
          <p>{filter === "app" ? null : "No blue screens recorded."}</p>
          <p>{filter === "blue" ? null : "No app crashes recorded."}</p>
        </div>
      );
    else if (filter === "blue")
      empty = (
        <p className="px-5 py-6 text-body text-muted">
          No blue screens in the last {range} days.
          {lastBlue ? ` Last one: ${new Date(lastBlue.time).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.` : ""}
        </p>
      );
    else if (filter === "app") empty = <p className="px-5 py-6 text-body text-muted">No app crashes in the last {range} days.</p>;
    else if (filter === "shutdown") empty = <p className="px-5 py-6 text-body text-muted">No unexpected shutdowns in the last {range} days.</p>;
    else empty = <p className="px-5 py-6 text-body text-muted">No events in the last {range} days.</p>;
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-5 pb-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <TextBulletListRegular fontSize={22} className="shrink-0 text-accent" aria-hidden />
          <h2 className="text-[1.0625rem] font-semibold">Event log</h2>
          {badge}
        </div>
        <p className="min-w-0 flex-1 truncate text-secondary text-muted max-[1000px]:hidden">Crashes and shutdowns, newest first.</p>
        <div className="ml-auto flex items-center gap-2">
          <label className="relative block">
            <SearchRegular fontSize={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.currentTarget.value)}
              placeholder="Search events..."
              aria-label="Search events"
              className="h-9 w-[13rem] rounded-[10px] border border-line bg-surface pr-3 pl-9 text-body placeholder:text-muted focus:border-strong focus:outline-none"
            />
          </label>
          <Select<Filter> label="Event type" value={filter} options={FILTERS} onChange={onFilter} className="min-w-[11.5rem]" />
        </div>
      </div>
      <div className="border-t border-line">
        {empty ?? (
          <ul className="divide-y divide-line" aria-label="Events">
            {shown.map((e, i) =>
              e.kind === "blue" ? (
                <BlueRow key={`b-${e.c.time}-${i}`} c={e.c} first={e.first} ctx={ctx} />
              ) : e.kind === "shutdown" ? (
                <ShutdownRow key={`s-${e.date}`} date={e.date} n={e.n} />
              ) : (
                <AppRow key={`a-${e.a.time}-${i}`} a={e.a} />
              ),
            )}
          </ul>
        )}
      </div>
      {list.length > SHOWN && (
        <button
          onClick={() => setAll((v) => !v)}
          className="flex h-11 w-full items-center justify-center border-t border-line text-body font-medium text-accent hover:bg-subtle"
        >
          {all ? "Show fewer" : `Show all ${plural(list.length, "event", "events")}`}
        </button>
      )}
    </Card>
  );
}
