import { useEffect, useMemo, useState } from "react";
import {
  ChevronRightRegular,
  FlashRegular,
  LockClosedRegular,
  PowerRegular,
  SearchRegular,
  SparkleRegular,
  ShieldLockRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import type { StartupApp } from "../types";
import { call } from "../lib/api";
import { useSys } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Switch } from "../components/ui/switch";
import { Tabs } from "../components/ui/tabs";
import { ActionBar } from "../components/ui/action-bar";
import { IconTile, Ring } from "../components/ui/viz";
import { Show } from "../components/Show";
import { useReview } from "../components/Review";
import { AppIcon, RowMenu, exeName, exePath, sourceIcon } from "../components/v3/startup-parts";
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

type Filter = "all" | "on" | "off" | "user" | "machine";

function matches(a: StartupApp, f: Filter) {
  if (f === "on") return a.enabled;
  if (f === "off") return !a.enabled;
  if (f === "user") return !/^HKLM/i.test(a.source);
  if (f === "machine") return /^HKLM/i.test(a.source);
  return true;
}

/** Apps people usually only need while they use them. Matched on name and command; the first enabled, switchable one is suggested. */
const ON_DEMAND: { key: string; title: string; why: string; match: RegExp }[] = [
  { key: "discord", title: "Discord", why: "Only needed when you use it.", match: /discord/i },
  { key: "onedrive", title: "OneDrive", why: "Optional, if you don't use file sync.", match: /onedrive(?!.*setup)/i },
  { key: "edge", title: "Edge autostart", why: "Edge can start in the background.", match: /msedge|microsoft\s?edge/i },
  { key: "teams", title: "Teams", why: "Only needed when you take calls.", match: /\bteams\b|msteams/i },
  { key: "spotify", title: "Spotify", why: "Only needed when you listen.", match: /spotify/i },
  { key: "steam", title: "Steam", why: "Only needed when you play.", match: /\bsteam(?!health)/i },
  { key: "epic", title: "Epic Games", why: "Only needed when you play.", match: /epic\s?games|epiclauncher/i },
];

const COLS = "grid-cols-[minmax(0,1fr)_7rem_12.5rem_2rem] gap-3";

function Stat({ icon, tone, label, value }: { icon: FluentIcon; tone: "accent" | "success" | "muted" | "warning"; label: string; value: number | string }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <IconTile icon={icon} tone={tone} size="lg" />
      <div className="min-w-0">
        <p className="truncate text-body font-medium">{label}</p>
        <p className="tnum text-[1.625rem] leading-8 font-semibold">{value}</p>
      </div>
    </Card>
  );
}

