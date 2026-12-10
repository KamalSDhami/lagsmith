import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { ArrowUndoRegular, CheckmarkCircleRegular, DismissCircleRegular, ShieldErrorRegular, SubtractCircleRegular } from "@fluentui/react-icons";
import type { ApplyProgress, ChangeRequest, ChangeSet } from "../types";
import { act, applyChanges, errorMessage } from "../lib/api";
import { useSys } from "../lib/useSystemData";
import { formatSize } from "../lib/format";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";
import { Progress } from "./ui/progress";

export interface ReviewItem {
  label: string;
  detail?: string;
  bytes?: number;
}

export interface ReviewRequest {
  title: string;
  /** Shown above the list in the review step, for changes that need a plain warning (cannot be undone, shuts something down). */
  warning?: string;
  groups: { label: string; items: ReviewItem[] }[];
  changes: ChangeRequest[];
}

type Phase =
  | { kind: "review" }
  | { kind: "working"; what: "apply" | "undo"; progress?: ApplyProgress }
  | { kind: "result"; set: ChangeSet }
  | { kind: "error"; message: string; undo: boolean };

const ReviewContext = createContext<(r: ReviewRequest) => void>(() => {});

/** Opens the review sheet. Every change in the app goes through it. */
export function useReview() {
  return useContext(ReviewContext);
}

/** Undoing a WSL move shuts the distro down, so it is only offered from History & Undo, behind its confirmation. */
export function undoNeedsConfirm(set: ChangeSet): boolean {
  return set.items.some((i) => (i.undo as { kind?: string } | null | undefined)?.kind === "wslMove");
}

export function movesWsl(set: ChangeSet): boolean {
  return set.items.some((i) => i.status === "done" && (i.undo as { kind?: string } | null | undefined)?.kind === "wslMove");
}

/** True when a set has at least one applied item that can be reversed. */
export function canUndo(set: ChangeSet): boolean {
  return !set.undone && set.items.some((i) => i.status === "done" && i.undo !== null && i.undo !== undefined);
}

export function freedTotal(set: ChangeSet): number {
  return set.items.reduce((n, i) => n + (i.status === "done" ? i.freedBytes : 0), 0);
}

/** Re-reads everything an action can change. */
export function useRefreshAfterChange() {
  const { load, data } = useSys();
  const cachesLoaded = data.get_caches.status !== "idle";

  return useCallback(() => {
    void load("get_startup");
    void load("get_system");
    void load("get_storage");
    void load("get_gpu_preferences");
    void load("get_history");
    void load("get_store_apps");
    if (cachesLoaded) void load("get_caches");
  }, [load, cachesLoaded]);
}

const statusIcon = {
  done: <CheckmarkCircleRegular fontSize={20} className="text-success" aria-hidden />,
  skipped: <SubtractCircleRegular fontSize={20} className="text-muted" aria-hidden />,
  failed: <DismissCircleRegular fontSize={20} className="text-danger" aria-hidden />,
};

const statusText = { done: "Done", skipped: "Skipped", failed: "Failed" };

/** A package family name looks like "Publisher.App_8wekyb3d8bbwe". Anything else never becomes a link. */
export function validPfn(p: string | null | undefined): p is string {
  return !!p && /^[A-Za-z0-9.-]{1,100}_[a-z0-9]{13}$/.test(p);
}

export function SetItems({ set }: { set: ChangeSet }) {
  return (
    <ul className="divide-y divide-line">
      {set.items.map((it, i) => (
        <li key={i} className="flex items-start gap-3 py-2">
          <span className="mt-0.5">{statusIcon[it.status]}</span>
          <div className="min-w-0 flex-1">
            <div className="text-body">{it.description}</div>
            {it.detail && <div className="text-secondary text-muted">{it.detail}</div>}
            {it.status === "done" && validPfn(it.reinstallPfn) && (
              <a
                href={`ms-windows-store://pdp/?PFN=${it.reinstallPfn}`}
                className="text-secondary font-medium text-accent hover:underline"
              >
                Reinstall from Microsoft Store
              </a>
            )}
          </div>
          <span className="shrink-0 text-secondary text-muted">{statusText[it.status]}</span>
        </li>
      ))}
    </ul>
  );
}

