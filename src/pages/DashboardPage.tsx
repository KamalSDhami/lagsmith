import { useEffect, useMemo } from "react";
import {
  BroomRegular,
  ChevronRightRegular,
  ClockRegular,
  DataBarVerticalRegular,
  DeveloperBoardRegular,
  FlashFilled,
  HardDriveRegular,
  PlayFilled,
  PlayRegular,
  PulseRegular,
  RamRegular,
  RocketRegular,
  ShieldRegular,
  SpinnerIosRegular,
  StackRegular,
  ArrowSyncRegular,
  XboxControllerRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { Bar, usePerf } from "../components/ui/viz";
import { StatCards } from "../components/StatCards";
import { TopFindings } from "../components/TopFindings";
import { useReview } from "../components/Review";
import { useSys, value } from "../lib/useSystemData";
import { formatAgo, greeting } from "../lib/format";
import type { Page } from "./nav";
import mountains from "../assets/art/mountains.webp";
import laptop from "../assets/art/laptop.webp";
import { cn } from "../lib/cn";

type Open = (p: Page, focus?: string) => void;

function Greeting({ name }: { name: string | null }) {
  const g = greeting();
  return (
    <section className="relative overflow-hidden rounded-[16px]">
      <img src={mountains} alt="" aria-hidden className="header-art art-blend pointer-events-none absolute top-0 right-0 h-full w-[70%] object-cover object-[55%_35%] select-none [[data-theme=light]_&]:opacity-30" />
      <div className="relative py-1">
        {name ? (
          <>
            <p className="text-[1.125rem] text-muted">{g},</p>
            <h1 tabIndex={-1} className="mt-0.5 text-[2.25rem] leading-10 font-bold tracking-tight">
              {name} <span aria-hidden>👋</span>
            </h1>
          </>
        ) : (
          <h1 tabIndex={-1} className="text-[2.25rem] leading-10 font-bold tracking-tight">
            {g}
          </h1>
        )}
        <p className="mt-1.5 text-[0.9375rem] text-muted">Let's get your PC running smoother and game-ready.</p>
      </div>
    </section>
  );
}

function ScanCard({ onScan, scanning, finishedAt }: { onScan: () => void; scanning: boolean; finishedAt: number | null }) {
  const chips: [FluentIcon, string][] = [
    [ClockRegular, "About 20 s"],
    [ShieldRegular, "Read-only"],
    [StackRegular, "13 checks"],
  ];
  return (
    <section
      aria-labelledby="scan-title"
      className="relative flex min-h-[140px] items-center overflow-hidden rounded-[16px] border border-accent-line/70 bg-[linear-gradient(100deg,color-mix(in_oklab,var(--color-accent)_14%,var(--color-surface)),var(--color-surface)_55%)]"
    >
      <div aria-hidden className="pointer-events-none absolute top-1/2 left-[34px] size-[150px] -translate-y-1/2 rounded-full border border-accent/25 bg-[radial-gradient(circle,color-mix(in_oklab,var(--color-accent)_22%,transparent),transparent_70%)]" />
      <img src={laptop} alt="" aria-hidden className="art-blend pointer-events-none relative -ml-2 w-[230px] shrink-0 select-none" />
      <div className="relative min-w-0 flex-1 py-4 pr-4">
        <h2 id="scan-title" className="text-[1.5rem] leading-8 font-semibold tracking-tight">
          Scan your PC
        </h2>
        <p className="mt-1 text-body text-muted">
          Check system health, storage, memory, drivers and startup apps, all in one pass.
          {finishedAt ? ` Last scanned ${formatAgo(finishedAt)}.` : ""}
        </p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {chips.map(([Icon, t]) => (
            <li key={t} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-canvas/60 px-3 text-secondary">
              <Icon fontSize={16} aria-hidden className="text-muted" />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <Button size="lg" onClick={onScan} disabled={scanning} className="relative mr-5 h-12 shrink-0 px-6 text-[1.0625rem]">
        {scanning ? <SpinnerIosRegular fontSize={22} aria-hidden className="motion-safe:animate-spin" /> : <PlayRegular fontSize={22} aria-hidden />}
        <span aria-live="polite">{scanning ? "Scanning…" : "Scan Now"}</span>
      </Button>
    </section>
  );
}

function SideCard({ icon: Icon, title, aside, children, className }: { icon: FluentIcon; title: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("p-4", className)}>
      <div className="mb-3 flex items-center gap-2.5">
        <Icon fontSize={22} className="text-accent" aria-hidden />
        <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {children}
    </Card>
  );
}

function ActionRow({ icon: Icon, children, onClick }: { icon: FluentIcon; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="group flex h-11 w-full items-center gap-3 rounded-[12px] border border-line bg-raised px-3.5 text-left text-body font-medium transition-colors hover:border-strong hover:bg-hover"
    >
      <Icon fontSize={20} className="shrink-0 text-ink" aria-hidden />
      <span className="flex-1 truncate">{children}</span>
      <ChevronRightRegular fontSize={16} className="text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
    </button>
  );
}

function QuickActions({ onOpen }: { onOpen: Open }) {
  const { data } = useSys();
  const review = useReview();
  const st = value(data.get_system);
  const gm = st?.gameMode ?? null;
  return (
    <SideCard icon={FlashFilled} title="Quick Actions">
      <div className="space-y-2">
        <div className="flex h-11 items-center gap-3 rounded-[12px] border border-line bg-raised px-3.5 text-body font-medium">
          <XboxControllerRegular fontSize={20} className="shrink-0" aria-hidden />
          <span className="flex-1">Game Mode</span>
          <Switch
            checked={!!gm}
            disabled={gm === null}
            label="Windows Game Mode"
            onChange={(on) => {
              const label = on ? "Turn on Game Mode" : "Turn off Game Mode";
              review({ title: label, groups: [{ label: "Windows gaming settings", items: [{ label }] }], changes: [{ kind: "gameMode", on }] });
            }}
          />
        </div>
        <ActionRow icon={BroomRegular} onClick={() => onOpen("storage")}>
          Clean junk files
        </ActionRow>
        <ActionRow icon={RocketRegular} onClick={() => onOpen("startup")}>
          Optimize startup
        </ActionRow>
        <ActionRow icon={ArrowSyncRegular} onClick={() => onOpen("repair")}>
          Run system repair
        </ActionRow>
      </div>
    </SideCard>
  );
}

function Performance() {
  const { now } = usePerf(2);
  const rows: [FluentIcon, string, number | null][] = [
    [DeveloperBoardRegular, "CPU", now?.cpu ?? null],
    [RamRegular, "Memory", now?.memory ?? null],
    [HardDriveRegular, "Disk", now?.disk ?? null],
  ];
  return (
    <SideCard icon={DataBarVerticalRegular} title={<>Performance <span className="font-normal text-muted">(Live)</span></>}>
      <ul className="divide-y divide-line overflow-hidden rounded-[12px] border border-line bg-raised">
        {rows.map(([Icon, label, v]) => (
          <li key={label} className="flex h-11 items-center gap-3 px-3.5 text-body">
            <Icon fontSize={20} className="shrink-0 text-muted" aria-hidden />
            <span className="w-16 shrink-0">{label}</span>
            <Bar value={(v ?? 0) / 100} tone="accent" className="h-1.5 flex-1" label={`${label} load`} />
            <span className="tnum w-10 shrink-0 text-right font-medium">{v === null ? "--" : `${v}%`}</span>
          </li>
        ))}
      </ul>
    </SideCard>
  );
}

function GameProfile({ onOpen }: { onOpen: Open }) {
  const { data } = useSys();
  const ac = value(data.get_anticheat);
  const prefs = value(data.get_gpu_preferences);
  // Games we can name from real data: VALORANT when Riot Vanguard is installed, plus apps with a GPU preference.
  const games = useMemo(() => {
    const out: string[] = [];
    if (ac?.some((a) => /vanguard/i.test(a.name))) out.push("VALORANT");
    for (const p of prefs ?? []) {
      const n = p.name;
      if (n && !out.includes(n) && out.length < 6) out.push(n);
    }
    return out;
  }, [ac, prefs]);
  return (
    <SideCard icon={XboxControllerRegular} title="Game Profile">
      <div className="flex items-center gap-3 rounded-[12px] border border-line bg-raised p-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-[12px] border border-line bg-surface text-accent">
          <XboxControllerRegular fontSize={26} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-caption text-muted">Optimized settings for</p>
          <p className="truncate text-[1.0625rem] font-semibold">{games[0] ?? "Your games"}</p>
        </div>
        <button
          onClick={() => onOpen("gaming")}
          aria-label="Open Gaming Mode"
          className="btn-primary grid size-11 shrink-0 place-items-center rounded-[12px] bg-primary text-primary-ink"
        >
          <PlayFilled fontSize={20} aria-hidden />
        </button>
      </div>
    </SideCard>
  );
}

export function DashboardPage({
  userName,
  onScan,
  scanning,
  finishedAt,
  onOpen,
}: {
  userName: string | null;
  onScan: () => void;
  scanning: boolean;
  finishedAt: number | null;
  onOpen: Open;
}) {
  const { data, load, ensure } = useSys();
  useEffect(() => ensure("get_memory"), [ensure]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_280px] gap-4">
      <div className="flex min-w-0 flex-col gap-4">
        <Greeting name={userName} />
        <ScanCard onScan={onScan} scanning={scanning} finishedAt={finishedAt} />
        <div>
          <div className="mb-2.5 flex items-center gap-2.5">
            <PulseRegular fontSize={22} className="text-accent" aria-hidden />
            <h2 className="text-[1.125rem] font-semibold">System Overview</h2>
            <span className="ml-auto text-secondary text-muted">Last scan: {finishedAt ? formatAgo(finishedAt) : "Not scanned yet"}</span>
          </div>
          <StatCards data={data} retry={load} onOpen={onOpen} />
        </div>
        <div data-tour="findings">
          <TopFindings data={data} retry={load} onOpen={onOpen} />
        </div>
      </div>
      <aside aria-label="Quick panel" className="flex flex-col gap-4 pt-1">
        <QuickActions onOpen={onOpen} />
        <Performance />
        <GameProfile onOpen={onOpen} />
      </aside>
    </div>
  );
}
