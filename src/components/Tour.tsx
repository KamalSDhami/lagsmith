import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "./ui/button";

const KEY = "lagsmith.tour.v1";
export const TOUR_EVENT = "lagsmith:tour";

const STEPS = [
  {
    target: "nav",
    title: "Everything in one place",
    body: "Diagnostics find out why your PC lags or crashes. Optimization and System fix it. Every change shows a review first and can be undone from History.",
  },
  { target: "scan", title: "Start with a scan", body: "Reads this PC in one pass, in about 20 seconds. A scan never changes anything." },
  { target: "findings", title: "What to fix first", body: "Each finding shows its evidence and opens the page that fixes it. Fixed ones are marked resolved after the next scan." },
  { target: "settings", title: "Make it yours", body: "Theme, sidebar and memory auto-clean live in Settings. You can replay this tour there." },
];

/** Replays the tour from anywhere (Settings). */
export function replayTour() {
  window.dispatchEvent(new Event(TOUR_EVENT));
}

type Rect = { top: number; left: number; width: number; height: number };

/**
 * First-run coach marks. Non-blocking on purpose: no click-catching overlay, so the app stays usable while it shows.
 * Skips steps whose target isn't on screen. Not shown to automated browsers (navigator.webdriver) unless ?tour=1.
 */
export function Tour() {
  const [step, setStep] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    const forced = new URLSearchParams(location.search).has("tour");
    if (forced || (!navigator.webdriver && !localStorage.getItem(KEY))) setStep(0);
    const replay = () => setStep(0);
    window.addEventListener(TOUR_EVENT, replay);
    return () => window.removeEventListener(TOUR_EVENT, replay);
  }, []);

  const visible = (i: number) => !!document.querySelector(`[data-tour="${STEPS[i]?.target}"]`);
  const next = (from: number) => {
    let i = from;
    while (i < STEPS.length && !visible(i)) i++;
    if (i >= STEPS.length) return finish();
    setStep(i);
  };
  const finish = () => {
    localStorage.setItem(KEY, "1");
    setStep(null);
  };

  useLayoutEffect(() => {
    if (step === null) return;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${STEPS[step].target}"]`);
      if (!el) return next(step + 1);
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: Math.min(r.height, window.innerHeight - r.top - 8) });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    if (step === null) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && finish();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [step]);

  if (step === null || !rect) return null;
  const s = STEPS[step];
  const right = rect.left + rect.width + 16 + 320 < window.innerWidth;
  const pos = right
    ? { left: rect.left + rect.width + 16, top: Math.min(Math.max(12, rect.top), window.innerHeight - 200) }
    : { left: Math.min(rect.left, window.innerWidth - 336), top: Math.min(rect.top + rect.height + 12, window.innerHeight - 200) };
  const shown = STEPS.map((_, i) => i).filter(visible);
  const at = shown.indexOf(step);
  const last = at === shown.length - 1;

  return createPortal(
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed z-40 rounded-[12px] ring-2 ring-accent transition-all duration-300 ease-out"
        style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.28)" }}
      />
      <div
        key={step}
        role="dialog"
        aria-label={s.title}
        style={pos}
        className="animate-pop fixed z-50 w-80 rounded-[16px] border border-line bg-raised p-5 shadow-pop"
      >
        <p className="text-caption font-medium text-muted">
          {at + 1} of {shown.length}
        </p>
        <h2 className="mt-1 text-card font-semibold">{s.title}</h2>
        <p className="mt-1.5 text-body text-muted">{s.body}</p>
        <div className="mt-5 flex items-center justify-between">
          <button onClick={finish} className="text-secondary font-medium text-muted hover:text-ink">
            Skip tour
          </button>
          <Button size="sm" onClick={() => (last ? finish() : next(step + 1))} autoFocus>
            {last ? "Done" : "Next"}
          </Button>
        </div>
      </div>
    </>,
    document.body,
  );
}
