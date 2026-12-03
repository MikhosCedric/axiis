import type { Instrumentation } from "next";
import { errorLine } from "@/lib/error-report";

// Every server error Next catches (a page, a route handler, a server action, the proxy) becomes one line in the
// Vercel logs, found by filtering on "axiis-error" (docs/launch-checklist.md, "Monitoring"). No paid service, no secret.
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  console.error(errorLine(error, request, context));
};
