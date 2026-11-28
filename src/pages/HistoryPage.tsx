import { useState } from "react";
import { ArrowUndoRegular, CheckmarkCircleRegular, ChevronDownRegular } from "@fluentui/react-icons";
import type { ChangeSet, FindingRecord } from "../types";
import { useSys } from "../lib/useSystemData";
import { act, errorMessage } from "../lib/api";
import { Page, SectionTitle } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Dialog } from "../components/ui/dialog";
import { Tabs } from "../components/ui/tabs";
import { SummaryStrip } from "../components/ui/summary-strip";
import { Show } from "../components/Show";
import { SetItems, canUndo, freedTotal, movesWsl, useRefreshAfterChange } from "../components/Review";
import { formatGB, formatTime, isoDay, plural } from "../lib/format";
import { FINDING_META, localDay } from "../lib/derive";
import { useFindingsStore } from "../lib/findings";
import { useNav } from "../lib/navContext";
import { cn } from "../lib/cn";

const PAGE = 20;
const FILTER_FROM = 15;

type Filter = "all" | "cleanup" | "startup" | "gaming" | "repair";
function category(s: ChangeSet): Exclude<Filter, "all"> {
  const t = s.title.toLowerCase();
  if (/startup/.test(t)) return "startup";
  if (/gam|gpu|power|optimi/.test(t)) return "gaming";
  if (/repair|restore|sfc|dism/.test(t)) return "repair";
  return "cleanup";
}

function dayHeading(iso: string): string {
  const day = localDay(iso);
  const now = new Date();
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (day === isoDay(now)) return "Today";
  if (day === isoDay(y)) return "Yesterday";
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** The finding a change set touched, when the findings store saw that condition clear afterwards. */
function resolvedBy(set: ChangeSet, records: FindingRecord[]): FindingRecord | undefined {
  return records.find((r) => r.state === "resolved" && r.fixAppliedAt && Math.abs(new Date(r.fixAppliedAt).getTime() - new Date(set.time).getTime()) < 1500);
}

function SetRow({
  set,
  onUndo,
  resolved,
}: {
  set: ChangeSet;
  onUndo: (s: ChangeSet) => void;
  resolved: FindingRecord | undefined;
}) {
  const { go } = useNav();
  const [open, setOpen] = useState(false);
  const freed = freedTotal(set);
  const done = set.items.filter((i) => i.status === "done").length;
  const never = !set.undone && !canUndo(set);
  return (
    <li data-testid={`set-${set.id}`}>
      <div className="flex min-h-14 items-center gap-3 px-4 py-2">
        {/* The whole left side is the expand button, not just the chevron. */}
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`${open ? "Hide" : "Show"} details for ${set.title}`}
          className="-ml-2 flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[10px] px-2 text-left hover:bg-subtle"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-success-soft text-success">
            <CheckmarkCircleRegular fontSize={20} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="truncate text-card font-medium">{set.title}</span>
              {set.undone && <Badge tone="neutral">Undone</Badge>}
              {never && <Badge tone="neutral">Can't be undone</Badge>}
            </span>
            <span className="block text-secondary text-muted">
              {formatTime(set.time)}, {plural(done, "change", "changes")}
              {freed > 0 ? `, ${formatGB(freed)} freed` : ""}
            </span>
          </span>
          <ChevronDownRegular fontSize={16} aria-hidden className={cn("shrink-0 transition-transform", open && "rotate-180")} />
        </button>
        {resolved && (
          <button onClick={() => go(FINDING_META[resolved.id].action?.page ?? "dashboard")} className="shrink-0">
            <Badge tone="success">Resolved: {FINDING_META[resolved.id].title}</Badge>
          </button>
        )}
        {never && <span className="hidden shrink-0 text-secondary text-muted sm:inline">Nothing to undo</span>}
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
      </div>
      {open && (
        <div className="border-t border-line bg-subtle px-4 py-1">
          <SetItems set={set} />
        </div>
      )}
    </li>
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
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);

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
  const totalFreed = all.filter((x) => !x.undone).reduce((n, x) => n + freedTotal(x), 0);
  const resolvedCount = store.resolved.length;
  const wslNote = !!confirm?.items.some((i) => (i.undo as { kind?: string } | null)?.kind === "wslMove");
  const undoable = confirm ? confirm.items.filter((i) => i.status === "done" && i.undo != null).length : 0;

  const filtered = all.filter((s) => filter === "all" || category(s) === filter);
  const page = filtered.slice(0, shown);
  const groups: { day: string; sets: ChangeSet[] }[] = [];
  for (const s of page) {
    const d = dayHeading(s.time);
    const g = groups.find((x) => x.day === d);
    if (g) g.sets.push(s);
    else groups.push({ day: d, sets: [s] });
  }

  return (
    <Page title="History & Undo" subtitle="Every change Lagsmith makes is listed here and can be undone where Windows allows it.">
      {all.length > 0 && (
        <SummaryStrip
          items={[
            ...(totalFreed > 0 ? [{ label: "freed in total", value: formatGB(totalFreed) }] : []),
            { label: all.length === 1 ? "change set" : "change sets", value: all.length },
            ...(resolvedCount > 0 ? [{ label: resolvedCount === 1 ? "finding resolved" : "findings resolved", value: resolvedCount }] : []),
          ]}
        />
      )}
      {all.length > FILTER_FROM && (
        <Tabs
          label="Filter history"
          value={filter}
          onChange={(f) => {
            setFilter(f);
            setShown(PAGE);
          }}
          items={[
            { id: "all", label: "All" },
            { id: "cleanup", label: "Cleanup" },
            { id: "startup", label: "Startup" },
            { id: "gaming", label: "Gaming" },
            { id: "repair", label: "Repair" },
          ]}
        />
      )}
      <Show load={data.get_history} what="history" onRetry={() => load("get_history")}>
        {(sets) =>
          sets.length === 0 ? (
            <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-[12px] bg-subtle text-muted">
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
            <div className="flex flex-col gap-6" aria-label="Change history">
              {groups.map((g) => (
                <section key={g.day}>
                  <SectionTitle>{g.day}</SectionTitle>
                  <Card>
                    <ul className="divide-y divide-line" aria-label={`Changes ${g.day}`}>
                      {g.sets.map((s) => (
                        <SetRow key={s.id} set={s} resolved={resolvedBy(s, store.records)} onUndo={(x) => (setError(null), setConfirm(x))} />
                      ))}
                    </ul>
                  </Card>
                </section>
              ))}
              {filtered.length > shown && (
                <div>
                  <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>
                    Show older
                  </Button>
                </div>
              )}
              {filtered.length === 0 && <p className="text-body text-muted">No changes in this category.</p>}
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
