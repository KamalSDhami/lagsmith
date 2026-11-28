import { LaptopRegular, PlayRegular, SpinnerIosRegular } from "@fluentui/react-icons";
import { Button } from "./ui/button";
import { formatAgo } from "../lib/format";

/** Flat tint, token colours only, so it reads the same in light and dark. 88 px tall (spec 7). */
export function ScanHero({ onScan, scanning, finishedAt }: { onScan: () => void; scanning: boolean; finishedAt: number | null }) {
  return (
    <section
      aria-labelledby="scan-title"
      className="flex h-20 shrink-0 items-center gap-4 rounded-[16px] border border-line bg-accent-soft px-5"
    >
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-surface text-accent">
        <LaptopRegular fontSize={32} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="scan-title" className="text-metric font-semibold tracking-tight text-ink">
          Scan your PC
        </h2>
        <p className="text-body text-muted">
          Read stability, storage, memory and startup data in one pass.
          {finishedAt ? ` Last scanned ${formatAgo(finishedAt)}.` : ""}
        </p>
      </div>
      <Button size="lg" onClick={onScan} disabled={scanning} className="shrink-0">
        {scanning ? (
          <SpinnerIosRegular fontSize={20} aria-hidden className="motion-safe:animate-spin" />
        ) : (
          <PlayRegular fontSize={20} aria-hidden />
        )}
        <span aria-live="polite">{scanning ? "Scanning…" : "Scan Now"}</span>
      </Button>
    </section>
  );
}
