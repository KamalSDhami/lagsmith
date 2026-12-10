import { useState } from "react";
import {
  ArrowUndoRegular,
  BroomRegular,
  CalendarRegular,
  CheckmarkCircleRegular,
  ChevronDownRegular,
  HistoryRegular,
  InfoRegular,
  ListRegular,
  PowerRegular,
  SettingsRegular,
  ShieldDismissRegular,
  WrenchRegular,
  XboxControllerRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import type { ChangeSet, FindingRecord } from "../types";
import { useSys } from "../lib/useSystemData";
import { act, errorMessage } from "../lib/api";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Dialog } from "../components/ui/dialog";
import { Select } from "../components/ui/select";
import { Show } from "../components/Show";
import { SetItems, canUndo, freedTotal, movesWsl, useRefreshAfterChange } from "../components/Review";
import { formatSize, formatTime, isoDay, plural } from "../lib/format";
import { FINDING_META, localDay } from "../lib/derive";
import { useFindingsStore } from "../lib/findings";
import { useNav } from "../lib/navContext";
import { cn } from "../lib/cn";

const PAGE = 20;

type Tool = "all" | "cleanup" | "startup" | "gaming" | "repair";
type Kind = "all" | "reversible" | "never";

function category(s: ChangeSet): Exclude<Tool, "all"> {
  const t = s.title.toLowerCase();
  if (/startup/.test(t)) return "startup";
  if (/gam|gpu|power|optimi/.test(t)) return "gaming";
  if (/repair|restore|sfc|dism/.test(t)) return "repair";
  return "cleanup";
}
const TOOL_ICON: Record<Exclude<Tool, "all">, FluentIcon> = {
  cleanup: BroomRegular,
  startup: PowerRegular,
  gaming: XboxControllerRegular,
  repair: WrenchRegular,
};

function dayHeading(iso: string): string {
  const day = localDay(iso);
  const now = new Date();
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  const date = new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  if (day === isoDay(now)) return `Today, ${date}`;
  if (day === isoDay(y)) return `Yesterday, ${date}`;
  return date;
}

/** The finding a change set touched, when the findings store saw that condition clear afterwards. */
function resolvedBy(set: ChangeSet, records: FindingRecord[]): FindingRecord | undefined {
  return records.find((r) => r.state === "resolved" && r.fixAppliedAt && Math.abs(new Date(r.fixAppliedAt).getTime() - new Date(set.time).getTime()) < 1500);
}

const reversible = (s: ChangeSet) => canUndo(s) || s.undone;

function Stat({ icon: Icon, tone, value, label }: { icon: FluentIcon; tone: string; value: React.ReactNode; label: string }) {
  return (
    <Card className="flex items-center gap-4 px-5 py-4">
      <span className={cn("grid size-12 shrink-0 place-items-center rounded-[12px] border border-line bg-raised", tone)}>
        <Icon fontSize={26} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[1.375rem] leading-7 font-semibold">{value}</p>
        <p className="truncate text-body text-muted">{label}</p>
      </div>
    </Card>
  );
}

