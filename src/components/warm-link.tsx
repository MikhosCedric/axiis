"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/** A link whose page is fetched whole once a pointer rests on it or focus reaches it, so a click finds it ready. `near` asks for it sooner. */
export function WarmLink({ near = false, onPointerEnter, onFocus, ...rest }: Omit<ComponentProps<typeof Link>, "prefetch"> & { near?: boolean }) {
  const [warm, setWarm] = useState(false);
  return (
    <Link
      {...rest}
      prefetch={warm || near ? true : undefined}
      onPointerEnter={(e) => {
        setWarm(true);
        onPointerEnter?.(e);
      }}
      onFocus={(e) => {
        setWarm(true);
        onFocus?.(e);
      }}
    />
  );
}
