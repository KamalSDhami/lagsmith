import type { ReactNode } from "react";
import type { FluentIcon } from "@fluentui/react-icons";
import { InfoRegular } from "@fluentui/react-icons";
import { cn } from "../../lib/cn";

/** Pill tabs with an icon and a count (v3 storage chips). Same roles as ui/Tabs so tests find them by name. */
export function IconTabs<T extends string>({
  value,
  onChange,
  items,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { id: T; label: string; icon: FluentIcon }[];
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
      {items.map(({ id, label: text, icon: Icon }) => (
        <button
          key={id}
          role="tab"
          aria-selected={id === value}
          onClick={() => onChange(id)}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-body font-medium transition-colors",
            id === value ? "border-accent-line bg-accent-soft text-accent" : "border-line bg-surface text-ink hover:bg-subtle",
          )}
        >
          <Icon fontSize={18} aria-hidden />
          {text}
        </button>
      ))}
    </div>
  );
}

/** Small "i" with a native tooltip, as in the Hardware tiles. */
export function Hint({ text }: { text: string }) {
  return (
    <span title={text} aria-label={text} role="img" className="inline-grid place-items-center text-muted">
      <InfoRegular fontSize={18} aria-hidden />
    </span>
  );
}

/** Card heading used by the right-hand column: icon, title, optional aside. */
export function SideHead({ icon: Icon, title, id, aside }: { icon: FluentIcon; title: string; id: string; aside?: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon fontSize={22} className="text-accent" aria-hidden />
      <h2 id={id} className="text-[1.0625rem] font-semibold">
        {title}
      </h2>
      {aside && <span className="ml-auto">{aside}</span>}
    </div>
  );
}
