import { useEffect, useMemo, useState } from "react";
import { LockClosedRegular } from "@fluentui/react-icons";
import type { CacheItem, DiskUsage, Drive, SizedItem } from "../types";
import { useSys, value } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { ActionBar } from "../components/ui/action-bar";
import { FindingChip } from "../components/ui/finding-chip";
import { useFindingsStore } from "../lib/findings";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { Progress } from "../components/ui/progress";
import { Tabs } from "../components/ui/tabs";
import { Skeleton } from "../components/ui/skeleton";
import { Dialog } from "../components/ui/dialog";
import { InlineError, LoadingRows } from "../components/Show";
import { useReview } from "../components/Review";
import { formatGB } from "../lib/format";
import { systemDrive } from "../lib/derive";
import { isProtected, PROTECTED_REASON } from "../lib/protected";
import { cn } from "../lib/cn";

/** Three groups: what Lagsmith cleans, what it can move, and what is yours (shown for information only). */
type Tab = "clean" | "move" | "files";

interface Row {
  key: string;
  tab: "dev" | "system" | "move" | "files";
  name: string;
  path: string;
  bytes: number;
  /** Only allow-listed caches can be cleaned. */
  cacheId?: string;
  /** WSL distro name: this row can be moved to another drive. */
  wslDistro?: string;
  locked?: string;
}

function cacheRows(caches: CacheItem[]): Row[] {
  return caches.map((c) => ({
    key: `cache-${c.id}`,
    tab: c.group === "devCache" ? "dev" : "system",
    name: c.name,
    path: c.displayPath,
    bytes: c.bytes,
    cacheId: c.id,
    locked: isProtected(c.name, c.displayPath) ? PROTECTED_REASON : undefined,
  }));
}

function usageRows(u: DiskUsage): Row[] {
  const mk = (tab: Row["tab"], items: SizedItem[], p: string): Row[] =>
    items.map((i) => ({
      key: `${p}-${i.name}`,
      tab,
      name: i.name,
      path: i.displayPath,
      bytes: i.bytes,
      wslDistro: p === "wsl" ? i.name : undefined,
      locked: isProtected(i.name, i.displayPath) ? PROTECTED_REASON : p === "wsl" ? undefined : "Not available yet",
    }));
  return [...mk("move", u.wslDisks, "wsl"), ...mk("move", u.appData, "app"), ...mk("files", u.userFolders, "user")];
}

const sum = (xs: { bytes: number }[]) => xs.reduce((n, x) => n + x.bytes, 0);
const inTab = (r: Row, t: Tab) => (t === "clean" ? r.tab === "dev" || r.tab === "system" : r.tab === t);

