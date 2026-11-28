import { InfoRegular } from "@fluentui/react-icons";
import { inTauri } from "../lib/api";

/** Preview-only pill in the title bar (never rendered inside the Tauri window), so screenshots are never mistaken for this PC. */
export function SampleBanner() {
  if (inTauri) return null;
  return (
    <div role="status" title="Sample data. You are viewing a preview with made-up values, not this PC." className="flex h-7 items-center gap-1.5 rounded-full bg-warning-soft px-3 text-caption font-medium text-warning">
      <InfoRegular fontSize={16} aria-hidden />
      <span>Sample data.<span className="sr-only"> You are viewing a preview with made-up values, not this PC.</span></span>
    </div>
  );
}
