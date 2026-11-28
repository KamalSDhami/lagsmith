import { cn } from "../../lib/cn";

/** Accessible on/off switch. `checked: null` renders an "Unknown" state that can't be toggled. */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean | null;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  const unknown = checked === null;
  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={unknown ? "mixed" : checked}
      aria-label={label}
      disabled={disabled || unknown}
      onClick={() => !unknown && onChange?.(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
        checked ? "bg-accent-bar" : "bg-off",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "inline-block size-[22px] rounded-full bg-white shadow-sm transition-transform",
          checked ? "translate-x-[1.4375rem]" : "translate-x-[3px]",
        )}
      />
    </button>
  );
  if (!unknown) return control;
  return (
    <span className="flex items-center gap-2">
      <span className="text-secondary text-muted">Unknown</span>
      {control}
    </span>
  );
}
