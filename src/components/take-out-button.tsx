/** The quiet cross at the end of a row that takes it out of the page's goal or class; the item itself stays. */
export function TakeOutButton({ title, from, onClick }: { title: string; from: "goal" | "class"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Take out ${title}`}
      title={`Take out of this ${from}`}
      className="-my-1 grid size-8 place-items-center rounded-full text-ink-3 hover:bg-hover hover:text-ink active:bg-press pointer-coarse:-my-2.5 pointer-coarse:size-11"
    >
      <CrossIcon />
    </button>
  );
}

export const CrossIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);
