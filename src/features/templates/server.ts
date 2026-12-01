import { cache } from "react";
import type { TemplateSummary } from "@/domain/template";
import { getTemplatesRepo } from "@/lib/templates";

/**
 * Server only. The account's templates, by name, or null when the feature is not there: the table is missing
 * (migration 0019 not applied) or the read failed. Null hides every template control. Once per request.
 */
export const getTemplates = cache(async (): Promise<TemplateSummary[] | null> => {
  try {
    return await (await getTemplatesRepo()).list();
  } catch (error) {
    console.error(error);
    return null;
  }
});
