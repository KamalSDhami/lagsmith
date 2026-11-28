import { useState } from "react";
import { CheckmarkCircleRegular, InfoRegular } from "@fluentui/react-icons";
import { useSys } from "../lib/useSystemData";
import { Page } from "../components/Page";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { ActionBar } from "../components/ui/action-bar";
import { Show } from "../components/Show";
import { useReview } from "../components/Review";
import { useNav } from "../lib/navContext";
import { plural } from "../lib/format";
import { cn } from "../lib/cn";

export function DebloatPage() {
  const { data, load } = useSys();
  const review = useReview();
  const { go } = useNav();
  // Nothing is preselected: removing an app can't be undone.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const apps = data.get_store_apps.data ?? [];
  const chosen = apps.filter((a) => picked.has(a.id));

  const toggle = (id: string, on: boolean) =>
    setPicked((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  const remove = () => {
    review({
      title: chosen.length === 1 ? `Remove ${chosen[0].name}` : `Remove ${chosen.length} apps`,
      warning: `This cannot be undone. Lagsmith can't restore ${chosen.length === 1 ? chosen[0].name : "these apps"}; to get ${chosen.length === 1 ? "it" : "them"} back, reinstall from the Microsoft Store. ${chosen.length === 1 ? "It is" : "They are"} removed for your Windows account only.`,
      groups: [{ label: "Store apps to remove", items: chosen.map((a) => ({ label: a.name, detail: a.publisher })) }],
      changes: chosen.map((a) => ({ kind: "removeStoreApp" as const, id: a.id })),
    });
    setPicked(new Set());
  };

  return (
    <Page title="Debloat" subtitle="Leftover Microsoft Store apps you can remove.">
      <p role="note" className="flex min-h-10 items-center gap-2 rounded-[10px] bg-warning-soft px-4 py-2 text-body text-warning">
        <InfoRegular fontSize={16} className="shrink-0" aria-hidden />
        Removing an app can't be undone in Lagsmith. You can reinstall it from the Microsoft Store.
      </p>
      <Card>
        <Show load={data.get_store_apps} what="Store apps" onRetry={() => load("get_store_apps")}>
          {(list) =>
            list.length === 0 ? (
              <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-3">
                <p className="flex items-center gap-3 text-body">
                  <span className="grid size-9 place-items-center rounded-[10px] bg-success-soft text-success">
                    <CheckmarkCircleRegular fontSize={20} aria-hidden />
                  </span>
                  Nothing to remove. No removable Store apps found.
                </p>
                <Button variant="outline" size="sm" onClick={() => go("storage")}>
                  Free space in Storage Cleaner
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-line" aria-label="Store apps">
                {list.map((a) => (
                  <li key={a.id} data-testid={`app-${a.id}`}>
                    {/* The whole row toggles. */}
                    <label className={cn("flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3 hover:bg-subtle")}>
                      <Checkbox label={`Select ${a.name}`} checked={picked.has(a.id)} onChange={(on) => toggle(a.id, on)} />
                      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-subtle text-body font-semibold">
                        {a.name.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-card font-medium">{a.name}</div>
                        <div className="truncate text-secondary text-muted" title={a.id}>
                          {a.publisher}
                        </div>
                      </div>
                    </label>
                  </li>
                ))}
              </ul>
            )
          }
        </Show>
      </Card>
      <p className="text-secondary text-muted">Lagsmith only shows a fixed list of Store apps. Nothing outside the list is touched.</p>
      {chosen.length > 0 && (
        <ActionBar summary={`${plural(chosen.length, "app", "apps")} selected`}>
          <Button variant="ghost" onClick={() => setPicked(new Set())}>
            Clear
          </Button>
          <Button variant="destructive" onClick={remove}>
            Remove {plural(chosen.length, "app", "apps")}
          </Button>
        </ActionBar>
      )}
    </Page>
  );
}
