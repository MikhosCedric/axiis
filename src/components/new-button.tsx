import type { ReactNode } from "react";
import { PlusIcon } from "@/features/detail/icons";

/** A page's one "make a new …" button, in its header beside the Guide. */
export function NewButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="press inline-flex h-[38px] flex-none items-center gap-1.5 rounded-lg bg-ink pr-3.5 pl-3 font-medium whitespace-nowrap text-paper hover:opacity-90 active:opacity-80 disabled:opacity-60 max-rail:h-9! max-rail:rounded-full max-rail:bg-press max-rail:text-ink pointer-coarse:h-11"
    >
      <PlusIcon />
      {children}
    </button>
  );
}
