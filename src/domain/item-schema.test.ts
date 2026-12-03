import { describe, expect, it } from "vitest";
import { isUuid } from "./item";
import { idSchema } from "./item-schema";

describe("isUuid", () => {
  it("agrees with idSchema", () => {
    const cases = [
      "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      "6F1C2B3A-4D5E-4F60-8A7B-9C0D1E2F3A4B",
      "00000000-0000-0000-0000-000000000000",
      "ffffffff-ffff-ffff-ffff-ffffffffffff",
      "6f1c2b3a-4d5e-9f60-8a7b-9c0d1e2f3a4b",
      "6f1c2b3a-4d5e-4f60-ca7b-9c0d1e2f3a4b",
      "6f1c2b3a4d5e4f608a7b9c0d1e2f3a4b",
      "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4",
      " 6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b",
      "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b~2026-12-01",
      "",
      "not-a-uuid",
    ];
    for (const raw of cases) expect(isUuid(raw), raw).toBe(idSchema.safeParse(raw).success);
  });
});
