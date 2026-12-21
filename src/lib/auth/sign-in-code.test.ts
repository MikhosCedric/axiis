import { describe, expect, it } from "vitest";
import { readCode, readPasted, writeCode } from "./sign-in-code";

const code = "0f8fad5b-d9cb-469f-a165-70867728950e";
const flow = "a".repeat(32);
const hash = `pkce_${"b".repeat(56)}`;

describe("a sign-in code", () => {
  it("reads back what it wrote, spaces around it and all", () => {
    expect(readPasted(` ${writeCode({ code, flow })}\n`)).toEqual({ code, flow });
    expect(readPasted(writeCode({ code, flow: null }))).toEqual({ code, flow: null });
  });

  it("takes a pasted address, ours or the one in the email", () => {
    expect(readPasted(`https://axiis.test/auth/callback?next=%2F&code=${code}&sb_flow_id=${flow}`)).toEqual({ code, flow });
    expect(readPasted(`https://axiis.test/auth/code?code=${code}&flow=${flow}`)).toEqual({ code, flow });
    expect(readPasted(`https://ref.supabase.co/auth/v1/verify?token=${hash}&type=magiclink&redirect_to=https://axiis.test`)).toEqual({ tokenHash: hash });
  });

  it.each(["", "hello", "123456", `${code}.${flow}.x`, "https://axiis.test/today", "https://ref.supabase.co/auth/v1/verify?token=<x>", "http://"])(
    "refuses %j",
    (text) => expect(readPasted(text)).toBeNull(),
  );

  it("drops a flow that is not one, and refuses a code that is not one", () => {
    expect(readCode(code, "../x")).toEqual({ code, flow: null });
    expect(readCode("<script>", flow)).toBeNull();
  });
});
