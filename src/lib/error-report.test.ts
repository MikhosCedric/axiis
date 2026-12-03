import { describe, expect, it } from "vitest";
import { ERROR_LINE_PREFIX, errorLine, scrub } from "./error-report";

const request = { method: "GET", path: "/feed/abcdefghijklmnopqrstuvwxyzABCDEF0123.ics?x=1", headers: { cookie: "sb-access-token=secret" } };
const context = { routePath: "/(app)/today", routeType: "render" };

const parse = (line: string) => {
  expect(line.startsWith(`${ERROR_LINE_PREFIX} {`)).toBe(true);
  return JSON.parse(line.slice(ERROR_LINE_PREFIX.length + 1));
};

describe("errorLine", () => {
  it("is one line with the route file, digest, name and message, and nothing from the request beyond its method", () => {
    const error = Object.assign(new Error("column items.archived_at does not exist"), { digest: "2817364", code: "42703" });
    const line = errorLine(error, request, context);
    expect(line).not.toContain("\n");
    expect(parse(line)).toEqual({
      route: "/(app)/today",
      type: "render",
      method: "GET",
      digest: "2817364",
      code: "42703",
      name: "Error",
      message: "column items.archived_at does not exist",
    });
    expect(line).not.toContain("secret");
    expect(line).not.toContain("abcdefghij");
  });

  it("copes with a thrown value that is not an Error", () => {
    expect(parse(errorLine("boom", request, context))).toMatchObject({ name: "string", message: "boom", digest: null, code: null });
  });

  it("cuts a long message", () => {
    const message = parse(errorLine(new Error("word ".repeat(200)), request, context)).message;
    expect(message.length).toBeLessThanOrEqual(303);
    expect(message.endsWith("...")).toBe(true);
  });
});

describe("scrub", () => {
  it("takes out emails, JWTs, long tokens and query strings", () => {
    expect(scrub("no user for someone@example.com")).toBe("no user for [email]");
    expect(scrub("bad eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl")).toBe("bad [jwt]");
    expect(scrub("token 0123456789abcdef0123456789abcdef0123 refused")).toBe("token [token] refused");
    expect(scrub("fetch /auth/callback?code=xyz failed")).toBe("fetch /auth/callback?[query] failed");
  });

  it("keeps an ordinary message as it is", () => {
    expect(scrub("Could not find the table 'public.templates' in the schema cache")).toBe(
      "Could not find the table 'public.templates' in the schema cache",
    );
  });
});
