import { AddRegular, SubtractRegular } from "@fluentui/react-icons";

/** Auto-clean threshold, 60 to 95 in steps of 5 (same control on Settings and Memory). */
export function ThresholdStepper({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled?: boolean }) {
  const set = (v: number) => onChange(Math.min(95, Math.max(60, v)));
  const btn =
    "grid size-8 place-items-center rounded-[8px] border border-line bg-surface hover:bg-subtle disabled:opacity-50 disabled:hover:bg-surface";
  return (
    <div role="group" aria-label="Clean when memory use passes" className="flex items-center gap-2">
      <button className={btn} disabled={disabled || value <= 60} onClick={() => set(value - 5)} aria-label="Lower threshold by 5 percent">
        <SubtractRegular fontSize={16} aria-hidden />
      </button>
      <output aria-label="Threshold" className="tnum w-12 text-center text-body font-medium">
        {value}%
      </output>
      <button className={btn} disabled={disabled || value >= 95} onClick={() => set(value + 5)} aria-label="Raise threshold by 5 percent">
        <AddRegular fontSize={16} aria-hidden />
      </button>
    </div>
  );
}
