import { useState } from "react";
import {
  AppsRegular,
  ArrowClockwiseRegular,
  CheckmarkCircleRegular,
  DeleteRegular,
  FlashRegular,
  FolderRegular,
  HardDriveRegular,
  InfoRegular,
  PersonRegular,
  SearchRegular,
  ShieldCheckmarkRegular,
  StoreMicrosoftRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import { useSys, value } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { ActionBar } from "../components/ui/action-bar";
import { Bar } from "../components/ui/viz";
import { Show } from "../components/Show";
import { useReview } from "../components/Review";
import { useNav } from "../lib/navContext";
import { formatGB, plural } from "../lib/format";
import { systemDrive } from "../lib/derive";
import { cn } from "../lib/cn";

function SideCard({ icon: Icon, title, children }: { icon: FluentIcon; title: string; children: React.ReactNode }) {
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

export function DebloatPage() {
  const { data, load } = useSys();
  const review = useReview();
  const { go } = useNav();
  // Nothing is preselected: removing an app can't be undone.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const apps = data.get_store_apps.data ?? [];
  const chosen = apps.filter((a) => picked.has(a.id));
  const drive = systemDrive(value(data.get_storage)?.drives ?? []);

  const toggle = (id: string, on: boolean) =>
    setPicked((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  const remove = () => {
    review({
      title: chosen.length === 1 ? `Remove ${chosen[0].name}` : `Remove ${chosen.length} apps`,
      warning: `This cannot be undone. Lagsmith can't restore ${chosen.length === 1 ? chosen[0].name : "these apps"}; to get ${chosen.length === 1 ? "it" : "them"} back, reinstall from the Microsoft Store. ${chosen.length === 1 ? "It is" : "They are"} removed for your Windows account only.`,
      groups: [{ label: "Store apps to remove", items: chosen.map((a) => ({ label: a.name, detail: a.publisher })) }],
      changes: chosen.map((a) => ({ kind: "removeStoreApp" as const, id: a.id })),
    });
    setPicked(new Set());
  };

  const loaded = data.get_store_apps.status === "ok";
  const empty = loaded && apps.length === 0;

  return (
    <Page
      title="Debloat"
      subtitle="Remove leftover Microsoft Store apps you don't use."
      aside={
        <Button variant="outline" onClick={() => load("get_store_apps")}>
          <ArrowClockwiseRegular fontSize={18} aria-hidden />
          Refresh
        </Button>
      }
    >
      <p role="note" className="flex min-h-11 items-center gap-2.5 rounded-[12px] border border-warning/30 bg-warning-soft px-4 py-2 text-body font-medium text-warning">
        <InfoRegular fontSize={20} className="shrink-0" aria-hidden />
        Removing an app can't be undone in Lagsmith. You can reinstall it from the Microsoft Store.
      </p>

      <Card className="flex items-center gap-5 px-5 py-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-[12px] border border-line bg-raised text-success">
          <AppsRegular fontSize={26} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[1.0625rem] font-semibold">{plural(chosen.length, "app", "apps")} selected</p>
          <p className="text-body text-muted">Removed for your Windows account only</p>
        </div>
        <div className="h-10 w-px shrink-0 bg-line" aria-hidden />
        <span className="grid size-11 shrink-0 place-items-center rounded-full border border-success/40 text-success">
          <CheckmarkCircleRegular fontSize={24} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[1.0625rem] font-semibold">{data.get_store_apps.status === "error" ? "Not checked" : !loaded ? "Checking" : empty ? "Nothing to remove" : plural(apps.length, "removable app", "removable apps")}</p>
          <p className="text-body text-muted">{data.get_store_apps.status === "error" ? "The Store app list couldn't be read." : !loaded ? "Reading Store apps…" : empty ? "No removable Store apps found on this PC." : "Tick the apps you want to remove."}</p>
        </div>
        <Button variant="outline" onClick={() => go("storage", undefined, "debloat")}>
          <FolderRegular fontSize={18} aria-hidden />
          Free space in Storage Cleaner
        </Button>
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-4">
        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-3">
            <span className="inline-flex h-10 items-center rounded-full border border-accent-line bg-accent-soft px-4 text-body font-medium text-accent">
              All apps ({apps.length})
            </span>
            <label className="relative ml-auto w-[300px]">
              <SearchRegular fontSize={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search Store apps..."
                aria-label="Search Store apps"
                className="h-10 w-full rounded-[10px] border border-line bg-surface pr-3 pl-9 text-body placeholder:text-muted"
              />
            </label>
          </div>
          <Card className="min-h-[300px]">
            <Show load={data.get_store_apps} what="Store apps" onRetry={() => load("get_store_apps")}>
              {(list) => {
                const shown = list.filter((a) => (a.name + a.publisher).toLowerCase().includes(q.trim().toLowerCase()));
                return list.length === 0 ? (
                  <div className="flex flex-col items-center px-6 py-12 text-center">
                    <span className="relative grid size-20 place-items-center rounded-[20px] border border-line bg-raised text-accent">
                      <StoreMicrosoftRegular fontSize={44} aria-hidden />
                    </span>
                    <h2 className="mt-5 text-[1.375rem] font-semibold">No removable Store apps found.</h2>
                    <p className="mt-2 max-w-sm text-body text-muted">
                      You're all set. There are no supported Microsoft Store apps that can be safely removed right now.
                    </p>
                    <Button variant="outline" className="mt-5" onClick={() => load("get_store_apps")}>
                      <ArrowClockwiseRegular fontSize={18} aria-hidden />
                      Scan again
                    </Button>
                  </div>
                ) : shown.length === 0 ? (
                  <p className="px-5 py-8 text-center text-body text-muted">No app matches "{q}".</p>
                ) : (
                  <ul className="divide-y divide-line" aria-label="Store apps">
                    {shown.map((a) => (
                      <li key={a.id} data-testid={`app-${a.id}`}>
                        {/* The whole row toggles. */}
                        <label className={cn("flex min-h-16 cursor-pointer items-center gap-3 px-5 py-3 hover:bg-hover", picked.has(a.id) && "bg-accent-soft/50")}>
                          <Checkbox label={`Select ${a.name}`} checked={picked.has(a.id)} onChange={(on) => toggle(a.id, on)} />
                          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-line bg-raised text-body font-semibold">
                            {a.name.charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-card font-medium">{a.name}</div>
                            <div className="truncate text-secondary text-muted" title={a.id}>
                              {a.publisher}
                            </div>
                          </div>
                        </label>
                      </li>
                    ))}
                  </ul>
                );
              }}
            </Show>
          </Card>
          <p className="mt-3 text-secondary text-muted">Lagsmith only shows a fixed list of Store apps. Nothing outside the list is touched.</p>
        </div>

        <div className="flex flex-col gap-4">
          <SideCard icon={HardDriveRegular} title="Storage overview">
            {drive ? (
              <div className="mt-4">
                <div className="flex justify-between text-body">
                  <span className="font-medium">{drive.letter} (System)</span>
                  <span className="text-muted">
                    {formatGB(drive.freeBytes)} free of {formatGB(drive.totalBytes)}
                  </span>
                </div>
                <Bar value={1 - drive.freeBytes / drive.totalBytes} className="mt-2" label="System drive used" />
                <p className="mt-1.5 text-right text-secondary text-muted">{Math.round((1 - drive.freeBytes / drive.totalBytes) * 100)}% used</p>
              </div>
            ) : (
              <p className="mt-3 text-body text-muted">Reading drives…</p>
            )}
          </SideCard>
          <SideCard icon={FlashRegular} title="What this does">
            <ul className="mt-4 space-y-4">
              {(
                [
                  [DeleteRegular, "Removes leftover apps", "Uninstalls the app and its data for your account."],
                  [PersonRegular, "Your account only", "Other Windows users on this PC keep their copy."],
                  [ShieldCheckmarkRegular, "Keeps Windows stable", "System, framework, Store, Xbox and anti-cheat apps are never listed."],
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
        </div>
      </div>

      {chosen.length > 0 && (
        <ActionBar summary={`${plural(chosen.length, "app", "apps")} selected`}>
          <Button variant="ghost" onClick={() => setPicked(new Set())}>
            Clear
          </Button>
          <Button variant="destructive" onClick={remove}>
            Remove {plural(chosen.length, "app", "apps")}
          </Button>
        </ActionBar>
      )}
    </Page>
  );
}
