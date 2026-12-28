import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { storeVersion } from "../scripts/store-version.mjs";

const manifest = readFileSync("src-tauri/store/AppxManifest.xml", "utf8");

it("gives the Store a version it accepts, in the app's own order", () => {
  expect(storeVersion("0.2.3")).toBe("1.2.3.0");
  expect(storeVersion("0.10.0")).toBe("1.10.0.0");
  // Past 1.0.0 it still climbs: 1.0.0 comes after 0.99.9.
  expect(storeVersion("1.0.0")).toBe("2.0.0.0");
  for (const bad of ["", "1.2", "v1.2.3", "1.2.3.4", "1.2.3-beta", "1.2.99999", "1.2.3\n"]) expect(() => storeVersion(bad), bad).toThrow();
});

it("names the app as Partner Center does, and answers the link a sign-in comes back by", () => {
  expect(manifest).toContain('Name="MikhosCedric.Axiis" Publisher="CN=29F224A7-0694-417A-8899-8E7CDFCB439C" Version="{{VERSION}}"');
  expect(manifest).toContain("<PublisherDisplayName>Mikhos Cedric</PublisherDisplayName>");
  const { plugins } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
  for (const scheme of plugins["deep-link"].desktop.schemes) expect(manifest).toContain(`<uap3:Protocol Name="${scheme}" Parameters="&quot;%1&quot;">`);
});
