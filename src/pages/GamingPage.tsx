import { useMemo, useState, type ReactNode } from "react";
import {
  AddRegular,
  ArrowRightRegular,
  CheckmarkRegular,
  ChevronDownRegular,
  DesktopRegular,
  EyeRegular,
  FlashRegular,
  HistoryRegular,
  InfoRegular,
  OptionsRegular,
  RocketRegular,
  SearchRegular,
  StackRegular,
  VideoRegular,
  WarningRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import type { ChangeRequest, GpuAppPreference, GpuPref, SystemState } from "../types";
import { useSys, value } from "../lib/useSystemData";
import { useNav } from "../lib/navContext";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Select } from "../components/ui/select";
import { Switch } from "../components/ui/switch";
import { Segmented } from "../components/ui/segmented";
import { ActionBar } from "../components/ui/action-bar";
import { FindingChip } from "../components/ui/finding-chip";
import { IconTile } from "../components/ui/viz";
import { Show } from "../components/Show";
import { ProfilePicker, ValorantCard, type Profile } from "../components/v3/gaming-parts";
import { Hint } from "../components/v3/storage-parts";
import { GameProfilesCard } from "../components/v3/profiles-card";
import { useSettings } from "../lib/settings";
import { useReview, type ReviewItem } from "../components/Review";
import { useFindingsStore } from "../lib/findings";
import { hasDualGpu, powerHoldsBack, primaryGpu } from "../lib/derive";
import { plural, shortGpuName } from "../lib/format";
import controller from "../assets/art/controller.webp";

type Mode = "best_performance" | "balanced" | "best_efficiency";
const MODE_LABEL: Record<SystemState["power"]["mode"], string> = {
  best_performance: "Best performance",
  balanced: "Balanced",
  best_efficiency: "Best power efficiency",
  unknown: "Unknown",
};

const GPU_PREF_LABEL: Record<GpuPref, string> = {
  auto: "Windows decides",
  power_saving: "Power saving",
  high_performance: "High performance",
};
const GPU_ITEMS = (Object.keys(GPU_PREF_LABEL) as GpuPref[]).map((id) => ({ id, label: GPU_PREF_LABEL[id] }));

const TIPS = [
  "Use low in-game graphics settings",
  "Turn off V-Sync",
  "Cap FPS at your screen's refresh rate",
  "Keep the graphics driver up to date",
  "Use fullscreen mode, not windowed",
];

const SEARCH_FROM = 5;

function onOff(v: boolean | null) {
  return v === null ? "Unknown" : v ? "On" : "Off";
}

function SettingRow({
  icon,
  title,
  desc,
  focusId,
  children,
}: {
  icon: FluentIcon;
  title: string;
  desc: ReactNode;
  focusId?: string;
  children: ReactNode;
}) {
  return (
    <li data-focus-id={focusId} className="flex min-h-[4.25rem] items-center gap-3 px-5 py-3">
      <IconTile icon={icon} size="sm" className="border-0 bg-transparent" />
      <div className="min-w-0 flex-1">
        <div className="text-card font-semibold">{title}</div>
        <div className="text-secondary text-muted">{desc}</div>
      </div>
      {children}
    </li>
  );
}

interface Planned {
  name: string;
  from: string;
  to: string;
  item: ReviewItem;
  change: ChangeRequest;
}

/** The real diff between this PC and what a profile sets. Only settings that differ (or that Windows didn't report) are listed. */
function plan(profile: Profile, s: SystemState): Planned[] {
  if (profile === "off") return [];
  const out: Planned[] = [];
  if (s.gameMode !== true)
    out.push({
      name: "Game Mode",
      from: onOff(s.gameMode),
      to: "On",
      item: { label: "Turn on Game Mode", detail: `Now: ${onOff(s.gameMode)}` },
      change: { kind: "gameMode", on: true },
    });
  if (profile === "competitive" && s.gameBarCapture !== false)
    out.push({
      name: "Game Bar recording",
      from: onOff(s.gameBarCapture),
      to: "Off",
      item: { label: "Turn off Game Bar background recording", detail: `Now: ${onOff(s.gameBarCapture)}` },
      change: { kind: "gameBarCapture", on: false },
    });
  const mode: Mode = profile === "competitive" ? "best_performance" : "balanced";
  if (s.power.mode !== mode)
    out.push({
      name: "Power mode",
      from: MODE_LABEL[s.power.mode],
      to: MODE_LABEL[mode],
      item: { label: `Set power mode to ${MODE_LABEL[mode]}`, detail: `Now: ${MODE_LABEL[s.power.mode]}` },
      change: { kind: "powerMode", mode },
    });
  return out;
}

