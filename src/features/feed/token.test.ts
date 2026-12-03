import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { FeedPort } from "./commands";
import { createFeedLink, turnOffFeed } from "./commands";
import { feedPath, hashFeedToken, newFeedToken, TOKEN_PATTERN, tokenFromFile } from "./token";

describe("feed tokens", () => {
  it("carry 32 random bytes as 43 base64url characters, never the same twice", () => {
    const tokens = new Set(Array.from({ length: 200 }, newFeedToken));
    expect(tokens.size).toBe(200);
    for (const t of tokens) expect(t).toMatch(TOKEN_PATTERN);
    // 43 base64url characters hold 258 bits; the last carries 4 of the 256 random ones.
    expect(Buffer.from([...tokens][0], "base64url")).toHaveLength(32);
  });

  it("hash to lowercase hex SHA-256, as the database does", async () => {
    const token = newFeedToken();
    expect(await hashFeedToken(token)).toBe(createHash("sha256").update(token, "utf8").digest("hex"));
  });

  it("are read back only from a well-formed <token>.ics", () => {
    const token = newFeedToken();
    expect(tokenFromFile(feedPath(token).slice("/feed/".length))).toBe(token);
    expect(tokenFromFile(token)).toBeNull();
    expect(tokenFromFile(`${token}x.ics`)).toBeNull();
    expect(tokenFromFile(`${token.slice(1)}.ics`)).toBeNull();
    expect(tokenFromFile(`${token.slice(1)}+.ics`)).toBeNull();
  });
});

function port(fail = false) {
  const saved: [string, string][] = [];
  let removed = 0;
  const p: FeedPort = {
    async status() {
      return { kind: "off" };
    },
    async save(hash, zone) {
      if (fail) throw new Error("down");
      saved.push([hash, zone]);
    },
    async remove() {
      if (fail) throw new Error("down");
      removed++;
    },
  };
  return { p, saved, removed: () => removed };
}

describe("feed commands", () => {
  it("store only the hash of a new token, with a readable zone, and hand the token back once", async () => {
    const { p, saved } = port();
    const result = await createFeedLink(p, "Not/AZone");
    if (!result.ok) throw new Error(result.error);
    expect(saved).toEqual([[await hashFeedToken(result.token), "UTC"]]);
    expect(saved[0][0]).not.toContain(result.token);
    await createFeedLink(p, "Europe/London");
    expect(saved[1][1]).toBe("Europe/London");
  });

  it("say plainly when the link was not made or not turned off", async () => {
    const { p } = port(true);
    expect(await createFeedLink(p, "UTC")).toEqual({ ok: false, error: "The link was not made. Try again." });
    expect(await turnOffFeed(p)).toEqual({ ok: false, error: "The link is still on. Try again." });
  });

  it("turn the feed off", async () => {
    const { p, removed } = port();
    expect(await turnOffFeed(p)).toEqual({ ok: true });
    expect(removed()).toBe(1);
  });
});
