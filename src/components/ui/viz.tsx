import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { FluentIcon } from "@fluentui/react-icons";
import { call, inTauri } from "../../lib/api";
import type { Perf } from "../../types";
import { cn } from "../../lib/cn";

type Tone = "accent" | "success" | "warning" | "danger" | "data";
const STROKE: Record<Tone, string> = {
  accent: "var(--color-accent)",
  success: "var(--color-success)",
  warning: "var(--color-warning)",
  danger: "var(--color-danger)",
  data: "var(--color-data-1)",
};

/** Circular progress (v3 rings). value 0..1. Children sit in the middle. */
export function Ring({
  value,
  size = 56,
  stroke = 5,
  tone = "accent",
  label,
  children,
  className,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: Tone;
  label: string;
  children?: ReactNode;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <div
      role="img"
      aria-label={`${label}: ${Math.round(v * 100)}%`}
      className={cn("relative grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={STROKE[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          className="transition-[stroke-dasharray] duration-700 ease-out"
        />
      </svg>
      <span className="relative tnum">{children}</span>
    </div>
  );
}

/** Small line chart with a soft fill. values are 0..100. */
export function Sparkline({ values, tone = "accent", height = 40, className }: { values: number[]; tone?: Tone; height?: number; className?: string }) {
  const id = useId();
  if (values.length < 2) return <div className={className} style={{ height }} />;
  const w = 100;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, height - (Math.min(100, Math.max(0, v)) / 100) * (height - 4) - 2]);
  const line = pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className={cn("w-full", className)} style={{ height }} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={STROKE[tone]} stopOpacity="0.28" />
          <stop offset="1" stopColor={STROKE[tone]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${line} ${w},${height}`} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={STROKE[tone]} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** Rounded square holding an icon (v3 card heads). */
export function IconTile({ icon: Icon, tone = "accent", size = "md", className }: { icon: FluentIcon; tone?: Tone | "muted"; size?: "sm" | "md" | "lg"; className?: string }) {
  const ink = { muted: "text-muted", data: "text-data-1", accent: "text-accent", success: "text-success", warning: "text-warning", danger: "text-danger" }[tone];
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-[10px] border border-line bg-raised",
        size === "sm" ? "size-8" : size === "lg" ? "size-12 rounded-[12px]" : "size-10",
        ink,
        className,
      )}
    >
      <Icon fontSize={size === "sm" ? 18 : size === "lg" ? 26 : 22} aria-hidden />
    </span>
  );
}

/** Horizontal bar 0..1 with a rounded track. */
export function Bar({ value, tone = "data", className, label }: { value: number; tone?: Tone; className?: string; label: string }) {
  const v = Math.min(1, Math.max(0, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} className={cn("h-2 overflow-hidden rounded-full bg-raised", className)}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${v * 100}%`, background: STROKE[tone] }} />
    </div>
  );
}

/**
 * Live load (get_perf), polled every 2 s while the page is visible, with a short history for sparklines.
 * Outside the app the mock returns fixed values; a little jitter keeps the preview honest about being live.
 */
export function usePerf(keep = 40) {
  const [now, setNow] = useState<Perf | null>(null);
  const hist = useRef<Perf[]>([]);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      if (document.hidden) return;
      try {
        let p = await call("get_perf");
        if (!inTauri) p = { ...p, cpu: jit(p.cpu), disk: jit(p.disk), gpu: p.gpu === null ? null : jit(p.gpu) };
        // Whole percentages: Windows reports fractions, people read Task Manager-style integers.
        const r = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
        p = { cpu: r(p.cpu), memory: r(p.memory), disk: r(p.disk), gpu: p.gpu === null ? null : r(p.gpu) };
        if (!alive) return;
        hist.current = [...hist.current, p].slice(-keep);
        setNow(p);
      } catch {
        /* keep the last value; the card says "Not available" when there is none */
      }
    };
    void tick();
    const t = window.setInterval(tick, 2000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [keep]);
  return { now, history: hist.current };
}

const jit = (v: number) => Math.max(0, Math.min(100, Math.round(v + (Math.random() - 0.5) * 8)));
