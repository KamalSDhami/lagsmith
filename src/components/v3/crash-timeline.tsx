import { useState } from "react";
import { DataBarVerticalRegular } from "@fluentui/react-icons";
import type { Stability } from "../../types";
import { Card } from "../ui/card";
import { localDay } from "../../lib/derive";
import { isoDay, plural } from "../../lib/format";

export const SERIES = [
  { key: "blue", label: "Blue screen", color: "var(--color-danger)" },
  { key: "shutdown", label: "Unexpected shutdown", color: "var(--color-warning-icon)" },
  { key: "app", label: "App crash", color: "var(--color-data-1)" },
] as const;
export type SeriesKey = (typeof SERIES)[number]["key"];

type DayRow = { d: Date; blue: number; shutdown: number; app: number };

const H = 180;

/**
 * Per-day stacked bars of the chosen range: blue screens and unexpected shutdowns from get_stability.days,
 * app crashes counted from get_stability.appCrashes. Driver resets have no per-day dates in the contract, so they are not plotted.
 */
export function CrashTimeline({
  s,
  range,
  counts,
}: {
  s: Stability;
  range: 7 | 30;
  counts: { blue: number | null; shutdown: number | null; app: number | null; driver: number | null };
}) {
  const [on, setOn] = useState<Record<SeriesKey, boolean>>({ blue: true, shutdown: true, app: true });
  const [hover, setHover] = useState<number | null>(null);

  const today = new Date();
  const byDay = new Map(s.days.map((d) => [d.date.slice(0, 10), d]));
  const appByDay = new Map<string, number>();
  for (const a of s.appCrashes) appByDay.set(localDay(a.time), (appByDay.get(localDay(a.time)) ?? 0) + 1);
  const rows: DayRow[] = Array.from({ length: range }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (range - 1 - i));
    const k = isoDay(d);
    return { d, blue: byDay.get(k)?.blueScreens ?? 0, shutdown: byDay.get(k)?.unexpectedShutdowns ?? 0, app: appByDay.get(k) ?? 0 };
  });
  const total = (r: DayRow) => SERIES.reduce((n, x) => n + (on[x.key] ? r[x.key] : 0), 0);
  const peak = Math.max(...rows.map(total), 0);
  const max = Math.max(4, peak % 2 === 0 ? peak : peak + 1);
  const eventDays = rows.filter((r) => r.blue + r.shutdown + r.app > 0).length;
  const label = (d: Date) => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const ticks = range === 7 ? [0, 1, 2, 3, 4, 5, 6] : [0, 5, 10, 15, 20, 25, 29];

  return (
    <Card className="p-5">
      <div className="flex items-baseline gap-3">
        <div className="flex items-center gap-2.5">
          <DataBarVerticalRegular fontSize={22} className="shrink-0 text-accent" aria-hidden />
          <h2 className="text-[1.0625rem] font-semibold">Crash timeline</h2>
        </div>
        <p className="truncate text-secondary text-muted">Events per day over the last {range} days.</p>
      </div>

      <div className="mt-4 flex" role="img" aria-label={`${eventDays} days with events in the last ${range} days`}>
        <div className="relative w-8 shrink-0 text-caption text-muted" style={{ height: H }} aria-hidden>
          {[max, max / 2, 0].map((v) => (
            <span key={v} className="tnum absolute right-2 -translate-y-1/2" style={{ top: `${100 - (v / max) * 100}%` }}>
              {v}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: H }}>
            {[0, 0.5, 1].map((f) => (
              <div key={f} className="absolute inset-x-0 border-t border-line/70" style={{ top: `${f * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex">
              {rows.map((r, i) => {
                const t = total(r);
                return (
                  <div
                    key={i}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    className={`relative flex h-full flex-1 items-end justify-center rounded-[6px] ${hover === i ? "bg-subtle" : ""}`}
                  >
                    {t > 0 && (
                      <div className="flex w-[min(14px,64%)] flex-col-reverse gap-px overflow-hidden rounded-[3px]" style={{ height: `${(t / max) * 100}%` }}>
                        {SERIES.map((x) => on[x.key] && r[x.key] > 0 && <div key={x.key} style={{ height: `${(r[x.key] / t) * 100}%`, background: x.color }} />)}
                      </div>
                    )}
                    {hover === i && (
                      <div
                        className={`pointer-events-none absolute top-1 z-10 min-w-[10rem] rounded-[10px] border border-line bg-raised px-3 py-2 text-secondary whitespace-nowrap shadow-pop ${
                          i < 4 ? "left-0" : i > rows.length - 5 ? "right-0" : "left-1/2 -translate-x-1/2"
                        }`}
                      >
                        <p className="font-medium">{label(r.d)}</p>
                        {t === 0 ? (
                          <p className="text-muted">No events</p>
                        ) : (
                          SERIES.filter((x) => on[x.key] && r[x.key] > 0).map((x) => (
                            <p key={x.key} className="tnum flex items-center gap-2 text-muted">
                              <span className="size-2 rounded-full" style={{ background: x.color }} aria-hidden />
                              {plural(r[x.key], x.label.toLowerCase(), x.label.toLowerCase() + (x.key === "app" ? "es" : "s"))}
                            </p>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="relative mt-2 h-4 text-caption text-muted" aria-hidden>
            {ticks.map((i) => (
              <span key={i} className="tnum absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((i + 0.5) / range) * 100}%` }}>
                {label(rows[i].d)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <ul aria-label="Legend" className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3 text-secondary">
        <li className="text-muted">Event type</li>
        {SERIES.map((x) => (
          <li key={x.key}>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={on[x.key]}
                onChange={(e) => setOn((p) => ({ ...p, [x.key]: e.currentTarget.checked }))}
                className="size-[1.125rem]"
                style={{ accentColor: x.color }}
              />
              <span>{x.label}</span>
              <span className="tnum text-muted">({counts[x.key] ?? "-"})</span>
            </label>
          </li>
        ))}
        <li>
          <label className="flex items-center gap-2 opacity-70" title="Driver resets have no dates in the Windows log, so they are counted but not plotted.">
            <input type="checkbox" disabled className="size-[1.125rem]" />
            <span>Driver reset</span>
            <span className="tnum text-muted">({counts.driver ?? "-"})</span>
          </label>
        </li>
      </ul>
    </Card>
  );
}
