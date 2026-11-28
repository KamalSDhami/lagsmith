import { useState, type ReactNode } from "react";
import {
  BookRegular,
  ChatRegular,
  ChevronRightRegular,
  CodeRegular,
  FlashRegular,
  GaugeRegular,
  InfoRegular,
  OpenRegular,
  PaintBrushRegular,
  PanelLeftRegular,
  PersonKeyRegular,
  PlayCircleRegular,
  RamRegular,
  ScalesRegular,
  SettingsRegular,
  ShieldKeyholeRegular,
  ShieldRegular,
  WeatherSunnyRegular,
  WindowRegular,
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
import { cn } from "../lib/cn";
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

const SECTIONS: { id: string; label: string; icon: FluentIcon }[] = [
  { id: "general", label: "General", icon: SettingsRegular },
  { id: "appearance", label: "Appearance", icon: PaintBrushRegular },
  { id: "memory", label: "Memory", icon: RamRegular },
  { id: "permissions", label: "Permissions", icon: ShieldRegular },
  { id: "about", label: "About", icon: InfoRegular },
];

/** Row: icon tile, label + description, control right. */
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

function Section({ id, icon: Icon, title, subtitle, children }: { id: string; icon: FluentIcon; title: string; subtitle: string; children: ReactNode }) {
  return (
    <section id={`settings-${id}`} aria-label={title} className="scroll-mt-4">
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <Icon fontSize={24} className="text-accent" aria-hidden />
          <div>
            <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
            <p className="text-secondary text-muted">{subtitle}</p>
          </div>
        </div>
        <div className="divide-y divide-line">{children}</div>
      </Card>
    </section>
  );
}

function LinkRow({ icon: Icon, children, onClick, external }: { icon: FluentIcon; children: ReactNode; onClick: () => void; external?: boolean }) {
  return (
    <button onClick={onClick} className="group flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-body font-medium hover:bg-hover">
      <Icon fontSize={20} className="shrink-0 text-muted" aria-hidden />
      <span className="flex-1 truncate">{children}</span>
      {external ? (
        <OpenRegular fontSize={16} className="text-muted" aria-hidden />
      ) : (
        <ChevronRightRegular fontSize={16} className="text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
      )}
    </button>
  );
}

export function SettingsPage() {
  const { settings, sidebar, update: save, setSidebar } = useSettings();
  const { autoClean } = settings;
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState("general");
  const [showPrivacy, setShowPrivacy] = useState(true);
  /** Shows the backend error text as it is (Start with Windows only works from the installed app). */
  const update: typeof save = async (patch) => {
    const err = await save(patch);
    setError(err);
    return err;
  };
  const open = (url: string) => act("open_external", { url }).catch((e) => setError(errorMessage(e)));
  const jump = (id: string) => {
    setActive(id);
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <Page title="Settings" subtitle="Customize Lagsmith to fit your setup and workflow.">
      {error && (
        <p role="alert" className="rounded-[12px] bg-danger-soft px-4 py-3 text-body text-danger">
          {error}
        </p>
      )}
      <div className="grid grid-cols-[200px_minmax(0,1fr)_300px] items-start gap-4">
        <Card className="sticky top-4 p-3">
          <nav aria-label="Settings sections">
            <ul className="space-y-1">
              {SECTIONS.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <button
                    onClick={() => jump(id)}
                    aria-current={active === id ? "true" : undefined}
                    className={cn(
                      "flex h-11 w-full items-center gap-3 rounded-[10px] border px-3 text-left text-body font-medium transition-colors",
                      active === id ? "border-accent-line bg-accent-soft text-ink" : "border-transparent text-ink hover:bg-hover",
                    )}
                  >
                    <Icon fontSize={20} className={active === id ? "text-accent" : "text-muted"} aria-hidden />
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Section id="general" icon={SettingsRegular} title="General" subtitle="Core behavior and startup options.">
            <Row icon={WindowRegular} label="Start Lagsmith with Windows" description="Adds a per-user startup entry. You can switch it off here.">
              <Switch label="Start Lagsmith with Windows" checked={settings.startWithWindows} onChange={(v) => update({ startWithWindows: v })} />
            </Row>
            <Row icon={PlayCircleRegular} label="Welcome tour" description="A short walk through the main parts of Lagsmith.">
              <button onClick={replayTour} className="inline-flex h-9 items-center rounded-[10px] border border-line bg-surface px-3.5 text-body font-medium hover:bg-hover">
                Show tour
              </button>
            </Row>
          </Section>

          <Section id="appearance" icon={PaintBrushRegular} title="Appearance" subtitle="Customize how Lagsmith looks and behaves.">
            <Row icon={WeatherSunnyRegular} label="Theme" description="System follows your Windows light or dark setting.">
              <Segmented label="Theme" items={THEMES} value={settings.theme} onChange={(theme) => update({ theme })} />
            </Row>
            <Row icon={PanelLeftRegular} label="Sidebar behavior" description="Automatic: expanded on the dashboard, icons elsewhere and on windows under 1200 px. Ctrl+B toggles it.">
              <Segmented label="Sidebar" items={SIDEBARS} value={sidebar} onChange={setSidebar} />
            </Row>
          </Section>

          <Section id="memory" icon={RamRegular} title="Memory" subtitle="Manage automatic memory cleanup.">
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
          </Section>

          <Section id="permissions" icon={ShieldRegular} title="Permissions" subtitle="How Lagsmith requests elevated access.">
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
          </Section>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <LogoMark className="size-9" />
              <span className="text-[1.25rem] font-semibold">Lagsmith</span>
              <span className="tnum ml-auto rounded-full border border-line bg-raised px-2.5 py-0.5 text-caption font-medium text-muted">v{pkg.version}</span>
            </div>
            <p className="mt-2 text-body text-muted">Finds out why your PC lags or crashes, and fixes only what you tick.</p>
            <div className="mt-3 border-t border-line pt-2">
              <LinkRow icon={CodeRegular} external onClick={() => open(REPO)}>
                View on GitHub
              </LinkRow>
              <LinkRow icon={BookRegular} external onClick={() => open(`${REPO}#readme`)}>
                Documentation
              </LinkRow>
              <LinkRow icon={ChatRegular} external onClick={() => open(`${REPO}/issues`)}>
                Send feedback
              </LinkRow>
            </div>
          </Card>

          <section id="settings-about" aria-label="About" className="scroll-mt-4">
            <Card className="p-5">
              <div className="flex items-center gap-2.5">
                <InfoRegular fontSize={22} className="text-accent" aria-hidden />
                <h2 className="text-[1.0625rem] font-semibold">About this app</h2>
              </div>
              <div className="mt-3">
                <LinkRow icon={ShieldRegular} onClick={() => setShowPrivacy((s) => !s)}>
                  Privacy
                </LinkRow>
                {showPrivacy && <p className="mx-3 mb-2 text-secondary text-muted">{PRIVACY}</p>}
                <LinkRow icon={ScalesRegular} external onClick={() => open(`${REPO}/blob/main/THIRD-PARTY-NOTICES.md`)}>
                  Licence (MIT) and notices
                </LinkRow>
              </div>
              {!inTauri && <p className="mt-3 text-caption text-warning">Sample data. This is a preview with made-up values, not this PC.</p>}
            </Card>
          </section>
        </div>
      </div>
    </Page>
  );
}
