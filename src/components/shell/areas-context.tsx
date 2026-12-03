"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AreaColor } from "@/domain/area-color";

/** An area as capture needs it: enough to match "@work", say its name back and show its colour. */
export type NamedArea = { id: string; name: string; color?: AreaColor | null };

const AreasContext = createContext<readonly NamedArea[] | undefined>(undefined);

/** The user's areas as the shell loaded them, so the capture field can match "@work" while it is typed. */
export function AreasProvider({ areas, children }: { areas: readonly NamedArea[]; children: ReactNode }) {
  return <AreasContext value={areas}>{children}</AreasContext>;
}

/** Undefined outside the app shell (a harness page with no areas), where an "@name" is left alone. */
export function useAreas(): readonly NamedArea[] | undefined {
  return useContext(AreasContext);
}
