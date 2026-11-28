import type { ReactNode } from "react";
import {
  CheckmarkCircleFilled,
  CheckmarkRegular,
  CircleRegular,
  FlashRegular,
  LayerRegular,
  PowerRegular,
  ShieldCheckmarkRegular,
  WarningFilled,
  type FluentIcon,
} from "@fluentui/react-icons";
import type { AntiCheat, GamePreset, SystemState } from "../../types";
import { useSys } from "../../lib/useSystemData";
import { valorantRequirements, VALORANT_NOTE, type Check } from "../../lib/requirements";
import { PROTECTED_REASON } from "../../lib/protected";
import { Card } from "../ui/card";
import { Badge } from "../ui/badge";
import { Show } from "../Show";
import { cn } from "../../lib/cn";

export type Profile = GamePreset;

const PROFILES: { id: Profile; title: string; hint: string; icon: FluentIcon }[] = [
  { id: "off", title: "Off", hint: "No changes", icon: PowerRegular },
  { id: "balanced", title: "Balanced", hint: "Game Mode, Balanced power", icon: LayerRegular },
  { id: "competitive", title: "Competitive", hint: "Max performance", icon: FlashRegular },
];

/** Preset choices for a Select (game profiles use the same three presets as the picker below). */
export const PRESET_OPTIONS: { value: Profile; label: string }[] = PROFILES.map((p) => ({ value: p.id, label: p.title }));

/** True when Riot Vanguard is installed. The one game Lagsmith can name from real data. */
export const hasVanguard = (ac: AntiCheat[] | undefined) => !!ac?.some((a) => /vanguard/i.test(a.name));

/** Three profiles, one choice. Picking one only changes what is staged; Windows is untouched until Review. */
export function ProfilePicker({ value, onChange }: { value: Profile; onChange: (p: Profile) => void }) {
  return (
    <div role="radiogroup" aria-label="Gaming profile" className="grid gap-3 @[34rem]:grid-cols-3">
      {PROFILES.map(({ id, title, hint, icon: Icon }, idx) => {
        const on = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
              if (!step) return;
              e.preventDefault();
              const n = (idx + step + PROFILES.length) % PROFILES.length;
              onChange(PROFILES[n].id);
              e.currentTarget.parentElement?.querySelectorAll<HTMLElement>("[role=radio]")[n]?.focus();
            }}
            className={cn(
              "relative flex min-h-[3.75rem] items-center gap-3 rounded-[12px] border px-3.5 py-2 text-left transition-colors",
              on ? "border-accent bg-accent-soft" : "border-line bg-raised hover:border-strong hover:bg-hover",
            )}
          >
            <Icon fontSize={24} aria-hidden className={on ? "text-accent" : "text-muted"} />
            <span className="min-w-0">
              <span className="block text-card font-semibold">{title}</span>
              <span className="block text-caption text-muted">{hint}</span>
            </span>
            {on && (
              <span aria-hidden className="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full bg-primary text-primary-ink">
                <CheckmarkRegular fontSize={13} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function CheckIcon({ state }: { state: Check | "running" | "stopped" }) {
  if (state === "pass" || state === "running") return <CheckmarkCircleFilled fontSize={20} className="shrink-0 text-success" aria-hidden />;
  if (state === "fail") return <WarningFilled fontSize={20} className="shrink-0 text-warning" aria-hidden />;
  return <CircleRegular fontSize={20} className="shrink-0 text-muted" aria-hidden />;
}

function Line({ state, title, sub, children }: { state: Check | "running" | "stopped"; title: ReactNode; sub: string; children: ReactNode }) {
  return (
    <li className="flex min-h-14 items-center gap-3 px-5 py-2">
      <CheckIcon state={state} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-body font-medium">{title}</div>
        <div className="truncate text-secondary text-muted">{sub}</div>
      </div>
      {children}
    </li>
  );
}

const tone = (c: Check) => (c === "pass" ? "success" : c === "fail" ? "warning" : "neutral");

/**
 * VALORANT readiness: anti-cheat services (read-only), Secure Boot and TPM. Ready means both Windows requirements are met.
 * Nothing here changes anything. Focus id "valorant".
 */
export function ValorantCard({ title = "VALORANT readiness", hint }: { title?: string; hint: ReactNode }) {
  const { data, load } = useSys();
  const sy = data.get_system;
  const s: SystemState | undefined = sy.status === "ok" ? sy.data : undefined;
  const r = s ? valorantRequirements(s) : undefined;
  const ready = r ? !r.failing && r.secureBoot.state === "pass" : null;
  return (
    <Card className="flex flex-col" role="region" aria-labelledby="ac-title" data-focus-id="valorant">
      <div className="flex items-center gap-2.5 px-5 pt-5 pb-3">
        <ShieldCheckmarkRegular fontSize={22} className="text-accent" aria-hidden />
        <h2 id="ac-title" className="text-[1.0625rem] font-semibold">
          {title}
        </h2>
        {hint}
        {r && (
          <Badge tone={ready ? "success" : r.failing ? "warning" : "neutral"} className="ml-auto">
            {ready ? "Ready" : r.failing ? "Not ready" : "Check needed"}
          </Badge>
        )}
      </div>
      <ul className="divide-y divide-line border-t border-line">
        <AntiCheatLines />
        <Show load={sy} what="Secure Boot and TPM state" onRetry={() => load("get_system")}>
          {(st) => {
            const q = valorantRequirements(st);
            return (
              <>
                <Line state={q.secureBoot.state} title="Secure Boot" sub="Required by Vanguard">
                  <Badge tone={tone(q.secureBoot.state)}>{q.secureBoot.label}</Badge>
                </Line>
                <Line state={q.tpm.state} title="TPM" sub="Trusted Platform Module">
                  <Badge tone={tone(q.tpm.state)}>{q.tpm.label}</Badge>
                </Line>
              </>
            );
          }}
        </Show>
      </ul>
      {r?.failing && (
        <p role="note" className="mx-5 mt-3 rounded-[10px] bg-warning-soft px-3 py-2 text-secondary text-warning">
          {VALORANT_NOTE} Lagsmith never changes them.
        </p>
      )}
      <p className="px-5 py-3 text-caption text-muted">{PROTECTED_REASON}.</p>
    </Card>
  );
}

/** Anti-cheat rows come from get_anticheat. An empty list says so; a failed read shows its own error. */
function AntiCheatLines() {
  const { data, load } = useSys();
  return (
    <Show load={data.get_anticheat} what="anti-cheat status" onRetry={() => load("get_anticheat")}>
      {(list: AntiCheat[]) =>
        list.length === 0 ? (
          <li className="px-5 py-3 text-body text-muted">No anti-cheat software found.</li>
        ) : (
          <>
            {list.map((a) => (
              <Line
                key={`${a.name}-${a.service}`}
                state={a.state === "running" ? "running" : a.state === "stopped" ? "stopped" : "unknown"}
                title={
                  <>
                    {a.name} <span className="font-normal text-muted">({a.service})</span>
                  </>
                }
                sub={`${a.installed ? "Installed" : "Not installed"}, start type ${a.startType || "unknown"}`}
              >
                <Badge tone={a.state === "running" ? "success" : "neutral"}>{a.state === "running" ? "Running" : a.state === "stopped" ? "Stopped" : "Missing"}</Badge>
              </Line>
            ))}
          </>
        )
      }
    </Show>
  );
}