function SetRow({
  set,
  selected,
  onSelect,
  onUndo,
  resolved,
}: {
  set: ChangeSet;
  selected: boolean;
  onSelect: () => void;
  onUndo: (s: ChangeSet) => void;
  resolved: FindingRecord | undefined;
}) {
  const { go } = useNav();
  const [open, setOpen] = useState(false);
  const freed = freedTotal(set);
  const done = set.items.filter((i) => i.status === "done").length;
  const never = !set.undone && !canUndo(set);
  const Icon = TOOL_ICON[category(set)];
  return (
    <li data-testid={`set-${set.id}`} className={cn("rounded-[12px] border transition-colors", selected ? "border-accent-line bg-accent-soft/60" : "border-transparent")}>
      <div className="flex min-h-14 items-center gap-3 px-3 py-1.5">
        {/* The whole left side selects the set and opens its details. */}
        <button
          onClick={() => {
            onSelect();
            setOpen((o) => !o);
          }}
          aria-expanded={open}
          aria-label={`${open ? "Hide" : "Show"} details for ${set.title}`}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[10px] text-left"
        >
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-[10px] border border-line bg-raised", selected ? "text-success" : "text-accent")}>
            {selected ? <CheckmarkCircleRegular fontSize={22} aria-hidden /> : <Icon fontSize={20} aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="truncate text-card font-semibold">{set.title}</span>
              {set.undone && <Badge tone="neutral">Undone</Badge>}
            </span>
            <span className="block text-secondary text-muted">
              {new Date(set.time).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} · {plural(done, "change", "changes")}
              {freed > 0 ? ` · ${formatSize(freed)} freed` : ""}
            </span>
          </span>
        </button>
        {resolved && (
          <button onClick={() => go(FINDING_META[resolved.id].action?.page ?? "dashboard")} className="shrink-0">
            <Badge tone="success">Resolved: {FINDING_META[resolved.id].title}</Badge>
          </button>
        )}
        {never ? (
          <Badge tone="neutral" className="h-7 px-3 text-secondary">
            Can't be undone
          </Badge>
        ) : !set.undone && !selected ? (
          <Badge tone="success" className="h-7 px-3 text-secondary">
            Reversible
          </Badge>
        ) : null}
        {(selected || never || set.undone) && (
          <Button
            variant="outline"
            size="sm"
            disabled={!canUndo(set)}
            onClick={() => onUndo(set)}
            title={set.undone ? "Already undone" : canUndo(set) ? undefined : "Nothing here can be undone"}
          >
            <ArrowUndoRegular fontSize={16} aria-hidden />
            Undo
          </Button>
        )}
        {!selected && !never && !set.undone && (
          <Button variant="ghost" size="sm" className="sr-only focus:not-sr-only" onClick={() => onUndo(set)}>
            Undo
          </Button>
        )}
        <ChevronDownRegular fontSize={18} aria-hidden className={cn("shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </div>
      {open && (
        <div className="mx-3 mb-2 rounded-[10px] border border-line bg-surface px-4 py-1">
          <SetItems set={set} />
        </div>
      )}
    </li>
  );
}

function Detail({ set, onUndo }: { set: ChangeSet; onUndo: (s: ChangeSet) => void }) {
  const Icon = TOOL_ICON[category(set)];
  const done = set.items.filter((i) => i.status === "done").length;
  return (
    <Card className="sticky top-4 p-5" aria-label="Selected change">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-[12px] border border-line bg-raised text-accent">
          <Icon fontSize={24} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[1.25rem] font-semibold">{set.title}</h2>
          <p className="text-secondary text-muted">
            {formatTime(set.time)} · {plural(done, "change", "changes")}
          </p>
        </div>
        <Badge tone={set.undone ? "neutral" : canUndo(set) ? "success" : "neutral"} className="h-7 px-3 text-secondary">
          {set.undone ? "Undone" : canUndo(set) ? "Reversible" : "Not reversible"}
        </Badge>
      </div>
      <div className="mt-4 rounded-[12px] border border-line bg-raised/50 p-4">
        <div className="flex items-center gap-2.5">
          <ListRegular fontSize={20} className="text-muted" aria-hidden />
          <h3 className="text-body font-semibold">Changes made</h3>
        </div>
        <div className="mt-1">
          <SetItems set={set} />
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <div className="flex items-center gap-2.5">
            <InfoRegular fontSize={20} className="text-warning" aria-hidden />
            <h3 className="text-body font-semibold">About undoing</h3>
          </div>
          <p className="mt-1.5 text-secondary text-muted">
            {canUndo(set)
              ? "This restores the settings Lagsmith changed in this set. Cleared caches can't be restored; they refill on their own."
              : set.undone
                ? "This change set was already undone."
                : "Nothing in this set can be reversed by Lagsmith."}
          </p>
        </div>
      </div>
      <Button size="lg" className="mt-4 w-full" disabled={!canUndo(set)} onClick={() => onUndo(set)}>
        <ArrowUndoRegular fontSize={20} aria-hidden />
        Undo this change
      </Button>
    </Card>
  );
}

export function HistoryPage() {
  const { data, load } = useSys();
  const { go } = useNav();
  const store = useFindingsStore();
  const refresh = useRefreshAfterChange();
  const [confirm, setConfirm] = useState<ChangeSet | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("all");
  const [tool, setTool] = useState<Tool>("all");
  const [shown, setShown] = useState(PAGE);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const doUndo = async () => {
    if (!confirm) return;
    setBusy(true);
    setError(null);
    try {
      await act("undo_change", { id: confirm.id });
      if (movesWsl(confirm)) void load("get_disk_usage");
      setConfirm(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const all = data.get_history.data ?? [];
  const nRev = all.filter(reversible).length;
  const totalFreed = all.filter((x) => !x.undone).reduce((n, x) => n + freedTotal(x), 0);
  const wslNote = !!confirm?.items.some((i) => (i.undo as { kind?: string } | null)?.kind === "wslMove");
  const undoable = confirm ? confirm.items.filter((i) => i.status === "done" && i.undo != null).length : 0;

  const filtered = all.filter(
    (s) => (tool === "all" || category(s) === tool) && (kind === "all" || (kind === "reversible" ? reversible(s) : !reversible(s))),
  );
  const page = filtered.slice(0, shown);
  const selected = filtered.find((s) => s.id === selectedId) ?? filtered[0];
  const groups: { day: string; sets: ChangeSet[] }[] = [];
  for (const s of page) {
    const d = dayHeading(s.time);
    const g = groups.find((x) => x.day === d);
    if (g) g.sets.push(s);
    else groups.push({ day: d, sets: [s] });
  }
  const chip = (k: Kind, label: string) => (
    <button
      key={k}
      onClick={() => {
        setKind(k);
        setShown(PAGE);
      }}
      aria-pressed={kind === k}
      className={cn(
        "inline-flex h-10 items-center rounded-full border px-4 text-body font-medium transition-colors",
        kind === k ? "border-accent-line bg-accent-soft text-accent" : "border-line bg-surface text-ink hover:bg-hover",
      )}
    >
      {label}
    </button>
  );

  return (
    <Page
      title="History & Undo"
      subtitle="Every change Lagsmith makes is listed here and can be undone where Windows allows it."
      aside={
        <Button variant="outline" onClick={() => go("settings", undefined, "history")}>
          <SettingsRegular fontSize={18} aria-hidden />
          App settings
        </Button>
      }
    >
      <div className="grid grid-cols-4 gap-4">
        <Stat icon={HistoryRegular} tone="text-accent" value={all.length} label={totalFreed > 0 ? `Change sets · ${formatSize(totalFreed)} freed` : "Change sets"} />
        <Stat icon={CheckmarkCircleRegular} tone="text-success" value={nRev} label="Reversible" />
        <Stat icon={ShieldDismissRegular} tone="text-muted" value={all.length - nRev} label="Not reversible" />
        <Stat
          icon={CalendarRegular}
          tone="text-muted"
          value={<span className="text-body font-semibold">{all[0] ? formatTime(all[0].time) : "None yet"}</span>}
          label="Last change"
        />
      </div>

      <Show load={data.get_history} what="history" onRetry={() => load("get_history")}>
        {(sets) =>
          sets.length === 0 ? (
            <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-[12px] border border-line bg-raised text-muted">
                  <CheckmarkCircleRegular fontSize={24} aria-hidden />
                </span>
                <p className="text-body">No changes yet. Lagsmith hasn't changed anything on this PC.</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => go("storage")}>
                  Free space in Storage Cleaner
                </Button>
                <Button variant="outline" onClick={() => go("gaming")}>
                  Open Gaming Mode
                </Button>
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)_400px] items-start gap-4">
              <div className="min-w-0">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  {chip("all", `All changes (${all.length})`)}
                  {chip("reversible", `Reversible (${nRev})`)}
                  {chip("never", `Not reversible (${all.length - nRev})`)}
                  <Select<Tool>
                    label="Filter by tool"
                    value={tool}
                    onChange={(t) => {
                      setTool(t);
                      setShown(PAGE);
                    }}
                    className="ml-auto h-10"
                    options={[
                      { value: "all", label: "All tools" },
                      { value: "cleanup", label: "Cleanup" },
                      { value: "startup", label: "Startup" },
                      { value: "gaming", label: "Gaming" },
                      { value: "repair", label: "Repair" },
                    ]}
                  />
                </div>
                <Card className="p-3" aria-label="Change history">
                  {groups.map((g) => (
                    <section key={g.day} className="mb-2 last:mb-0">
                      <h2 className="px-2 pt-1 pb-2 text-body font-semibold">{g.day}</h2>
                      <ul className="space-y-1" aria-label={`Changes ${g.day}`}>
                        {g.sets.map((s) => (
                          <SetRow
                            key={s.id}
                            set={s}
                            selected={selected?.id === s.id}
                            onSelect={() => setSelectedId(s.id)}
                            resolved={resolvedBy(s, store.records)}
                            onUndo={(x) => (setError(null), setConfirm(x))}
                          />
                        ))}
                      </ul>
                    </section>
                  ))}
                  {filtered.length === 0 && <p className="px-2 py-4 text-body text-muted">No changes match this filter.</p>}
                  {filtered.length > shown && (
                    <Button variant="outline" className="mt-2 ml-2" onClick={() => setShown((n) => n + PAGE)}>
                      Show older
                    </Button>
                  )}
                </Card>
              </div>
              {selected && <Detail set={selected} onUndo={(x) => (setError(null), setConfirm(x))} />}
            </div>
          )
        }
      </Show>

      <Dialog open={!!confirm} onClose={() => !busy && setConfirm(null)} title="Confirm undo" className="w-[26rem]">
        {confirm && (
          <div className="p-6">
            <h2 className="text-h2 font-semibold">Undo "{confirm.title}"?</h2>
            <p className="mt-1 text-body text-muted">
              This reverses {plural(undoable, "change", "changes")}. Cleared caches can't be restored; they refill on their own.
              {wslNote && " Undoing a WSL move shuts that distro down first, then moves its disk back."}
            </p>
            {error && (
              <p role="alert" className="mt-3 rounded-[10px] bg-danger-soft px-3 py-2 text-body text-danger">
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirm(null)} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={doUndo} disabled={busy}>
                {busy ? "Undoing…" : `Undo ${plural(undoable, "change", "changes")}`}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </Page>
  );
}
