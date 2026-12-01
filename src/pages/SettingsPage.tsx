import { useState, type ReactNode } from "react";
import {
  ArrowLeftRegular,
  ChatRegular,
  ChevronRightRegular,
  CodeRegular,
  CompassNorthwestRegular,
  FlashRegular,
  GaugeRegular,
  InfoRegular,
  OpenRegular,
  PaintBrushRegular,
  PanelLeftRegular,
  PersonKeyRegular,
  RamRegular,
  ScalesRegular,
  ShieldKeyholeRegular,
  ShieldRegular,
  WeatherSunnyRegular,
  WindowRegular,
  BookRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import { Page } from "../components/Page";
import { replayTour } from "../components/Tour";
import { Card } from "../components/ui/card";
import { Segmented } from "../components/ui/segmented";
import { ThresholdStepper } from "../components/ui/stepper";
import { Switch } from "../components/ui/switch";
import { Badge } from "../components/ui/badge";
import { LogoMark } from "../components/Logo";
import { act, errorMessage, inTauri } from "../lib/api";
import { useSettings, type SidebarPref, type ThemePref } from "../lib/settings";
import pkg from "../../package.json";

const THEMES: { id: ThemePref; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];
const SIDEBARS: { id: SidebarPref; label: string }[] = [
  { id: "auto", label: "Automatic" },
  { id: "expanded", label: "Expanded" },
  { id: "collapsed", label: "Collapsed" },
];

const REPO = "https://github.com/KamalSDhami/lagsmith";
const PRIVACY =
  "Lagsmith sends no data to its authors and has no analytics. It reads Windows logs, hardware data and folder sizes on this PC. It contacts Microsoft only for the Windows Update driver check, and opens a web page only when you click a link.";

type Section = "general" | "appearance" | "memory" | "permissions" | "privacy" | "about";
const TITLES: Record<Section, string> = {
  general: "Startup",
  appearance: "Appearance",
  memory: "Memory auto-clean",
  permissions: "Permissions",
  privacy: "Privacy",
  about: "About Lagsmith",
};

/** Index row: icon, label, current value, chevron. The whole row is the button (Prepology pattern). */
function NavRow({ icon: Icon, label, value, onClick, external }: { icon: FluentIcon; label: string; value?: ReactNode; onClick: () => void; external?: boolean }) {
  return (
    <li>
      <button onClick={onClick} className="group flex min-h-[3.75rem] w-full items-center gap-4 px-5 text-left transition-colors hover:bg-hover">
        <Icon fontSize={22} className="shrink-0 text-ink" aria-hidden />
        <span className="flex-1 truncate text-[0.9375rem] font-semibold">{label}</span>
        {value && <span className="shrink-0 text-body text-muted">{value}</span>}
        {external ? (
          <OpenRegular fontSize={18} className="shrink-0 text-muted" aria-hidden />
        ) : (
          <ChevronRightRegular fontSize={18} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
        )}
      </button>
    </li>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-body font-medium text-muted">{title}</h2>
      <Card className="overflow-hidden">
        <ul className="divide-y divide-line">{children}</ul>
      </Card>
    </section>
  );
}

/** Detail row: icon tile, label + description, control right. */
function Row({ icon: Icon, label, description, children }: { icon: FluentIcon; label: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-16 items-center gap-4 px-5 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-line bg-raised text-muted">
        <Icon fontSize={20} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold">{label}</p>
        {description && <p className="text-secondary text-muted">{description}</p>}
      </div>
      {children !== undefined && <div className="shrink-0">{children}</div>}
    </div>
  );
}

export function SettingsPage() {
  const { settings, sidebar, update: save, setSidebar } = useSettings();
  const { autoClean } = settings;
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<Section | null>(null);
  /** Shows the backend error text as it is (Start with Windows only works from the installed app). */
  const update: typeof save = async (patch) => {
    const err = await save(patch);
    setError(err);
    return err;
  };
  const open = (url: string) => act("open_external", { url }).catch((e) => setError(errorMessage(e)));
  const label = (list: { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;

  const detail = (s: Section) => {
    switch (s) {
      case "general":
        return (
          <>
            <Row icon={WindowRegular} label="Start Lagsmith with Windows" description="Adds a per-user startup entry. You can switch it off here.">
              <Switch label="Start Lagsmith with Windows" checked={settings.startWithWindows} onChange={(v) => update({ startWithWindows: v })} />
            </Row>
            <Row icon={WindowRegular} label="Keep Lagsmith in the tray when closed" description="Closing the window frees its memory and leaves the tray icon running. Off: closing quits.">
              <Switch label="Keep Lagsmith in the tray when closed" checked={settings.closeToTray} onChange={(v) => update({ closeToTray: v })} />
            </Row>
          </>
        );
      case "appearance":
        return (
          <>
            <Row icon={WeatherSunnyRegular} label="Theme" description="System follows your Windows light or dark setting.">
              <Segmented label="Theme" items={THEMES} value={settings.theme} onChange={(theme) => update({ theme })} />
            </Row>
            <Row icon={PanelLeftRegular} label="Sidebar" description="Automatic: expanded on the dashboard, icons elsewhere and on windows under 1200 px. Ctrl+B toggles it.">
              <Segmented label="Sidebar" items={SIDEBARS} value={sidebar} onChange={setSidebar} />
            </Row>
          </>
        );
      case "memory":
        return (
          <>
            <Row icon={FlashRegular} label="Auto-clean memory" description="Paused during games. Never touches game or anti-cheat processes. No timer. Can cause brief slowdowns when apps reload.">
              <Switch label="Auto-clean memory" checked={autoClean.enabled} onChange={(enabled) => update({ autoClean: { ...autoClean, enabled } })} />
            </Row>
            <Row
              icon={GaugeRegular}
              label="Clean when memory use passes"
              description={autoClean.enabled ? "Cleans once when use crosses this level, then waits until it drops 10 points." : "Turn on Auto-clean to set a level."}
            >
              <ThresholdStepper
                value={autoClean.thresholdPercent}
                disabled={!autoClean.enabled}
                onChange={(thresholdPercent) => update({ autoClean: { ...autoClean, thresholdPercent } })}
              />
            </Row>
          </>
        );
      case "permissions":
        return (
          <>
            <Row icon={PersonKeyRegular} label="Admin helper" description="Asks for admin permission once per action. It never keeps admin rights.">
              <Badge tone="success" className="h-7 px-3 text-secondary">
                Asks each time
              </Badge>
            </Row>
            <Row icon={ShieldKeyholeRegular} label="Anti-cheat safety" description="Game and anti-cheat processes, files and services are never touched. Changes are refused while a game runs.">
              <Badge tone="success" className="h-7 px-3 text-secondary">
                Always on
              </Badge>
            </Row>
          </>
        );
      case "privacy":
        return <p className="px-5 py-4 text-body">{PRIVACY}</p>;
      case "about":
        return (
          <>
            <div className="flex items-center gap-4 px-5 py-4">
              <LogoMark className="size-10" />
              <div>
                <p className="text-[1.125rem] font-semibold">Lagsmith</p>
                <p className="text-secondary text-muted">Version {pkg.version}. GPL-3.0 licence.</p>
              </div>
            </div>
            <ul className="divide-y divide-line border-t border-line">
              <NavRow icon={CodeRegular} label="View on GitHub" external onClick={() => open(REPO)} />
              <NavRow icon={BookRegular} label="Documentation" external onClick={() => open(`${REPO}#readme`)} />
              <NavRow icon={ScalesRegular} label="Licence and third-party notices" external onClick={() => open(`${REPO}/blob/main/THIRD-PARTY-NOTICES.md`)} />
            </ul>
          </>
        );
    }
  };

  return (
    <Page title="Settings" subtitle="Startup, appearance, memory and privacy.">
      {error && (
        <p role="alert" className="rounded-[12px] bg-danger-soft px-4 py-3 text-body text-danger">
          {error}
        </p>
      )}

      {section ? (
        <div className="max-w-[880px]">
          <button
            onClick={() => setSection(null)}
            className="mb-3 inline-flex h-9 items-center gap-2 rounded-[10px] px-2 text-body font-medium text-accent hover:bg-hover"
          >
            <ArrowLeftRegular fontSize={18} aria-hidden />
            All settings
          </button>
          <section aria-label={TITLES[section]}>
            <h2 className="mb-2 text-[1.25rem] font-semibold">{TITLES[section]}</h2>
            <Card className="overflow-hidden divide-y divide-line animate-page">{detail(section)}</Card>
          </section>
        </div>
      ) : (
        <>
          <Card className="overflow-hidden">
            <button onClick={() => setSection("about")} className="group flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-hover">
              <LogoMark className="size-11" />
              <span className="min-w-0 flex-1">
                <span className="block text-[1.125rem] font-semibold">Lagsmith</span>
                <span className="block text-body text-muted">
                  Version {pkg.version}
                  {!inTauri && " · sample data preview"}
                </span>
              </span>
              <ChevronRightRegular fontSize={18} className="text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
            </button>
          </Card>

          <div className="grid grid-cols-2 items-start gap-5">
            <Group title="App">
              <NavRow icon={WindowRegular} label="Startup" value={settings.startWithWindows ? "Starts with Windows" : "Off"} onClick={() => setSection("general")} />
              <NavRow
                icon={PaintBrushRegular}
                label="Appearance"
                value={`${label(THEMES, settings.theme)} · ${label(SIDEBARS, sidebar)} sidebar`}
                onClick={() => setSection("appearance")}
              />
              <NavRow
                icon={RamRegular}
                label="Memory auto-clean"
                value={autoClean.enabled ? `On above ${autoClean.thresholdPercent}%` : "Off"}
                onClick={() => setSection("memory")}
              />
            </Group>
            <Group title="Safety and support">
              <NavRow icon={ShieldRegular} label="Permissions" value="Asks each time" onClick={() => setSection("permissions")} />
              <NavRow icon={InfoRegular} label="Privacy" value="No data sent" onClick={() => setSection("privacy")} />
              <NavRow icon={ChatRegular} label="Help and feedback" external onClick={() => open(`${REPO}/issues`)} />
              <NavRow icon={CompassNorthwestRegular} label="Replay the app tour" onClick={replayTour} />
            </Group>
          </div>
        </>
      )}
    </Page>
  );
}
