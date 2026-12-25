import type { ActionResult } from "@/features/today/commands";
import type { SessionsResult } from "./commands";
import type { Part, Session } from "./plan";

/** What is asked for: minutes in all, minutes each, and the part of the day to look in first. */
export type SessionChoice = { total: number; length: number; part: Part };

export type SessionActions = {
  propose: (id: string, choice: SessionChoice) => Promise<SessionsResult>;
  add: (id: string, sessions: (Session & { id: string })[]) => Promise<ActionResult>;
  drop: (ids: string[]) => Promise<ActionResult>;
};
