import { useEffect, useMemo, useState } from "react";
import {
  AppsRegular,
  ArrowClockwiseRegular,
  BoxRegular,
  BroomRegular,
  ChevronRightRegular,
  CheckmarkCircleFilled,
  CheckboxCheckedRegular,
  CodeRegular,
  DatabaseRegular,
  DeleteRegular,
  FlashRegular,
  FolderRegular,
  HardDriveRegular,
  LayerRegular,
  LockClosedRegular,
  MoreHorizontalRegular,
  PersonRegular,
  PlayRegular,
  ArrowUndoRegular,
  SparkleRegular,
  TextBulletListRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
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
import { Select } from "../components/ui/select";
import { Skeleton } from "../components/ui/skeleton";
import { Dialog } from "../components/ui/dialog";
import { Bar, IconTile } from "../components/ui/viz";
import { InlineError, LoadingRows } from "../components/Show";
import { useReview } from "../components/Review";
import { Hint, IconTabs, SideHead } from "../components/v3/storage-parts";
import { formatGB, formatSize } from "../lib/format";
import { systemDrive } from "../lib/derive";
import { isProtected, PROTECTED_REASON } from "../lib/protected";
import { cn } from "../lib/cn";

/** What Lagsmith cleans, what it only shows (large items), what is yours, and everything together. */
type Tab = "clean" | "large" | "files" | "all";

interface Row {
  key: string;
  tab: "dev" | "system" | "large" | "files";
  icon: FluentIcon;
  name: string;
  path: string;
  bytes: number;
  /** Only allow-listed caches can be cleaned. */
  cacheId?: string;
  /** WSL distro name: this row can be moved to another drive. */
  wslDistro?: string;
  /** Installed programs are listed for information. */
  program?: boolean;
  locked?: string;
}

/** Lagsmith runs without admin rights, and Windows only lets admins delete its update downloads. */
const ADMIN_REASON = "Needs admin rights. Clear it in Windows Settings > System > Storage > Temporary files.";

function cacheRows(caches: CacheItem[]): Row[] {
  return caches.map((c) => ({
    key: `cache-${c.id}`,
    tab: c.group === "devCache" ? "dev" : "system",
    icon: c.group === "devCache" ? BoxRegular : DeleteRegular,
    name: c.name,
    path: c.displayPath,
    bytes: c.bytes,
    cacheId: c.id,
    locked: isProtected(c.name, c.displayPath) ? PROTECTED_REASON : c.id === "wu" ? ADMIN_REASON : undefined,
  }));
}

function usageRows(u: DiskUsage): Row[] {
  const mk = (tab: Row["tab"], items: SizedItem[], p: string, icon: FluentIcon): Row[] =>
    items.map((i) => ({
      key: `${p}-${i.name}`,
      tab,
      icon,
      name: i.name,
      path: i.displayPath,
      bytes: i.bytes,
      wslDistro: p === "wsl" ? i.name : undefined,
      program: p === "prog" || undefined,
      locked: isProtected(i.name, i.displayPath) ? PROTECTED_REASON : p === "wsl" ? undefined : "Not available yet",
    }));
  return [
    ...mk("large", u.wslDisks, "wsl", DatabaseRegular),
    ...mk("large", u.programs, "prog", AppsRegular),
    ...mk("large", u.appData, "app", FolderRegular),
    ...mk("files", u.userFolders, "user", PersonRegular),
  ];
}

const sum = (xs: { bytes: number }[]) => xs.reduce((n, x) => n + x.bytes, 0);
const inTab = (r: Row, t: Tab) => (t === "all" ? true : t === "clean" ? r.tab === "dev" || r.tab === "system" : r.tab === t);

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
                className="mt-1 h-9 w-full rounded-[10px] border border-line bg-surface px-3 text-body"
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

interface Segment {
  label: string;
  key: keyof DiskUsage;
  icon: FluentIcon;
  /** Bar colour and the tint of its icon. */
  cls: string;
  ink: string;
}
const SEGMENTS: Segment[] = [
  { label: "Installed programs", key: "programs", icon: AppsRegular, cls: "bg-data-1", ink: "text-data-1" },
  { label: "WSL disks", key: "wslDisks", icon: DatabaseRegular, cls: "bg-data-2", ink: "text-data-2" },
  { label: "App data", key: "appData", icon: FolderRegular, cls: "bg-data-3", ink: "text-data-3" },
  { label: "Your folders", key: "userFolders", icon: PersonRegular, cls: "bg-data-4", ink: "text-muted" },
];

/**
 * What's filling the system drive: the four measured folder groups, and "Other (Windows)" = used space minus those.
 * Percentages are of the drive's size. Each tile names its largest item.
 */
function Filling({ drive }: { drive: Drive }) {
  const { data, load } = useSys();
  const du = data.get_disk_usage;
  const used = drive.totalBytes - drive.freeBytes;
  const total = drive.totalBytes || 1;
  const pct = (b: number) => `${Math.round((b / total) * 100)}%`;
  return (
    <Card className="p-5">
      {du.status === "error" ? (
        <>
          <h2 className="text-[1.0625rem] font-semibold">What's filling {drive.letter}</h2>
          <InlineError what="disk usage" onRetry={() => load("get_disk_usage")} />
        </>
      ) : du.data === undefined ? (
        <div role="status" aria-label="Measuring folders">
          <h2 className="text-[1.0625rem] font-semibold">What's filling {drive.letter}</h2>
          <Skeleton className="mt-3 h-3 w-full rounded-full" />
          <p className="mt-2 text-secondary text-muted">Measuring folders. This can take a minute.</p>
        </div>
      ) : (
        (() => {
          const d = du.data!;
          const measured = SEGMENTS.reduce((n, g) => n + sum(d[g.key]), 0);
          const other = Math.max(0, used - measured);
          return (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <h2 className="flex items-center gap-2 text-[1.0625rem] font-semibold">
                  What's filling {drive.letter}
                  <Hint text="Folders Lagsmith measured. Other (Windows) is the rest of the used space: Windows itself and files not listed here." />
                </h2>
                <div role="img" aria-label="Measured folders against drive size" className="flex h-3 min-w-[10rem] flex-1 overflow-hidden rounded-full bg-raised">
                  {SEGMENTS.map((g) => (
                    <span key={g.key} className={g.cls} style={{ width: `${(sum(d[g.key]) / total) * 100}%` }} />
                  ))}
                  <span className="bg-strong" style={{ width: `${(other / total) * 100}%` }} />
                </div>
              </div>
              <ul className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-x-4 gap-y-4">
                {SEGMENTS.map((g) => {
                  const top = [...d[g.key]].sort((a, b) => b.bytes - a.bytes)[0];
                  const bytes = sum(d[g.key]);
                  return (
                    <li key={g.key} className="flex min-w-0 items-start gap-2.5">
                      <IconTile icon={g.icon} size="sm" tone="muted" className={cn("mt-0.5 bg-subtle!", g.ink)} />
                      <div className="min-w-0">
                        <p className="truncate text-secondary font-medium">{g.label}</p>
                        <p className="tnum text-secondary text-muted">
                          {formatGB(bytes)} ({pct(bytes)})
                        </p>
                        <p className="truncate text-caption text-muted" title={top?.displayPath}>
                          {top ? `Largest: ${top.name}` : "None found"}
                        </p>
                      </div>
                    </li>
                  );
                })}
                <li className="flex min-w-0 items-start gap-2.5">
                  <IconTile icon={MoreHorizontalRegular} size="sm" tone="muted" className="mt-0.5 bg-subtle!" />
                  <div className="min-w-0">
                    <p className="truncate text-secondary font-medium">Other (Windows)</p>
                    <p className="tnum text-secondary text-muted">
                      {formatGB(other)} ({pct(other)})
                    </p>
                    <p className="truncate text-caption text-muted">Not measured</p>
                  </div>
                </li>
              </ul>
            </>
          );
        })()
      )}
    </Card>
  );
}

const clock = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function StoragePage() {
  const { data, load } = useSys();
  const review = useReview();
  const store = useFindingsStore();
  const [tab, setTab] = useState<Tab>("clean");
  const [moving, setMoving] = useState<Row | null>(null);
  const [letter, setLetter] = useState<string | null>(null);
  const caches = data.get_caches;
  const usage = data.get_disk_usage;
  const st = data.get_storage;
  const drives = st.status === "ok" ? st.data.drives : [];
  const sysDrive = st.status === "ok" ? systemDrive(drives) : undefined;
  const drive = drives.find((d) => d.letter === letter) ?? sysDrive;
  const onSystem = !!drive && drive.letter === sysDrive?.letter;
  const history = value(data.get_history);

  // "Last scan" is when this page's cache list was last read. Stamped when a read finishes, never at render.
  const [scannedAt, setScannedAt] = useState<Date | null>(null);
  useEffect(() => {
    if (caches.data) setScannedAt(new Date());
  }, [caches.data]);
  const scanning = caches.status === "loading" || usage.status === "loading" || st.status === "loading";
  const rescan = () => {
    void load("get_storage");
    void load("get_caches");
    void load("get_disk_usage");
  };

  const rows = useMemo(
    () =>
      [...(caches.data ? cacheRows(caches.data) : []), ...(usage.data ? usageRows(usage.data) : [])].sort((a, b) => b.bytes - a.bytes),
    [caches.data, usage.data],
  );

  // Every cache Lagsmith may clean starts selected; large items and your files never are.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => {
    setSelected(new Set(cacheRows(caches.data ?? []).filter((r) => r.bytes > 0 && !r.locked).map((r) => r.cacheId!)));
  }, [caches.data]);

  const cleanable = rows.filter((r) => r.cacheId && !r.locked && r.bytes > 0);
  const canBeFreed = sum(cleanable);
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

  /** Always built from the rows it is given, so a button that selects and reviews in one click never uses stale state. */
  const openReview = (list: Row[]) => {
    const dev = list.filter((r) => r.tab === "dev");
    const sys = list.filter((r) => r.tab === "system");
    review({
      title: "Storage cleanup",
      groups: [
        ...(dev.length ? [{ label: "Developer caches", items: dev.map((r) => ({ label: r.name, detail: r.path, bytes: r.bytes })) }] : []),
        ...(sys.length ? [{ label: "System caches", items: sys.map((r) => ({ label: r.name, detail: r.path, bytes: r.bytes })) }] : []),
      ],
      changes: [{ kind: "cleanCaches", ids: list.map((r) => r.cacheId!) }],
    });
  };

  const quickClean = () => {
    setSelected(new Set(cleanable.map((r) => r.cacheId!)));
    openReview(cleanable);
  };

  /** A suggestion selects one real group of caches, then the user reviews. */
  const suggest = (group: Row["tab"]) => {
    const ids = cleanable.filter((r) => r.tab === group).map((r) => r.cacheId!);
    setSelected(new Set(ids));
    setTab("clean");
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

  const devRows = cleanable.filter((r) => r.tab === "dev");
  const sysRows = cleanable.filter((r) => r.tab === "system");
  const loadingList = caches.data === undefined && caches.status !== "error";
  const showNext = tab === "clean" && caches.data !== undefined && visible.length <= 2;
  const used = drive ? drive.totalBytes - drive.freeBytes : 0;
  const lowSpace = !!drive && drive.freeBytes / drive.totalBytes < 0.15;

  return (
    <Page title="Storage Cleaner" subtitle="Free up space by clearing caches that refill on their own.">
      <div className="@container flex flex-col gap-4">
        <div className="grid items-start gap-4 @[58rem]:grid-cols-[minmax(0,1fr)_19.5rem]">
          {/* Left: drive, what fills it, the list */}
          <div className="flex min-w-0 flex-col gap-4">
            <div data-focus-id="c-drive" className="grid gap-4 @[48rem]:grid-cols-[15rem_minmax(0,1fr)]">
              {st.status === "error" ? (
                <Card className="@[48rem]:col-span-2">
                  <InlineError what="storage info" onRetry={() => load("get_storage")} />
                </Card>
              ) : drive ? (
                <>
                  <Card className="flex items-center gap-3 p-4">
                    <IconTile icon={HardDriveRegular} tone="muted" size="lg" />
                    <div className="min-w-0 flex-1">
                      <Select
                        label="Drive"
                        value={drive.letter}
                        onChange={setLetter}
                        className="h-6! w-full min-w-0! border-0! bg-transparent! pr-0! pl-0! text-card! font-semibold hover:bg-transparent!"
                        options={drives.map((d) => ({ value: d.letter, label: d.isSystem ? `${d.letter} System` : d.letter }))}
                      />
                      <p className="tnum truncate text-secondary text-muted">
                        {formatGB(drive.freeBytes)} free of {formatGB(drive.totalBytes)}
                      </p>
                    </div>
                  </Card>
                  <Card className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
                    <div className="min-w-[14rem] flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="tnum text-body text-muted">
                          <span className="text-[1.375rem] leading-7 font-semibold text-ink">{formatGB(used)}</span> used of {formatGB(drive.totalBytes)}
                        </p>
                        <p className="tnum text-body text-muted">{formatGB(drive.freeBytes)} free</p>
                      </div>
                      <Bar value={drive.totalBytes ? used / drive.totalBytes : 0} tone={lowSpace ? "warning" : "data"} label={`${drive.letter} used space`} className="mt-2.5 h-2.5" />
                      {onSystem && (diskResolved?.state === "resolved" || lastFreed) && (
                        <p className="mt-2 flex items-center gap-2 text-secondary text-muted">
                          {diskResolved?.state === "resolved" && <FindingChip state="resolved" />}
                          {diskResolved?.state === "resolved" && diskResolved.resolvedEvidence
                            ? diskResolved.resolvedEvidence
                            : lastFreed
                              ? `Last cleanup freed ${formatSize(lastFreed.items.reduce((n, i) => n + (i.status === "done" ? i.freedBytes : 0), 0))}. ${drive.letter} has ${formatGB(drive.freeBytes)} free now.`
                              : null}
                        </p>
                      )}
                    </div>
                    {onSystem && (
                      <div className="rounded-[12px] border border-accent-line bg-accent-soft px-4 py-2 text-center">
                        <div className="tnum text-[1.375rem] leading-7 font-semibold" data-testid="potential">
                          {caches.data ? formatSize(canBeFreed) : "-"}
                        </div>
                        <div className="text-secondary text-accent">can be freed</div>
                      </div>
                    )}
                  </Card>
                </>
              ) : st.status === "ok" ? (
                <Card className="p-4 @[48rem]:col-span-2">
                  <p className="text-body text-muted">No system drive found.</p>
                </Card>
              ) : (
                <Skeleton className="h-[5.5rem] w-full @[48rem]:col-span-2" />
              )}
            </div>

            {drive && !onSystem && (
              <Card className="p-5">
                <p className="text-body text-muted">
                  Caches and the folder breakdown are measured on the system drive ({sysDrive?.letter}). {drive.letter} shows its used space only.
                </p>
                {sysDrive && (
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => setLetter(sysDrive.letter)}>
                    Back to {sysDrive.letter}
                  </Button>
                )}
              </Card>
            )}

            {onSystem && drive && <Filling drive={drive} />}

            {(onSystem || !drive) && (
              <>
                <IconTabs
                  label="Storage categories"
                  value={tab}
                  onChange={setTab}
                  items={[
                    { id: "clean", label: `Safe to clean (${count("clean")})`, icon: BroomRegular },
                    { id: "large", label: `Large files (${count("large")})`, icon: DatabaseRegular },
                    { id: "files", label: `Yours (${count("files")})`, icon: PersonRegular },
                    { id: "all", label: `All items (${count("all")})`, icon: TextBulletListRegular },
                  ]}
                />

                <Card>
                  {pickable.length > 0 && (
                    <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4 py-1.5">
                      <span className="tnum text-body font-medium">
                        {chosen.length === 1 ? "1 item selected" : `${chosen.length} items selected`} · {formatSize(potential)}
                      </span>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setSelected(new Set(pickable.map((r) => r.cacheId!)))}>
                          <CheckboxCheckedRegular fontSize={16} aria-hidden />
                          Select all
                        </Button>
                        <Button variant="ghost" size="sm" disabled={chosen.length === 0} onClick={() => setSelected(new Set())}>
                          <ArrowUndoRegular fontSize={16} aria-hidden />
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
                      const Icon = r.icon;
                      const inner = (
                        <>
                          {r.locked === PROTECTED_REASON ? (
                            <span title={r.locked} className="grid size-[1.125rem] place-items-center text-muted">
                              <LockClosedRegular fontSize={16} aria-label={r.locked} />
                            </span>
                          ) : canPick ? (
                            <Checkbox label={`Select ${r.name}`} checked={selected.has(r.cacheId!)} onChange={(on) => toggle(r.cacheId!, on)} />
                          ) : (
                            <span className="size-[1.125rem] shrink-0" aria-hidden />
                          )}
                          <IconTile icon={Icon} size="sm" tone="muted" className="size-9!" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-card font-medium">{r.name}</div>
                            <div className="truncate text-secondary text-muted" title={r.path}>
                              {r.locked === PROTECTED_REASON || (r.cacheId && r.locked)
                                ? r.locked
                                : r.program
                                  ? "Installed program. Shown for information."
                                  : r.tab === "large" && !r.wslDistro
                                    ? "Shown for information. Lagsmith can't move this yet."
                                    : r.tab === "files"
                                      ? "Your files. Lagsmith never cleans these."
                                      : r.path}
                            </div>
                          </div>
                          <span className="tnum text-card">{formatSize(r.bytes)}</span>
                          {r.wslDistro && !r.locked && (
                            <Button variant="outline" size="sm" onClick={() => setMoving(r)} aria-label={`Move ${r.wslDistro}`}>
                              Move…
                            </Button>
                          )}
                          <Badge tone={r.cacheId && !r.locked ? "success" : "neutral"} className="w-16 justify-center">
                            {r.cacheId ? (r.locked ? "Admin" : "Safe") : r.tab === "large" ? (r.wslDistro ? "Move" : "Large") : "Yours"}
                          </Badge>
                        </>
                      );
                      const cls = "flex min-h-[3.75rem] items-center gap-3 px-4 py-2";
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
                      <Button variant="outline" size="sm" onClick={() => setTab("large")}>
                        Move it
                      </Button>
                    )}
                  </Card>
                )}
              </>
            )}
          </div>

          {/* Right: last scan, quick clean, suggestions */}
          {(onSystem || !drive) && (
            <div className="flex min-w-0 flex-col gap-4">
              <Card className="flex items-center gap-3 p-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-success-soft text-success">
                  <CheckmarkCircleFilled fontSize={24} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-card font-semibold">Last scan</p>
                  <p className="truncate text-secondary text-muted">{scannedAt ? `Today, ${clock(scannedAt)}` : scanning ? "Scanning" : "Not scanned yet"}</p>
                </div>
                <Button variant="outline" onClick={rescan} disabled={scanning}>
                  <ArrowClockwiseRegular fontSize={18} aria-hidden />
                  Rescan
                </Button>
              </Card>

              <Card className="p-5" aria-labelledby="quick-title">
                <SideHead icon={FlashRegular} title="Quick clean" id="quick-title" />
                <p className="mt-2 text-secondary text-muted">Clean the caches Lagsmith can safely rebuild, with one click. You review the list first.</p>
                <button
                  type="button"
                  disabled={cleanable.length === 0}
                  onClick={quickClean}
                  className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-accent-line bg-accent-soft text-body font-semibold text-accent transition-colors hover:border-accent disabled:opacity-50"
                >
                  <PlayRegular fontSize={18} aria-hidden />
                  Run quick clean ({formatSize(canBeFreed)})
                </button>
              </Card>

              <Card className="p-5" aria-labelledby="smart-title">
                <SideHead icon={SparkleRegular} title="Smart suggestions" id="smart-title" aside={<Hint text="Built from the caches found on this PC. Nothing is removed until you review it." />} />
                {devRows.length + sysRows.length === 0 ? (
                  <p className="mt-3 text-secondary text-muted">{caches.data ? "No caches to suggest right now." : "Reading caches"}</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {devRows.length > 0 && (
                      <Suggestion
                        icon={CodeRegular}
                        title="Remove developer caches"
                        sub={`${devRows.length === 1 ? "1 cache" : `${devRows.length} caches`}, ${formatSize(sum(devRows))}. They rebuild when needed.`}
                        onClick={() => suggest("dev")}
                      />
                    )}
                    {sysRows.length > 0 && (
                      <Suggestion
                        icon={LayerRegular}
                        title="Clear system temp files"
                        sub={`${sysRows.length === 1 ? "1 location" : `${sysRows.length} locations`}, ${formatSize(sum(sysRows))}. Windows recreates them.`}
                        onClick={() => suggest("system")}
                      />
                    )}
                  </ul>
                )}
              </Card>
            </div>
          )}
        </div>

        {onSystem && chosen.length > 0 && (
          <ActionBar
            summary={
              <span className="inline-flex items-center gap-3">
                <IconTile icon={LayerRegular} size="md" tone="accent" />
                <span>
                  {chosen.length === 1 ? "1 item selected" : `${chosen.length} items selected`} · {formatSize(potential)} can be freed
                </span>
              </span>
            }
          >
            <Button variant="outline" onClick={() => openReview(chosen)}>
              Review items
            </Button>
            <Button onClick={() => openReview(chosen)}>
              <SparkleRegular fontSize={18} aria-hidden />
              Clean {formatSize(potential)}
            </Button>
          </ActionBar>
        )}
      </div>
      <MoveDialog row={moving} drives={drives} onClose={() => setMoving(null)} onReview={reviewMove} />
    </Page>
  );
}



function Suggestion({ icon, title, sub, onClick }: { icon: FluentIcon; title: string; sub: string; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="group flex w-full items-center gap-3 rounded-[12px] border border-line bg-raised p-3 text-left transition-colors hover:border-strong hover:bg-hover"
      >
        <IconTile icon={icon} size="md" tone="accent" className="bg-subtle!" />
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">{title}</span>
          <span className="block text-secondary text-muted">{sub}</span>
        </span>
        <ChevronRightRegular fontSize={16} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
      </button>
    </li>
  );
}
