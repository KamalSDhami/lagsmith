import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckmarkRegular, ChevronDownRegular } from "@fluentui/react-icons";
import { cn } from "../../lib/cn";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
}

/**
 * Custom dropdown (combobox + listbox, WAI-ARIA select-only pattern). Fixed-position portal like Tooltip,
 * so the scrolling `main` never clips it. Keys: Enter/Space/Down open, Up/Down/Home/End move, Enter selects, Esc/Tab close.
 * The current value is on `data-value` for tests.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const current = options.find((o) => o.value === value);
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);

  const place = () => {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const up = window.innerHeight - r.bottom < options.length * 40 + 24;
    setPos({ left: r.left, top: up ? r.top - 6 : r.bottom + 6, width: r.width, up });
  };
  const show = () => {
    const i = options.findIndex((o) => o.value === value);
    setActive(i >= 0 && !options[i].disabled ? i : (enabled[0] ?? 0));
    place();
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };
  const pick = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    close();
    if (o.value !== value) onChange(o.value);
  };
  const move = (step: number) => {
    const at = enabled.indexOf(active);
    setActive(enabled[Math.min(enabled.length - 1, Math.max(0, (at < 0 ? 0 : at) + step))] ?? active);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const onMove = () => place();
    window.addEventListener("resize", onMove);
    document.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      document.removeEventListener("scroll", onMove, true);
    };
  });
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!trigger.current?.contains(t) && !document.getElementById(`${id}-list`)?.contains(t)) close(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  });

  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        data-value={value}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => {
          if (!open) {
            if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
              e.preventDefault();
              show();
            }
            return;
          }
          if (e.key === "ArrowDown") move(1);
          else if (e.key === "ArrowUp") move(-1);
          else if (e.key === "Home") setActive(enabled[0] ?? 0);
          else if (e.key === "End") setActive(enabled[enabled.length - 1] ?? 0);
          else if (e.key === "Enter" || e.key === " ") pick(active);
          else if (e.key === "Escape") close();
          else if (e.key === "Tab") return close(false);
          else return;
          e.preventDefault();
        }}
        className={cn(
          "group inline-flex h-9 min-w-[12rem] shrink-0 items-center justify-between gap-2 rounded-[10px] border border-line bg-surface pr-2.5 pl-3 text-body font-medium transition-[background-color,border-color,box-shadow] hover:border-strong hover:bg-subtle",
          open && "border-strong bg-subtle",
          className,
        )}
      >
        <span className={cn("truncate", !current && "text-muted")}>{current?.label ?? "Choose"}</span>
        <ChevronDownRegular
          fontSize={16}
          aria-hidden
          className={cn("shrink-0 text-muted transition-transform duration-200", open && "rotate-180")}
        />
      </button>
      {open &&
        pos &&
        createPortal(
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            style={{ left: pos.left, top: pos.top, minWidth: pos.width, transform: pos.up ? "translateY(-100%)" : undefined }}
            className={cn(
              "fixed z-50 rounded-[12px] border border-line bg-raised p-1 shadow-pop",
              pos.up ? "animate-pop-up" : "animate-pop",
            )}
          >
            {options.map((o, i) => {
              const selected = o.value === value;
              return (
                <li
                  key={o.value}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={o.disabled || undefined}
                  onPointerEnter={() => !o.disabled && setActive(i)}
                  onClick={() => pick(i)}
                  className={cn(
                    "flex h-9 cursor-pointer items-center gap-2 rounded-[8px] pr-3 pl-2 text-body select-none",
                    i === active && !o.disabled && "bg-hover",
                    o.disabled && "cursor-default text-muted",
                  )}
                >
                  <CheckmarkRegular fontSize={16} aria-hidden className={cn("shrink-0 text-accent", !selected && "invisible")} />
                  <span className="flex-1 whitespace-nowrap">{o.label}</span>
                  {o.hint && <span className="text-caption text-muted">{o.hint}</span>}
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </>
  );
}
