import { InfoRegular } from "@fluentui/react-icons";
import { Button } from "./ui/button";

/** A repair that outlived its window (or was started elsewhere) is still running. */
export function BackgroundRepairBanner({ tools, onRefresh }: { tools: string[]; onRefresh: () => void }) {
  return (
    <div role="status" data-testid="background-repair" className="flex items-center gap-3 rounded-[12px] bg-info-soft px-4 py-3 text-info">
      <InfoRegular fontSize={20} aria-hidden className="shrink-0" />
      <p className="min-w-0 flex-1 text-body">
        A repair is still running in the background ({tools.join(", ")}). Results appear here when it finishes.
      </p>
      <Button size="sm" variant="outline" onClick={onRefresh} className="shrink-0">
        Refresh
      </Button>
    </div>
  );
}
