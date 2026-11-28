import { useEffect, useRef, useState } from "react";
import {
  CheckmarkRegular,
  CopyRegular,
  FolderRegular,
  MoreHorizontalRegular,
  PeopleRegular,
  PersonRegular,
  type FluentIcon,
} from "@fluentui/react-icons";
import { cn } from "../../lib/cn";

/** The exe file name inside a Run-key style command, lower-case: `"C:\A B\x.exe" -s` -> `x.exe`. */
export function exeName(command: string): string | null {
  const m = /^\s*"?(.*?\.exe)/i.exec(command);
  if (!m) return null;
  return (m[1].split(/[\/"]/).pop() ?? "").trim().toLowerCase() || null;
}

/** The path part of a command (up to and including .exe), or the whole command when there is no .exe. */
export function exePath(command: string): string {
  const m = /^\s*"?(.*?\.exe)/i.exec(command);
  return (m ? m[1] : command).trim();
}

export function sourceIcon(src: string): FluentIcon {
  if (/^HKLM/i.test(src)) return PeopleRegular;
  if (/startup folder/i.test(src)) return FolderRegular;
  return PersonRegular;
}

/** App icon from get_app_icons, or a letter. Decorative: the name sits next to it. */
export function AppIcon({ src, name, className }: { src?: string; name: string; className?: string }) {
  if (src) return <img src={src} alt="" aria-hidden className={cn("size-9 shrink-0 rounded-[8px] object-contain", className)} />;
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-[10px] bg-raised text-body font-semibold", className)}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** Row menu ("..."). One item for now: copy the path. Closes on outside click and Escape. */
export function RowMenu({ name, path }: { name: string; path: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(path);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    window.setTimeout(() => {
      setCopied("idle");
      setOpen(false);
    }, 1200);
  };
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={`More actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid size-8 place-items-center rounded-[8px] text-muted transition-colors hover:bg-subtle hover:text-ink"
      >
        <MoreHorizontalRegular fontSize={20} aria-hidden />
      </button>
      {open && (
        <div role="menu" aria-label={`Actions for ${name}`} className="animate-pop absolute top-9 right-0 z-30 w-40 rounded-[12px] border border-line bg-raised p-1 shadow-pop">
          <button
            type="button"
            role="menuitem"
            onClick={copy}
            className="flex h-9 w-full items-center gap-2 rounded-[8px] px-2.5 text-body hover:bg-hover"
          >
            {copied === "ok" ? <CheckmarkRegular fontSize={16} aria-hidden /> : <CopyRegular fontSize={16} aria-hidden />}
            <span aria-live="polite">{copied === "ok" ? "Copied" : copied === "fail" ? "Couldn't copy" : "Copy path"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