/** Asks where to move a WSL distro, then hands off to the review sheet. Rust re-checks every rule. */
function MoveDialog({
  row,
  drives,
  onClose,
  onReview,
}: {
  row: Row | null;
  drives: Drive[];
  onClose: () => void;
  onReview: (distro: string, target: string, bytes: number) => void;
}) {
  // Where the disk is now: a drive letter in its path, else the system drive (paths under %LOCALAPPDATA% are shortened).
  const home = row && /^[A-Za-z]:/.test(row.path) ? row.path.slice(0, 2).toUpperCase() : drives.find((d) => d.isSystem)?.letter;
  const others = drives.filter((d) => d.letter !== home);
  const [target, setTarget] = useState("");
  useEffect(() => {
    if (row) setTarget(others[0] ? `${others[0].letter}\\WSL\\${row.wslDistro}` : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row]);
  const letter = target.trim().slice(0, 2).toUpperCase();
  const drive = drives.find((d) => d.letter === letter);
  const valid = /^[A-Za-z]:\\[^\\/:*?"<>|]+/.test(target.trim());
  const needs = row ? row.bytes + 2 ** 30 : 0;
  const roomy = !drive || drive.freeBytes >= needs;
  return (
    <Dialog open={!!row} onClose={onClose} title="Move WSL distro" className="w-[30rem]">
      {row && (
        <form
          className="p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && roomy) onReview(row.wslDistro!, target.trim(), row.bytes);
          }}
        >
          <h2 className="text-[1.125rem] font-semibold">Move {row.wslDistro} to another drive</h2>
          <p className="mt-1 text-[0.875rem] text-muted">
            Its disk ({formatGB(row.bytes)}) moves to the folder you choose. The folder must be new or empty, on a different drive.
          </p>
          {others.length === 0 ? (
            <p role="status" className="mt-3 text-[0.875rem]">
              No second local drive was found, so there is nowhere to move it.
            </p>
          ) : (
            <>
              <label className="mt-4 block text-[0.8125rem] font-medium" htmlFor="wsl-target">
                Folder
              </label>
              <input
                id="wsl-target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={"D:\\WSL\\Ubuntu"}
                className="mt-1 h-10 w-full rounded-[10px] border border-line bg-surface px-3 text-body"
              />
              <p className="mt-1 text-[0.8125rem] text-muted">
                {others.map((d) => `${d.letter} ${formatGB(d.freeBytes)} free`).join(" · ")}
              </p>
              {!roomy && (
                <p role="alert" className="mt-2 text-[0.8125rem] text-danger">
                  {drive?.letter} doesn't have enough free space (needs about {formatGB(needs)}).
                </p>
              )}
            </>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || !roomy || others.length === 0}>
              Review move
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

const SEGMENTS: { label: string; key: keyof DiskUsage; cls: string }[] = [
  { label: "Installed programs", key: "programs", cls: "bg-data-1" },
  { label: "WSL disks", key: "wslDisks", cls: "bg-data-2" },
  { label: "App data", key: "appData", cls: "bg-data-3" },
  { label: "Your folders", key: "userFolders", cls: "bg-data-4" },
];

/** One stacked bar of the measured folders against the drive's used space, then a legend with the biggest item of each. */
function Filling({ drive }: { drive: Drive | undefined }) {
  const { data, load } = useSys();
  const du = data.get_disk_usage;
  const used = drive ? drive.totalBytes - drive.freeBytes : 0;
  return (
    <div className="border-t border-line pt-3">
      <h3 className="text-body font-medium">What's filling {drive?.letter ?? "C:"}</h3>
      {du.status === "error" ? (
        <InlineError what="disk usage" onRetry={() => load("get_disk_usage")} />
      ) : du.data === undefined ? (
        <div role="status" aria-label="Measuring folders" className="mt-2">
          <Skeleton className="h-3 w-full rounded-full" />
          <p className="mt-2 text-secondary text-muted">Measuring folders. This can take a minute.</p>
        </div>
      ) : (
        (() => {
          const d = du.data!;
          const measured = SEGMENTS.reduce((n, g) => n + sum(d[g.key]), 0);
          const whole = Math.max(used, measured) || 1;
          return (
            <>
              <div role="img" aria-label="Measured folders against used space" className="mt-2 flex h-3 overflow-hidden rounded-full bg-subtle">
                {SEGMENTS.map((g) => (
                  <span key={g.key} className={g.cls} style={{ width: `${(sum(d[g.key]) / whole) * 100}%` }} />
                ))}
              </div>
              <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-x-4 gap-y-2">
                {SEGMENTS.map((g) => {
                  const top = [...d[g.key]].sort((a, b) => b.bytes - a.bytes)[0];
                  return (
                    <li key={g.key} className="min-w-0">
                      <div className="flex items-center justify-between gap-2 text-secondary font-medium">
                        <span className="flex items-center gap-2">
                          <span aria-hidden className={cn("size-2.5 rounded-full", g.cls)} />
                          {g.label}
                        </span>
                        <span className="tnum">{formatGB(sum(d[g.key]))}</span>
                      </div>
                      <p className="truncate pl-[1.125rem] text-caption text-muted" title={top?.displayPath}>
                        {top ? `Largest: ${top.name}, ${formatGB(top.bytes)}` : "None found"}
                      </p>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-caption text-muted">Measured folders only. The rest of the used space is Windows and files not listed here.</p>
            </>
          );
        })()
      )}
    </div>
  );
}

export function StoragePage() {
  const { data, load } = useSys();
  const review = useReview();
  const store = useFindingsStore();
  const [tab, setTab] = useState<Tab>("clean");
  const [moving, setMoving] = useState<Row | null>(null);
  const caches = data.get_caches;
  const usage = data.get_disk_usage;
  const st = data.get_storage;
  const drive = st.status === "ok" ? systemDrive(st.data.drives) : undefined;
  const history = value(data.get_history);

  const rows = useMemo(
    () =>
      [...(caches.data ? cacheRows(caches.data) : []), ...(usage.data ? usageRows(usage.data) : [])].sort((a, b) => b.bytes - a.bytes),
    [caches.data, usage.data],
  );

  // Developer and system caches start selected; Move and Your files never are.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => {
    setSelected(new Set((caches.data ?? []).filter((c) => c.bytes > 0 && !isProtected(c.name, c.displayPath)).map((c) => c.id)));
  }, [caches.data]);

  const chosen = rows.filter((r) => r.cacheId && !r.locked && selected.has(r.cacheId));
  const potential = sum(chosen);
  const visible = rows.filter((r) => inTab(r, tab));
  const count = (t: Tab) => rows.filter((r) => inTab(r, t)).length;
  const pickable = visible.filter((r) => r.cacheId && !r.locked);
  const biggestMove = rows.filter((r) => r.wslDistro && !r.locked).sort((a, b) => b.bytes - a.bytes)[0];
  const lastFreed = history?.find((h) => !h.undone && h.items.some((i) => i.status === "done" && i.freedBytes > 0));
  const diskResolved = store.byId("disk");

  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  const openReview = () => {
    const dev = chosen.filter((r) => r.tab === "dev");
    const sys = chosen.filter((r) => r.tab === "system");
    review({
      title: "Storage cleanup",
      groups: [
        ...(dev.length ? [{ label: "Developer caches", items: dev.map((r) => ({ label: r.name, detail: r.path, bytes: r.bytes })) }] : []),
        ...(sys.length ? [{ label: "System caches", items: sys.map((r) => ({ label: r.name, detail: r.path, bytes: r.bytes })) }] : []),
      ],
      changes: [{ kind: "cleanCaches", ids: chosen.map((r) => r.cacheId!) }],
    });
  };

  const reviewMove = (distro: string, target: string, bytes: number) => {
    setMoving(null);
    review({
      title: `Move ${distro} to another drive`,
      warning: `Lagsmith will shut down ${distro} first (anything running in it stops; save your work). Moving a large disk can take several minutes. You can undo it from History to move it back.`,
      groups: [{ label: "WSL distro to move", items: [{ label: distro, detail: `To ${target}`, bytes }] }],
      changes: [{ kind: "wslMove", distro, target }],
    });
  };

  const loadingList = caches.data === undefined && caches.status !== "error";
  const showNext = tab === "clean" && caches.data !== undefined && visible.length <= 2;

  return (
    <Page title="Storage Cleaner" subtitle="Free up space by clearing caches that refill on their own.">
      <Card className="flex flex-col gap-3 p-4" data-focus-id="c-drive">
        {st.status === "error" ? (
          <InlineError what="storage info" onRetry={() => load("get_storage")} />
        ) : drive ? (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <div className="min-w-[16rem] flex-1">
              <div className="flex items-baseline justify-between gap-3 text-body">
                <span className="font-medium">{drive.letter}</span>
                <span className="tnum text-muted">
                  {formatGB(drive.freeBytes)} free of {formatGB(drive.totalBytes)}
                </span>
              </div>
              <div className="mt-2">
                <Progress
                  value={drive.totalBytes ? 1 - drive.freeBytes / drive.totalBytes : 0}
                  tone={drive.freeBytes / drive.totalBytes < 0.15 ? "warning" : "accent"}
                  label={`${drive.letter} used space`}
                />
              </div>
              {(diskResolved?.state === "resolved" || lastFreed) && (
                <p className="mt-2 flex items-center gap-2 text-secondary text-muted">
                  {diskResolved?.state === "resolved" && <FindingChip state="resolved" />}
                  {diskResolved?.state === "resolved" && diskResolved.resolvedEvidence
                    ? diskResolved.resolvedEvidence
                    : lastFreed
                      ? `Last cleanup freed ${formatGB(lastFreed.items.reduce((n, i) => n + (i.status === "done" ? i.freedBytes : 0), 0))}. ${drive.letter} has ${formatGB(drive.freeBytes)} free now.`
                      : null}
                </p>
              )}
            </div>
            <div className="text-right">
              <div className="tnum text-metric font-semibold" data-testid="potential">
                {caches.data ? formatGB(potential) : "-"}
              </div>
              <div className="text-secondary text-muted">can be freed</div>
            </div>
          </div>
        ) : st.status === "ok" ? (
          <p className="text-body text-muted">No system drive found.</p>
        ) : (
          <Skeleton className="h-10 w-full" />
        )}
        <Filling drive={drive} />
      </Card>

      <Tabs
        label="Storage categories"
        value={tab}
        onChange={setTab}
        items={[
          { id: "clean", label: `Safe to clean (${count("clean")})` },
          { id: "move", label: `Move (${count("move")})` },
          { id: "files", label: `Yours (${count("files")})` },
        ]}
      />

      <Card>
        {tab === "clean" && pickable.length > 0 && (
          <div className="flex min-h-11 items-center justify-between gap-3 border-b border-line px-4 py-1.5">
            <span className="tnum text-body text-muted">{chosen.length} selected</span>
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set(pickable.map((r) => r.cacheId!)))}>
                Select all
              </Button>
              <Button variant="ghost" size="sm" disabled={chosen.length === 0} onClick={() => setSelected(new Set())}>
                Clear
              </Button>
            </div>
          </div>
        )}
        <ul className="divide-y divide-line" aria-label="Storage items" data-focus-id="storage-list">
          {caches.status === "error" && (
            <li>
              <InlineError what="caches" onRetry={() => load("get_caches")} />
            </li>
          )}
          {visible.map((r) => {
            const canPick = !!r.cacheId && !r.locked;
            const inner = (
              <>
                {r.locked === PROTECTED_REASON ? (
                  <span title={r.locked} className="grid size-[1.125rem] place-items-center text-muted">
                    <LockClosedRegular fontSize={16} aria-label={r.locked} />
                  </span>
                ) : canPick ? (
                  <Checkbox label={`Select ${r.name}`} checked={selected.has(r.cacheId!)} onChange={(on) => toggle(r.cacheId!, on)} />
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-card font-medium">{r.name}</div>
                  <div className="truncate text-secondary text-muted" title={r.path}>
                    {r.locked === PROTECTED_REASON
                      ? r.locked
                      : r.tab === "move" && !r.wslDistro
                        ? "Shown for information. Lagsmith can't move this yet."
                        : r.tab === "files"
                          ? "Your files. Lagsmith never cleans these."
                          : r.path}
                  </div>
                </div>
                <span className="tnum text-card">{formatGB(r.bytes)}</span>
                {r.wslDistro && !r.locked && (
                  <Button variant="outline" size="sm" onClick={() => setMoving(r)} aria-label={`Move ${r.wslDistro}`}>
                    Move…
                  </Button>
                )}
                <Badge tone={r.cacheId ? "success" : "neutral"} className="w-16 justify-center">
                  {r.cacheId ? "Safe" : r.tab === "move" ? "Move" : "Yours"}
                </Badge>
              </>
            );
            const cls = "flex min-h-14 items-center gap-3 px-4 py-3";
            return (
              <li key={r.key} data-testid={`row-${r.key}`}>
                {/* The label makes the whole row the click target for the 18 px checkbox. */}
                {canPick ? <label className={cn(cls, "cursor-pointer hover:bg-subtle")}>{inner}</label> : <div className={cls}>{inner}</div>}
              </li>
            );
          })}
          {loadingList && (
            <li>
              <LoadingRows rows={4} />
            </li>
          )}
          {tab !== "clean" && usage.data === undefined && usage.status !== "error" && (
            <li className="px-4 py-3 text-secondary text-muted" role="status">
              Measuring folders…
            </li>
          )}
          {caches.data !== undefined && visible.length === 0 && (tab === "clean" ? true : usage.data !== undefined) && (
            <li className="flex min-h-14 items-center px-4 py-3 text-body text-muted">
              {tab === "clean" ? "Nothing to clean right now." : "Nothing in this category."}
            </li>
          )}
        </ul>
      </Card>

      {showNext && (
        <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" data-testid="storage-next">
          <p className="min-w-0 text-body text-muted">
            {visible.length > 0 ? "Nothing else is safe to clean. " : ""}
            {biggestMove
              ? `The biggest item on ${drive?.letter ?? "C:"} is ${biggestMove.name}, ${formatGB(biggestMove.bytes)}, which can move to another drive.`
              : drive
                ? `${drive.letter} has ${formatGB(drive.freeBytes)} free.`
                : ""}
          </p>
          {biggestMove && (
            <Button variant="outline" size="sm" onClick={() => setTab("move")}>
              Move it
            </Button>
          )}
        </Card>
      )}

      {chosen.length > 0 && tab === "clean" && (
        <ActionBar summary={`${chosen.length} selected, ${formatGB(potential)}`}>
          <Button variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
          <Button onClick={openReview}>{chosen.length === 1 ? "Review 1 item" : `Review ${chosen.length} items`}</Button>
        </ActionBar>
      )}
      <MoveDialog row={moving} drives={st.status === "ok" ? st.data.drives : []} onClose={() => setMoving(null)} onReview={reviewMove} />
    </Page>
  );
}
