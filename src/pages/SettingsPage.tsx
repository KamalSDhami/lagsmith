import { useState, type ReactNode } from "react";
import { OpenRegular } from "@fluentui/react-icons";
import { Page, SectionTitle } from "../components/Page";
import { replayTour } from "../components/Tour";
import { Card } from "../components/ui/card";
import { Segmented } from "../components/ui/segmented";
import { ThresholdStepper } from "../components/ui/stepper";
import { Switch } from "../components/ui/switch";
import { act, errorMessage, inTauri } from "../lib/api";
import { Button } from "../components/ui/button";
import { useSettings, type SidebarPref, type ThemePref } from "../lib/settings";
import pkg from "../../package.json";

/** One settings row: label + one-line description left, control right, min height 56 (spec 9.10). */
function Row({ label, description, children, id }: { label: string; description?: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <div id={id} className="flex min-h-16 items-center justify-between gap-8 px-5 py-3.5">
      <div className="min-w-0">
        <p className="text-body font-medium">{label}</p>
        {description && <p className="text-secondary text-muted">{description}</p>}
      </div>
      {children !== undefined && <div className="shrink-0">{children}</div>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <SectionTitle>{title}</SectionTitle>
      <Card className="divide-y divide-line">{children}</Card>
    </section>
  );
}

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

function LinkButton({ url, children, onError }: { url: string; children: ReactNode; onError: (m: string) => void }) {
  return (
    <Button variant="outline" size="sm" onClick={() => act("open_external", { url }).catch((e) => onError(errorMessage(e)))}>
      {children}
      <OpenRegular fontSize={16} aria-hidden />
    </Button>
  );
}

export function SettingsPage() {
  const { settings, sidebar, update: save, setSidebar } = useSettings();
  const { autoClean } = settings;
  const [error, setError] = useState<string | null>(null);
  /** Shows the backend error text as it is (Start with Windows only works from the installed app). */
  const update: typeof save = async (patch) => {
    const err = await save(patch);
    setError(err);
    return err;
  };

  return (
    <Page title="Settings" subtitle="Changes apply as soon as you make them." rootClassName="max-w-[720px]">
      <div className="flex flex-col gap-6">
        {error && (
          <p role="alert" className="rounded-[12px] bg-danger-soft px-4 py-3 text-body text-danger">
            {error}
          </p>
        )}
        <Section title="General">
          <Row label="Start Lagsmith with Windows" description="Adds a per-user startup entry. Switch it off here to remove it.">
            <Switch
              label="Start Lagsmith with Windows"
              checked={settings.startWithWindows}
              onChange={(v) => update({ startWithWindows: v })}
            />
          </Row>
        </Section>

        <Section title="Appearance">
          <Row label="Theme" description="System follows your Windows light or dark setting.">
            <Segmented label="Theme" items={THEMES} value={settings.theme} onChange={(theme) => update({ theme })} />
          </Row>
          <Row label="Sidebar" description="Automatic collapses to icons when the window is narrower than 1200 px. Ctrl+B toggles it.">
            <Segmented label="Sidebar" items={SIDEBARS} value={sidebar} onChange={setSidebar} />
          </Row>
        </Section>

        <Section title="Memory">
          <Row
            label="Auto-clean memory"
            description="Paused during games. Never touches game or anti-cheat processes. No timer. Can cause brief slowdowns when apps reload."
          >
            <Switch
              label="Auto-clean memory"
              checked={autoClean.enabled}
              onChange={(enabled) => update({ autoClean: { ...autoClean, enabled } })}
            />
          </Row>
          <Row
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

        <Section title="Permissions">
          <Row label="Admin helper" description="Lagsmith asks for admin permission once per action. It never keeps admin rights." />
        </Section>

        <Section title="About">
          <Row label="Welcome tour" description="A short walk through the main parts of Lagsmith.">
            <Button variant="outline" size="sm" onClick={replayTour}>
              Show tour
            </Button>
          </Row>
          <Row label="Version">
            <span className="tnum text-body text-muted">{pkg.version}</span>
          </Row>
          <Row label="Licences" description="Lagsmith is MIT licensed. Third-party notices are in THIRD-PARTY-NOTICES.md in the project repository.">
            <LinkButton url={`${REPO}/blob/main/THIRD-PARTY-NOTICES.md`} onError={setError}>
              Open notices
            </LinkButton>
          </Row>
          <Row
            label="Privacy"
            description="Lagsmith sends no data to its authors and has no analytics. It reads Windows logs, hardware data and folder sizes on this PC. It contacts Microsoft only for the Windows Update driver check, and opens a web page only when you click a link."
          />
          <Row label="Project">
            <LinkButton url={REPO} onError={setError}>
              github.com/KamalSDhami/lagsmith
            </LinkButton>
          </Row>
          {!inTauri && <Row label="Data" description="Sample data. This is a preview with made-up values, not this PC." />}
        </Section>
      </div>
    </Page>
  );
}
