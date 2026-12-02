"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { TemplateSummary } from "@/domain/template-name";

const TemplatesContext = createContext<readonly TemplateSummary[] | null>(null);

/** The account's templates for every page in the shell, or null where templates are not offered. */
export function TemplatesProvider({ templates, children }: { templates: readonly TemplateSummary[] | null; children: ReactNode }) {
  return <TemplatesContext.Provider value={templates}>{children}</TemplatesContext.Provider>;
}

/** The account's templates by name, or null when the feature is hidden (no migration yet, or no provider: a dev harness). */
export function useTemplates(): readonly TemplateSummary[] | null {
  return useContext(TemplatesContext);
}
