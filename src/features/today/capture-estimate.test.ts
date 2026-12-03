import { describe, expect, it } from "vitest";
import { durationWords, estimateMark, estimateSpoken, estimateWord, isEstimate } from "@/domain/estimate";
import type { TagName } from "@/domain/tag";
import { capturedLine, parseCapture, previewWords } from "./capture-syntax";
import { captureTask } from "./commands";
import { fakeRepo } from "./test-support";

const NOW = new Date("2031-03-12T09:00:00Z");
const LONDON = "Europe/London";

describe("estimateWord", () => {
  it.each([
    ["~30m", 30],
    ["~30min", 30],
    ["~90m", 90],
    ["~1h", 60],
    ["~1h30", 90],
    ["~1h30m", 90],
    ["~2H", 120],
    ["~24h", 1440],
    ["~1m", 1],
  ])("reads %s as %i minutes", (word, minutes) => {
    expect(estimateWord(word)).toBe(minutes);
  });

  it.each(["30m", "~", "~0m", "~25h", "~1h60", "~1441m", "~abc", "~1.5h", "~30"])("does not read %s", (word) => {
    expect(estimateWord(word)).toBeNull();
  });
});

describe("estimate words", () => {
  it("says a length plainly", () => {
    expect(durationWords(45)).toBe("45m");
    expect(durationWords(240)).toBe("4h");
    expect(durationWords(210)).toBe("3h 30m");
    expect(durationWords(0)).toBe("0m");
    expect(estimateMark(30)).toBe("~30m");
    expect(estimateSpoken(61)).toBe("about 1 hour 1 minute");
    expect(estimateSpoken(120)).toBe("about 2 hours");
  });

  it("takes whole minutes from 1 to 1440 only", () => {
    expect([1, 1440].every(isEstimate)).toBe(true);
    expect([0, 1441, 1.5, "30", null].some(isEstimate)).toBe(false);
  });
});

describe("parseCapture with an estimate", () => {
  it.each([
    ["write report ~1h30", { title: "write report", estimate: 90 }],
    ["~30m call the bank", { title: "call the bank", estimate: 30 }],
    ["write report tomorrow ~90m #work", { title: "write report", estimate: 90, tags: ["work" as TagName] }],
    ["Plan for ~1h", { title: "Plan for", estimate: 60 }],
  ])("reads %j", (text, expected) => {
    expect(parseCapture(text)).toMatchObject(expected);
  });

  it("keeps a tilde word that is no estimate, an estimate inside the title, and one after a backslash", () => {
    expect(parseCapture("buy ~ sugar").title).toBe("buy ~ sugar");
    expect(parseCapture("about ~30m of reading tomorrow")).toMatchObject({ title: "about ~30m of reading" });
    expect(parseCapture("about ~30m of reading tomorrow").estimate).toBeUndefined();
    expect(parseCapture("read \\~30m")).toMatchObject({ title: "read ~30m" });
    expect(parseCapture("read \\~30m").estimate).toBeUndefined();
  });

  it("takes one estimate, the last, and a line that is only one stays a title", () => {
    expect(parseCapture("~30m ~1h")).toMatchObject({ title: "~30m", estimate: 60 });
    expect(parseCapture("~30m")).toMatchObject({ title: "~30m" });
  });

  it("says it in the preview", () => {
    expect(previewWords(parseCapture("write report tomorrow ~1h30 #work"), "24")).toBe("tomorrow, ~1h 30m, #work");
    expect(previewWords(parseCapture("write report ~45m"), "24")).toBe("~45m");
  });
});

describe("captureTask with an estimate", () => {
  it("stores the estimate and says it after the capture", async () => {
    const { repo, items } = fakeRepo();
    const r = await captureTask(repo, "write report tomorrow ~1h30", NOW, LONDON);
    expect(r).toMatchObject({ ok: true, title: "write report", estimate: "1h 30m" });
    expect(items[0].estimateMinutes).toBe(90);
    if (r.ok) expect(capturedLine(r, "field", "24")).toBe("Planned for tomorrow. About 1h 30m.");
  });

  it("stores no estimate when none was typed", async () => {
    const { repo, items } = fakeRepo();
    await captureTask(repo, "write report", NOW, LONDON);
    expect(items[0].estimateMinutes).toBeNull();
  });
});