/** Full-width, searchable, page-scrolling list. Changes stage into the ActionBar (spec 9.5). */
function GpuPrefCard({
  pending,
  added,
  stage,
}: {
  pending: Record<string, GpuPref>;
  added: { name: string; exe: string }[];
  stage: (app: { name: string; exe: string }, pref: GpuPref, current: GpuPref | null) => void;
}) {
  const { data, load } = useSys();
  const hw = value(data.get_hardware);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [exe, setExe] = useState("");
  const [pref, setPref] = useState<GpuPref>("high_performance");
  const apps: GpuAppPreference[] = data.get_gpu_preferences.data ?? [];

  const rows = useMemo(() => {
    const all = [
      ...apps.map((a) => ({ ...a, isNew: false })),
      ...added.filter((a) => !apps.some((x) => x.exe === a.exe)).map((a) => ({ ...a, preference: "auto" as GpuPref, source: "You added it", isNew: true })),
    ];
    const q = query.trim().toLowerCase();
    return all
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.exe.toLowerCase().includes(q))
      .sort((x, y) => {
        const nx = Number((pending[x.exe] ?? x.preference) !== "auto");
        const ny = Number((pending[y.exe] ?? y.preference) !== "auto");
        return ny - nx || x.name.localeCompare(y.name);
      });
  }, [apps, added, query, pending]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = exe.trim().replace(/^"+|"+$/g, "").trim();
    if (!trimmed) return;
    const name = trimmed.split(/[\\/]/).pop()?.replace(/\.exe$/i, "") || trimmed;
    stage({ name, exe: trimmed }, pref, null);
    setExe("");
  };

  const single = hw && !hasDualGpu(hw);
  const gpu = hw ? primaryGpu(hw) : undefined;

  return (
    <Card aria-labelledby="gpu-pref-title" data-focus-id="gpu-pref">
      <div className="flex flex-wrap items-center gap-3 px-5 pt-5 pb-3">
        <DesktopRegular fontSize={22} className="text-accent" aria-hidden />
        <h2 id="gpu-pref-title" className="text-[1.0625rem] font-semibold">
          Per-app GPU preference
        </h2>
        <Hint text="Tells Windows which graphics adapter an app should use. Only matters on PCs with two adapters." />
        <div className="ml-auto flex items-center gap-2">
          {!single && apps.length + added.length > SEARCH_FROM && (
            <label className="relative">
              <SearchRegular fontSize={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search apps"
                aria-label="Search apps"
                className="h-8 w-56 rounded-[8px] border border-line bg-surface pr-3 pl-9 text-secondary placeholder:text-muted"
              />
            </label>
          )}
          {!single && (
            <Button variant="ghost" size="sm" aria-expanded={adding} onClick={() => setAdding((a) => !a)}>
              <AddRegular fontSize={16} aria-hidden />
              Add a game
            </Button>
          )}
        </div>
      </div>
      {single ? (
        <p className="px-5 pb-5 text-body text-muted">
          This PC has one graphics adapter ({gpu ? shortGpuName(gpu.name) : "unknown"}), so a GPU preference has no effect.
        </p>
      ) : (
        <>
          <Show load={data.get_gpu_preferences} what="graphics preferences" onRetry={() => load("get_gpu_preferences")}>
            {() =>
              rows.length === 0 && !adding ? (
                <p className="border-t border-line px-5 py-4 text-body text-muted">
                  {query ? "No apps match your search." : "No per-app preferences yet. Windows decides for every app."}
                </p>
              ) : (
                <ul className="divide-y divide-line border-t border-line" aria-label="Per-app GPU preferences">
                  {rows.map((app) => {
                    const current = pending[app.exe] ?? app.preference;
                    return (
                      <li key={app.exe} className="flex min-h-14 flex-wrap items-center gap-3 px-5 py-2">
                        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-raised text-body font-semibold">
                          {app.name.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1 basis-56">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-card font-medium">{app.name}</span>
                            <Badge tone="neutral">{app.source}</Badge>
                            {app.exe in pending && <Badge tone="info">Staged</Badge>}
                          </div>
                          <code className="block truncate font-code text-caption text-muted" title={app.exe}>
                            {app.exe}
                          </code>
                        </div>
                        <Segmented
                          label={`GPU preference for ${app.name}`}
                          value={current}
                          items={GPU_ITEMS}
                          onChange={(p) => stage(app, p, app.isNew ? null : app.preference)}
                        />
                      </li>
                    );
                  })}
                </ul>
              )
            }
          </Show>
          {adding && (
            <form onSubmit={submit} className="border-t border-line px-5 py-3">
              <label htmlFor="game-exe" className="block text-secondary font-medium">
                Add a game .exe
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <input
                  id="game-exe"
                  type="text"
                  value={exe}
                  onChange={(e) => setExe(e.target.value)}
                  placeholder="Paste the full path, for example C:\Games\Game\game.exe"
                  aria-label="App .exe path"
                  className="h-9 min-w-[16rem] flex-1 rounded-[10px] border border-line bg-surface px-3 font-code text-secondary placeholder:font-sans placeholder:text-muted"
                />
                <Segmented label="GPU preference for new app" value={pref} items={GPU_ITEMS} onChange={setPref} />
                <Button type="submit" variant="outline" disabled={!exe.trim()}>
                  Set
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </Card>
  );
}

export function GamingPage() {
  const { data, load } = useSys();
  const { go } = useNav();
  const review = useReview();
  const store = useFindingsStore();
  const sy = data.get_system;
  const s = sy.status === "ok" ? sy.data : undefined;
  const sec = data.get_security;
  const hw = value(data.get_hardware);
  const { settings } = useSettings();
  // Opened from the Dashboard play button: start on the active game profile's preset.
  const [profile, setProfile] = useState<Profile>(() => settings.gameProfiles.find((p) => p.id === settings.activeProfile)?.preset ?? "competitive");
  const [pending, setPending] = useState<Record<string, GpuPref>>({});
  const [added, setAdded] = useState<{ name: string; exe: string }[]>([]);

  const send = (title: string, items: ReviewItem[], changes: ChangeRequest[]) =>
    review({ title, groups: [{ label: "Windows gaming settings", items }], changes });

  const todo = s ? plan(profile, s) : [];
  const applyAll = () =>
    send(
      "Gaming optimization",
      todo.map((t) => t.item),
      todo.map((t) => t.change),
    );

  /** Staging a GPU preference. Setting an app back to what it already has removes it from the staged list. */
  const stage = (app: { name: string; exe: string }, pref: GpuPref, current: GpuPref | null) => {
    setPending((p) => {
      const n = { ...p };
      if (current !== null && pref === current) delete n[app.exe];
      else n[app.exe] = pref;
      return n;
    });
    if (current === null) setAdded((a) => (a.some((x) => x.exe === app.exe) ? a : [...a, app]));
  };

  const stagedList = Object.entries(pending).map(([exe, pref]) => ({
    exe,
    pref,
    name: data.get_gpu_preferences.data?.find((a) => a.exe === exe)?.name ?? added.find((a) => a.exe === exe)?.name ?? exe,
  }));
  const applyGpu = () => {
    review({
      title: stagedList.length === 1 ? `Set GPU preference for ${stagedList[0].name}` : `Set GPU preference for ${stagedList.length} apps`,
      groups: [{ label: "Windows graphics settings", items: stagedList.map((x) => ({ label: `${x.name}: ${GPU_PREF_LABEL[x.pref]}`, detail: x.exe })) }],
      changes: stagedList.map((x) => ({ kind: "gpuPreference" as const, exe: x.exe, preference: x.pref })),
    });
    setPending({});
    setAdded([]);
  };

  const powerResolved = store.byId("power-efficiency")?.state === "resolved" && s && !powerHoldsBack(s.power);
  const single = !!hw && !hasDualGpu(hw);
  const gpuCard = <GpuPrefCard pending={pending} added={added} stage={stage} />;
  const none = profile === "off";

  return (
    <Page
      title="Gaming Mode"
      subtitle="Normal Windows settings for smoother games. Every change is reviewed first and can be undone."
      aside={
        <Button variant="outline" onClick={() => go("history")}>
          <HistoryRegular fontSize={18} aria-hidden />
          History &amp; Undo
        </Button>
      }
    >
      <div className="@container flex flex-col gap-4">
        {/* Hero: controller, profiles, what the chosen profile changes */}
        <Card className="relative overflow-hidden">
          <div className="grid items-stretch @[56rem]:grid-cols-[12rem_minmax(0,1fr)_19rem]">
            <div className="relative hidden min-h-[10rem] @[56rem]:block">
              <img
                src={controller}
                alt=""
                aria-hidden
                className="art-blend pointer-events-none absolute top-1/2 left-1/2 w-[11.5rem] max-w-none -translate-x-1/2 -translate-y-1/2 select-none"
              />
            </div>
            <div className="min-w-0 border-line p-5 @[56rem]:border-l">
              <h2 className="text-[1.0625rem] font-semibold">Choose a gaming profile</h2>
              <p className="mt-0.5 mb-4 text-secondary text-muted">A set of normal Windows settings. Nothing changes until you review it.</p>
              <ProfilePicker value={profile} onChange={setProfile} />
            </div>
            <div className="min-w-0 border-t border-line p-5 @[56rem]:border-t-0 @[56rem]:border-l">
              <div className="flex items-center gap-2">
                <h2 className="text-[1.0625rem] font-semibold">What changes</h2>
                {s && <Badge tone={todo.length ? "info" : "neutral"}>{plural(todo.length, "change", "changes")}</Badge>}
              </div>
              {sy.status === "error" ? (
                <p className="mt-3 text-secondary text-muted">Not available while Windows settings can't be read.</p>
              ) : !s ? (
                <p className="mt-3 text-secondary text-muted">Reading settings</p>
              ) : todo.length === 0 ? (
                <p className="mt-3 text-secondary text-muted">
                  {none ? "No changes. Nothing will be touched." : "Nothing to change. Your settings already match this profile."}
                </p>
              ) : (
                <ul className="mt-3 space-y-2" aria-label="What changes">
                  {todo.map((t) => (
                    <li key={t.name} className="text-body">
                      <span className="block font-medium">{t.name}</span>
                      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-secondary text-muted">
                        {t.from}
                        <ArrowRightRegular fontSize={14} aria-hidden className="shrink-0" />
                        <span className="truncate font-medium text-success">{t.to}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Card>

        <GameProfilesCard onPreset={setProfile} />

        <div className="grid items-start gap-4 @[56rem]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <Card className="flex flex-col" aria-labelledby="opt-title">
            <div className="flex items-center gap-2.5 px-5 pt-5 pb-3">
              <OptionsRegular fontSize={22} className="text-accent" aria-hidden />
              <h2 id="opt-title" className="text-[1.0625rem] font-semibold">
                Optimization settings
              </h2>
            </div>
            <Show load={sy} what="gaming settings" onRetry={() => load("get_system")}>
              {(st) => (
                <ul className="divide-y divide-line border-t border-line">
                  <SettingRow icon={FlashRegular} title="Game Mode" desc="Prioritize system resources for games.">
                    <Switch
                      checked={st.gameMode}
                      label="Game Mode"
                      onChange={(on) =>
                        send(on ? "Turn on Game Mode" : "Turn off Game Mode", [{ label: on ? "Turn on Game Mode" : "Turn off Game Mode" }], [
                          { kind: "gameMode", on },
                        ])
                      }
                    />
                  </SettingRow>
                  <SettingRow icon={VideoRegular} title="Game Bar recording" desc="Background recording can use CPU and disk resources.">
                    <Switch
                      checked={st.gameBarCapture}
                      label="Game Bar background recording"
                      onChange={(on) => {
                        const label = on ? "Turn on Game Bar background recording" : "Turn off Game Bar background recording";
                        send(label, [{ label }], [{ kind: "gameBarCapture", on }]);
                      }}
                    />
                  </SettingRow>
                  <SettingRow
                    icon={RocketRegular}
                    title="Power mode"
                    desc={
                      <span className="flex flex-wrap items-center gap-2">
                        Windows power plan to use while gaming. Plan: {st.power.plan}
                        {powerResolved && <FindingChip state="resolved" />}
                      </span>
                    }
                    focusId="power-mode"
                  >
                    <Select<Mode | "unknown">
                      label="Power mode"
                      value={st.power.mode}
                      onChange={(m) => {
                        if (m === "unknown") return;
                        const mode = m;
                        const label = `Set power mode to ${MODE_LABEL[mode]}`;
                        send(label, [{ label, detail: `Now: ${MODE_LABEL[st.power.mode]}` }], [{ kind: "powerMode", mode }]);
                      }}
                      options={[
                        ...(st.power.mode === "unknown" ? [{ value: "unknown" as const, label: "Unknown", disabled: true }] : []),
                        { value: "best_performance", label: "Best performance", hint: "Games" },
                        { value: "balanced", label: "Balanced" },
                        { value: "best_efficiency", label: "Best power efficiency", hint: "Battery" },
                      ]}
                    />
                  </SettingRow>
                </ul>
              )}
            </Show>
            <p className="border-t border-line px-5 py-3 text-secondary text-muted">Changes go through Review and can be undone from History.</p>
          </Card>

          <div className="flex min-w-0 flex-col gap-4">
            <ValorantCard hint={<Hint text="Checks the two Windows requirements for VALORANT. Lagsmith only reads them." />} />
            {single && gpuCard}
          </div>
        </div>

        {!single && gpuCard}

        {/* Apply row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          {s && powerHoldsBack(s.power) ? (
            <div role="note" className="flex min-w-0 flex-1 basis-[22rem] items-center gap-3 rounded-[16px] border border-accent-line bg-warning-soft px-4 py-3">
              <InfoRegular fontSize={24} className="shrink-0 text-warning" aria-hidden />
              <p className="text-secondary text-muted">
                <span className="block text-body font-semibold text-ink">You're on Best power efficiency.</span>
                Best power efficiency limits performance even though you're plugged in. Switch to Best performance before gaming.
              </p>
            </div>
          ) : (
            <span className="flex-1" />
          )}
          <div className="ml-auto flex items-center gap-3">
            <Button variant="outline" onClick={applyAll} disabled={!s || todo.length === 0}>
              <EyeRegular fontSize={18} aria-hidden />
              Review changes ({todo.length})
            </Button>
            <Button onClick={applyAll} disabled={!s || todo.length === 0}>
              <FlashRegular fontSize={18} aria-hidden />
              {s && todo.length === 0 && !none ? "Already optimized" : "Apply & Optimize"}
            </Button>
          </div>
        </div>

        <Card>
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-[16px] px-5 py-3 [&::-webkit-details-marker]:hidden">
              <span className="text-card font-semibold">What Lagsmith explains but never changes</span>
              <ChevronDownRegular fontSize={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid gap-4 border-t border-line px-5 py-4 md:grid-cols-3">
              <div>
                <h3 className="text-body font-semibold">Game tips (VALORANT)</h3>
                <ul className="mt-1.5 space-y-1">
                  {TIPS.map((t) => (
                    <li key={t} className="flex items-center gap-2 text-body">
                      <CheckmarkRegular fontSize={16} className="shrink-0 text-accent" aria-hidden />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  {sec.status === "ok" && sec.data.memoryIntegrity ? (
                    <InfoRegular fontSize={16} className="text-info" aria-hidden />
                  ) : (
                    <WarningRegular fontSize={16} className="text-muted" aria-hidden />
                  )}
                  <h3 className="text-body font-semibold">
                    Memory Integrity is {sec.status === "ok" ? (sec.data.memoryIntegrity ? "on" : "off") : sec.status === "error" ? "unknown" : "…"}
                  </h3>
                </div>
                <p className="mt-1 text-secondary text-muted">
                  It can cost some performance in games, but it blocks malicious drivers and some anti-cheats rely on it. Lagsmith explains it and never
                  changes it. You can review it in Windows Security, Device security, Core isolation.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <StackRegular fontSize={16} className="text-muted" aria-hidden />
                  <h3 className="text-body font-semibold">Hyper-V and WSL</h3>
                </div>
                {s ? (
                  <p className="mt-1 text-secondary text-muted">
                    Hyper-V is {s.hyperVRunning ? "running" : "not running"}
                    {s.wslDistros.length > 0 ? `, and WSL has ${s.wslDistros.join(", ")} installed` : ""}.{" "}
                    {s.hyperVRunning ? "Virtualization can cost a little game performance. Lagsmith explains it and leaves it as is." : "Nothing to note."}
                  </p>
                ) : (
                  <p className="mt-1 text-secondary text-muted">{sy.status === "error" ? "Couldn't read Hyper-V state" : "Reading…"}</p>
                )}
              </div>
            </div>
          </details>
        </Card>

        {stagedList.length > 0 && (
          <ActionBar summary={plural(stagedList.length, "GPU change", "GPU changes")}>
            <Button
              variant="ghost"
              onClick={() => {
                setPending({});
                setAdded([]);
              }}
            >
              Discard
            </Button>
            <Button onClick={applyGpu}>Review and apply</Button>
          </ActionBar>
        )}
      </div>
    </Page>
  );
}