export function StartupPage() {
  const { data, load } = useSys();
  const review = useReview();
  const s = data.get_startup;
  const list = s.status === "ok" || s.status === "loading" ? s.data : undefined;
  /** Staged switches (spec 2.5): id -> wanted state. Nothing changes until Apply, then one Review sheet. */
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [icons, setIcons] = useState<Record<string, string>>({});

  // Icons are a nicety: any failure leaves letter avatars.
  const have = list?.length ?? 0;
  useEffect(() => {
    if (have === 0) return;
    let alive = true;
    call("get_app_icons").then(
      (r) => alive && setIcons(r ?? {}),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [have]);

  const stage = (a: StartupApp, next: boolean) =>
    setPending((p) => {
      const n = { ...p };
      if (next === a.enabled) delete n[a.id];
      else n[a.id] = next;
      return n;
    });

  const effective = (a: StartupApp) => pending[a.id] ?? a.enabled;
  const staged = (list ?? []).filter((a) => a.id in pending && pending[a.id] !== a.enabled);
  const onNow = list?.filter(effective).length ?? 0;
  const total = list?.length ?? 0;
  const locked = (list ?? []).filter((a) => lockReason(a) === PROTECTED_REASON).length;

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

  // Apps that are on come first, then Off, each alphabetical.
  const sorted = useMemo(
    () => [...(list ?? [])].sort((x, y) => Number(y.enabled) - Number(x.enabled) || x.name.localeCompare(y.name)),
    [list],
  );
  const count = (f: Filter) => sorted.filter((a) => matches(a, f)).length;
  const q = query.trim().toLowerCase();
  const shown = sorted.filter((a) => matches(a, filter) && (!q || a.name.toLowerCase().includes(q) || a.command.toLowerCase().includes(q)));

  const recs = ON_DEMAND.flatMap((r) => {
    const app = sorted.find((a) => effective(a) && !lockReason(a) && r.match.test(`${a.name} ${a.command}`));
    return app ? [{ ...r, app }] : [];
  });

  return (
    <Page title="Startup Manager" subtitle="Choose what starts with Windows. Every change is reviewed first and can be undone.">
      <div className="@container flex flex-col gap-4">
        {list && (
          <div className="grid items-start gap-4 @[56rem]:grid-cols-[minmax(0,1fr)_19rem]">
            <div className="grid grid-cols-2 gap-4 @[72rem]:grid-cols-4">
              <Stat icon={FlashRegular} tone="accent" label="Startup apps" value={total} />
              <Stat icon={PowerRegular} tone="success" label="Enabled" value={onNow} />
              <Stat icon={PowerRegular} tone="muted" label="Disabled" value={total - onNow} />
              <Stat icon={LockClosedRegular} tone="warning" label="Locked (anti-cheat)" value={locked} />
            </div>
            <Card className="flex items-center gap-4 p-4">
              <Ring value={total ? onNow / total : 0} size={64} stroke={6} label="Apps that start with Windows">
                <span className="text-[1.0625rem] font-semibold">{onNow}</span>
              </Ring>
              <div className="min-w-0">
                <p className="text-card font-semibold">Run at startup</p>
                <p className="text-secondary text-muted">
                  {onNow} of {plural(total, "app", "apps")} start with Windows.
                </p>
              </div>
            </Card>
          </div>
        )}

        <div className="grid items-start gap-4 @[56rem]:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="flex min-w-0 flex-col gap-3">
            {list && (
              <div className="flex flex-wrap items-center gap-3">
                <Tabs
                  label="Filter startup apps"
                  value={filter}
                  onChange={setFilter}
                  items={[
                    { id: "all", label: `All (${count("all")})` },
                    { id: "on", label: `Enabled (${count("on")})` },
                    { id: "off", label: `Disabled (${count("off")})` },
                    { id: "user", label: `User (${count("user")})` },
                    { id: "machine", label: `All users (${count("machine")})` },
                  ]}
                />
                <label className="relative ml-auto">
                  <SearchRegular fontSize={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search startup apps"
                    aria-label="Search startup apps"
                    className="h-9 w-56 rounded-[10px] border border-line bg-surface pr-3 pl-9 text-secondary placeholder:text-muted"
                  />
                </label>
              </div>
            )}
            <Card data-focus-id="startup-list">
              <div className={`grid ${COLS} border-b border-line px-4 py-2.5 text-secondary font-medium text-muted`}>
                <span>App</span>
                <span>Source</span>
                <span className="text-right">Startup</span>
                <span />
              </div>
              <Show load={s} what="startup apps" onRetry={() => load("get_startup")}>
                {(apps) =>
                  apps.length === 0 ? (
                    <p className="flex min-h-14 items-center px-4 py-3 text-body text-muted">No startup apps found.</p>
                  ) : (
                    <>
                      <ul className="divide-y divide-line" aria-label="Startup apps">
                        {shown.map((a) => {
                          const reason = lockReason(a);
                          const anticheat = reason === PROTECTED_REASON;
                          const changed = a.id in pending;
                          const exe = exeName(a.command);
                          const Src = sourceIcon(a.source);
                          return (
                            <li
                              key={a.id}
                              data-testid={`startup-${a.id}`}
                              data-locked={reason ? "true" : "false"}
                              className={`grid min-h-[3.75rem] ${COLS} items-center px-4 py-2`}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                {anticheat ? (
                                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-raised text-muted">
                                    <LockClosedRegular fontSize={18} />
                                  </span>
                                ) : (
                                  <AppIcon src={exe ? icons[exe] : undefined} name={a.name} />
                                )}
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
                              <span className="flex min-w-0 items-center gap-2 text-body" title={a.source}>
                                <Src fontSize={18} aria-hidden className="shrink-0 text-muted" />
                                <span className="truncate">{sourceLabel(a.source)}</span>
                              </span>
                              <div className="flex items-center justify-end gap-2">
                                {reason ? (
                                  <span className="flex items-center gap-1.5 text-right text-secondary whitespace-nowrap text-muted" title={reason}>
                                    {anticheat && <LockClosedRegular fontSize={16} aria-hidden />}
                                    {anticheat ? "Never changed by Lagsmith" : reason.startsWith("Machine-wide") ? "Needs admin" : "Locked"}
                                  </span>
                                ) : (
                                  <Switch checked={effective(a)} label={`Start ${a.name} with Windows`} onChange={(next) => stage(a, next)} />
                                )}
                              </div>
                              <RowMenu name={a.name} path={exePath(a.command)} />
                            </li>
                          );
                        })}
                      </ul>
                      {shown.length === 0 && <p className="flex min-h-14 items-center px-4 py-3 text-body text-muted">No startup apps match.</p>}
                    </>
                  )
                }
              </Show>
            </Card>
            {list && list.length > 0 && list.length <= 3 && <p className="text-body text-muted">Nothing else starts with Windows.</p>}
          </div>

          {list && (
            <div className="flex min-w-0 flex-col gap-4">
              <Card className="p-5" aria-labelledby="rec-title">
                <div className="flex items-center gap-2.5">
                  <SparkleRegular fontSize={22} className="text-accent" aria-hidden />
                  <h2 id="rec-title" className="text-[1.0625rem] font-semibold">
                    Recommendations
                  </h2>
                </div>
                {recs.length === 0 ? (
                  <p className="mt-3 text-secondary text-muted">No on-demand apps start with Windows right now.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {recs.map(({ key, title, why, app }) => {
                      const exe = exeName(app.command);
                      return (
                        <li key={key}>
                          <button
                            type="button"
                            onClick={() => stage(app, false)}
                            className="group flex w-full items-center gap-3 rounded-[12px] border border-line bg-raised p-3 text-left transition-colors hover:border-strong hover:bg-hover"
                          >
                            <AppIcon src={exe ? icons[exe] : undefined} name={app.name} className="size-10!" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-body font-semibold">Disable {title} at startup</span>
                              <span className="block text-secondary text-muted">{why}</span>
                            </span>
                            <ChevronRightRegular fontSize={16} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
              <Card className="p-5" aria-labelledby="why-locked-title">
                <div className="flex items-center gap-2.5">
                  <ShieldLockRegular fontSize={22} className="text-accent" aria-hidden />
                  <h2 id="why-locked-title" className="text-[1.0625rem] font-semibold">
                    Why some apps are locked
                  </h2>
                </div>
                <dl className="mt-3 space-y-3 text-secondary">
                  <div>
                    <dt className="font-medium text-ink">Anti-cheat</dt>
                    <dd className="text-muted">Riot Vanguard, EasyAntiCheat, BattlEye and FACEIT load with Windows so games can trust your PC. Lagsmith never changes them.</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-ink">Machine-wide entries</dt>
                    <dd className="text-muted">Entries for all users need admin rights. Change them in Task Manager, Startup apps.</dd>
                  </div>
                </dl>
              </Card>
            </div>
          )}
        </div>

        {staged.length > 0 && (
          <ActionBar summary={`${plural(staged.length, "change", "changes")} to apply`}>
            <Button variant="ghost" onClick={() => setPending({})}>
              Discard
            </Button>
            <Button onClick={apply}>Apply {plural(staged.length, "change", "changes")}</Button>
          </ActionBar>
        )}
      </div>
    </Page>
  );
}