export function ReviewProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<ReviewRequest | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "review" });
  const refresh = useRefreshAfterChange();
  const { load } = useSys();

  const open = useCallback((r: ReviewRequest) => {
    setReq(r);
    setPhase({ kind: "review" });
  }, []);
  const close = () => {
    if (phase.kind !== "working") setReq(null);
  };

  const apply = async () => {
    if (!req) return;
    setPhase({ kind: "working", what: "apply" });
    try {
      const set = await applyChanges(req.title, req.changes, (progress) => setPhase({ kind: "working", what: "apply", progress }));
      setPhase({ kind: "result", set });
      if (movesWsl(set)) void load("get_disk_usage"); // the slow folder walk only when a disk actually moved
    } catch (e) {
      setPhase({ kind: "error", message: errorMessage(e), undo: false });
    } finally {
      refresh();
    }
  };

  const undo = async (set: ChangeSet) => {
    setPhase({ kind: "working", what: "undo" });
    try {
      const after = await act("undo_change", { id: set.id });
      setPhase({ kind: "result", set: after });
    } catch (e) {
      setPhase({ kind: "error", message: errorMessage(e), undo: true });
    } finally {
      refresh();
    }
  };

  /** 0..1. By bytes when the review knows sizes (cache cleans), else by step. Held under 100% until the result arrives. */
  const fraction = (p: ApplyProgress | undefined) => {
    if (!p) return 0;
    const done = bytes > 0 ? p.bytes / bytes : (p.step - 1) / Math.max(1, p.steps);
    return Math.min(0.99, Math.max(0, done));
  };

  const count = req?.groups.reduce((n, g) => n + g.items.length, 0) ?? 0;
  const bytes = req?.groups.reduce((n, g) => n + g.items.reduce((m, i) => m + (i.bytes ?? 0), 0), 0) ?? 0;
  const heading =
    phase.kind === "result" ? (phase.set.undone ? "Changes undone" : "Results") : req ? `Review: ${req.title}` : "Review";

  return (
    <ReviewContext.Provider value={open}>
      {children}
      <Dialog open={!!req} onClose={close} title={heading}>
        {req && (
          <div className="flex max-h-[calc(100vh-4rem)] flex-col">
            <div className="border-b border-line px-6 pt-5 pb-4">
              <h2 className="text-h2 font-semibold">{heading}</h2>
              {phase.kind === "review" && (
                <p className="mt-0.5 text-body text-muted">
                  {count === 1 ? "1 change" : `${count} changes`}
                  {bytes > 0 && `, ${formatSize(bytes)} to free`}. Nothing changes until you apply.
                </p>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-3">
              {(phase.kind === "review" || phase.kind === "working") && (
                <div className="space-y-3" aria-busy={phase.kind === "working"}>
                  {req.warning && (
                    <p role="note" className="rounded-[12px] bg-warning-soft px-4 py-3 text-body">
                      {req.warning}
                    </p>
                  )}
                  {req.groups.map((g) => (
                    <section key={g.label}>
                      <h3 className="text-secondary font-medium text-muted">{g.label}</h3>
                      <ul className="mt-1 divide-y divide-line">
                        {g.items.map((i, k) => (
                          <li key={k} className="flex items-baseline justify-between gap-4 py-2 text-body">
                            <div className="min-w-0">
                              <div>{i.label}</div>
                              {i.detail && <div className="truncate text-secondary text-muted">{i.detail}</div>}
                            </div>
                            {i.bytes !== undefined && <span className="shrink-0 tabular-nums">{formatSize(i.bytes)}</span>}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}

              {phase.kind === "result" && (
                <div data-testid="results">
                  <SetItems set={phase.set} />
                  {freedTotal(phase.set) > 0 && (
                    <p className="mt-2 text-body">
                      Space freed: <span className="font-semibold">{formatSize(freedTotal(phase.set))}</span>
                    </p>
                  )}
                </div>
              )}

              {phase.kind === "error" && (
                <div role="alert" className="flex gap-3 rounded-[12px] bg-danger-soft p-4">
                  <ShieldErrorRegular fontSize={20} className="shrink-0 text-danger" aria-hidden />
                  <div>
                    <p className="text-card font-semibold text-danger">
                      {phase.undo ? "Undo didn't run" : "Lagsmith didn't apply these changes"}
                    </p>
                    <p className="mt-1 text-body text-ink">{phase.message}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-3">
              {phase.kind === "review" && (
                <>
                  <Button variant="outline" onClick={close}>
                    Cancel
                  </Button>
                  <Button onClick={apply}>Apply changes</Button>
                </>
              )}
              {phase.kind === "working" && phase.what === "undo" && (
                <span className="text-body text-muted" role="status">
                  Undoing…
                </span>
              )}
              {phase.kind === "working" && phase.what === "apply" && (
                <div className="w-full space-y-1.5" data-testid="apply-progress">
                  <div className="flex items-baseline gap-3 text-body">
                    <span className="min-w-0 flex-1 truncate" role="status">
                      {phase.progress?.label ?? "Starting…"}
                      {phase.progress && phase.progress.steps > 1 && (
                        <span className="text-muted">
                          {" "}
                          · step {phase.progress.step} of {phase.progress.steps}
                        </span>
                      )}
                    </span>
                    <span className="tnum shrink-0 text-muted">{Math.round(fraction(phase.progress) * 100)}%</span>
                  </div>
                  <Progress value={fraction(phase.progress)} label={`${req.title} progress`} />
                </div>
              )}
              {phase.kind === "result" && (
                <>
                  {canUndo(phase.set) && undoNeedsConfirm(phase.set) && (
                    <span className="mr-auto text-secondary text-muted">
                      To undo, use History & Undo. It shuts the distro down first and asks you to confirm.
                    </span>
                  )}
                  {canUndo(phase.set) && !undoNeedsConfirm(phase.set) && (
                    <Button variant="outline" onClick={() => undo(phase.set)}>
                      <ArrowUndoRegular fontSize={16} aria-hidden />
                      Undo
                    </Button>
                  )}
                  <Button onClick={close}>Close</Button>
                </>
              )}
              {phase.kind === "error" && <Button onClick={close}>Close</Button>}
            </div>
          </div>
        )}
      </Dialog>
    </ReviewContext.Provider>
  );
}
