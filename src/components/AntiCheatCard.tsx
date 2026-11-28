import type { ReactNode } from "react";
import { LockClosedRegular } from "@fluentui/react-icons";
import { useSys } from "../lib/useSystemData";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Show } from "./Show";
import { PROTECTED_REASON } from "../lib/protected";
import { cn } from "../lib/cn";

/** Read-only anti-cheat status from get_anticheat. Hugs its rows (spec 2.3). */
export function AntiCheatCard({
  className,
  title = "Anti-cheat status",
  focusId,
  children,
}: {
  className?: string;
  title?: string;
  focusId?: string;
  children?: ReactNode;
}) {
  const { data, load } = useSys();
  return (
    <Card className={cn("flex flex-col", className)} aria-labelledby="ac-title" data-focus-id={focusId}>
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <LockClosedRegular fontSize={16} className="text-muted" aria-hidden />
        <h2 id="ac-title" className="text-card font-semibold">
          {title}
        </h2>
      </div>
      <Show load={data.get_anticheat} what="anti-cheat status" onRetry={() => load("get_anticheat")}>
        {(list) =>
          list.length === 0 ? (
            <p className="px-4 py-2 text-body text-muted">No anti-cheat software found.</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {list.map((a) => (
                <li key={`${a.name}-${a.service}`} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-body font-medium">
                      {a.name} <span className="font-normal text-muted">({a.service})</span>
                    </div>
                    <div className="text-secondary text-muted">
                      {a.installed ? "Installed" : "Not installed"}, start type {a.startType || "unknown"}
                    </div>
                  </div>
                  <Badge tone={a.state === "running" ? "success" : "neutral"}>
                    {a.state === "running" ? "Running" : a.state === "stopped" ? "Stopped" : "Missing"}
                  </Badge>
                </li>
              ))}
            </ul>
          )
        }
      </Show>
      {children && <div className="border-t border-line pt-3">{children}</div>}
      <p className="border-t border-line px-4 py-3 text-caption text-muted">{PROTECTED_REASON}.</p>
    </Card>
  );
}
