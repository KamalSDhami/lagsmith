import { useState } from "react";
import { LockClosedRegular } from "@fluentui/react-icons";
import type { StartupApp } from "../types";
import { useSys } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Switch } from "../components/ui/switch";
import { ActionBar } from "../components/ui/action-bar";
import { SummaryStrip } from "../components/ui/summary-strip";
import { Show } from "../components/Show";
import { useReview } from "../components/Review";
import { isProtected, PROTECTED_REASON } from "../lib/protected";
import { plural } from "../lib/format";

/** Why an entry can't be switched here, or null when it can. Anti-cheat always wins. */
export function lockReason(a: StartupApp): string | null {
  if (isProtected(a.name, a.command)) return PROTECTED_REASON;
  if (a.canToggle) return null;
  if (/^HKLM/i.test(a.source)) return "Machine-wide entry: change it in Task Manager > Startup apps";
  return "Can't be changed from Lagsmith";
}

function sourceLabel(src: string) {
  if (/^HKCU/i.test(src)) return "You";
  if (/^HKLM/i.test(src)) return "All users";
  if (/startup folder/i.test(src)) return "Startup folder";
  return src;
}

const COLS = "grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(10rem,14rem)]";

export function StartupPage() {
  const { data, load } = useSys();
  const review = useReview();
  const s = data.get_startup;
  const list = s.status === "ok" || s.status === "loading" ? s.data : undefined;
  /** Staged switches (spec 2.5): id -> wanted state. Nothing changes until Apply, then one Review sheet. */
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const stage = (a: StartupApp, next: boolean) =>
    setPending((p) => {
      const n = { ...p };
      if (next === a.enabled) delete n[a.id];
      else n[a.id] = next;
      return n;
    });

  const effective = (a: StartupApp) => pending[a.id] ?? a.enabled;
  const staged = (list ?? []).filter((a) => a.id in pending && pending[a.id] !== a.enabled);
  const onNow = list?.filter(effective).length;

  const apply = () => {
    const off = staged.filter((a) => !pending[a.id]);
    const on = staged.filter((a) => pending[a.id]);
    const items = (xs: StartupApp[], verb: string) => xs.map((a) => ({ label: `${verb} ${a.name}`, detail: `${sourceLabel(a.source)} · ${a.command}` }));
    review({
      title: staged.length === 1 ? `${pending[staged[0].id] ? "Turn on" : "Turn off"} ${staged[0].name} at startup` : `Change ${staged.length} startup apps`,
      groups: [
        ...(off.length ? [{ label: "Turn off at startup", items: items(off, "Turn off") }] : []),
        ...(on.length ? [{ label: "Turn on at startup", items: items(on, "Turn on") }] : []),
      ],
      changes: staged.map((a) => ({ kind: "startupEnabled" as const, id: a.id, enabled: pending[a.id] })),
    });
    setPending({});
  };

  return (
    <Page title="Startup Manager" subtitle="Switch off what you don't need before a game. Every change is in History & Undo.">
      {list && <SummaryStrip items={[{ label: `on, of ${plural(list.length, "startup app", "startup apps")}`, value: onNow ?? 0 }]} />}
      <Card data-focus-id="startup-list">
        <div className={`grid ${COLS} gap-4 border-b border-line px-4 py-2.5 text-secondary font-medium text-muted`}>
          <span>App</span>
          <span>Source</span>
          <span className="text-right">Startup</span>
        </div>
        <Show load={s} what="startup apps" onRetry={() => load("get_startup")}>
          {(apps) =>
            apps.length === 0 ? (
              <p className="flex min-h-14 items-center px-4 py-3 text-body text-muted">No startup apps found.</p>
            ) : (
              <ul className="divide-y divide-line" aria-label="Startup apps">
                {/* Apps that are on come first (they cost boot time), then Off, each alphabetical. */}
                {[...apps]
                  .sort((x, y) => Number(y.enabled) - Number(x.enabled) || x.name.localeCompare(y.name))
                  .map((a) => {
                    const reason = lockReason(a);
                    const anticheat = reason === PROTECTED_REASON;
                    const changed = a.id in pending;
                    return (
                      <li
                        key={a.id}
                        data-testid={`startup-${a.id}`}
                        data-locked={reason ? "true" : "false"}
                        className={`grid min-h-14 ${COLS} items-center gap-4 px-4 py-2`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-subtle text-body font-semibold">
                            {a.name.charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-card font-medium">{a.name}</span>
                              {changed && <Badge tone="info">{pending[a.id] ? "Will turn on" : "Will turn off"}</Badge>}
                            </div>
                            <code className="block truncate font-code text-caption text-muted" title={a.command}>
                              {a.command}
                            </code>
                          </div>
                        </div>
                        <span className="truncate text-body text-muted" title={a.source}>
                          {sourceLabel(a.source)}
                        </span>
                        <div className="flex items-center justify-end gap-2">
                          {reason ? (
                            <span className="flex items-center gap-1.5 text-right text-secondary text-muted" title={reason}>
                              {anticheat && <LockClosedRegular fontSize={16} aria-hidden />}
                              {anticheat ? "Never changed by Lagsmith" : reason.startsWith("Machine-wide") ? "Needs admin" : "Locked"}
                            </span>
                          ) : (
                            <Switch checked={effective(a)} label={`Start ${a.name} with Windows`} onChange={(next) => stage(a, next)} />
                          )}
                        </div>
                      </li>
                    );
                  })}
              </ul>
            )
          }
        </Show>
      </Card>
      {list && list.length > 0 && list.length <= 3 && <p className="text-body text-muted">Nothing else starts with Windows.</p>}
      {staged.length > 0 && (
        <ActionBar summary={`${plural(staged.length, "change", "changes")} to apply`}>
          <Button variant="ghost" onClick={() => setPending({})}>
            Discard
          </Button>
          <Button onClick={apply}>Apply {plural(staged.length, "change", "changes")}</Button>
        </ActionBar>
      )}
    </Page>
  );
}
