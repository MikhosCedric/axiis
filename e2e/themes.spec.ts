import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { hydrated, sessionHeader, signedIn } from "./session";

// Accent, paper and density, chosen in Settings, Display: they apply at once, are kept per device in cookies, and the
// server HTML carries them, so the first paint is already in the chosen look.

/** What a token draws as on this page now, read through a probe element so `light-dark()` and var() are resolved. */
function drawn(page: Page, token: string, property: "color" | "backgroundColor" | "paddingTop" = "color") {
  return page.evaluate(
    ([token, property]) => {
      const probe = document.createElement("div");
      const css = property === "paddingTop" ? "padding-top" : property === "color" ? "color" : "background-color";
      probe.style.setProperty(css, `var(--${token})`);
      document.body.append(probe);
      const value = getComputedStyle(probe)[property as "color"];
      probe.remove();
      return value;
    },
    [token, property] as const,
  );
}

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);
}

const ACCENTS = {
  verdigris: { light: "rgb(6, 106, 91)", dark: "rgb(71, 211, 184)" },
  cobalt: { light: "rgb(38, 61, 204)", dark: "rgb(38, 182, 255)" },
  violet: { light: "rgb(119, 58, 193)", dark: "rgb(181, 139, 249)" },
  magenta: { light: "rgb(171, 35, 104)", dark: "rgb(243, 121, 173)" },
} as const;

const PAPERS = {
  chalk: { light: "rgb(239, 238, 232)", dark: "rgb(17, 18, 24)" },
  cream: { light: "rgb(243, 238, 225)", dark: "rgb(21, 18, 13)" },
  grey: { light: "rgb(236, 238, 240)", dark: "rgb(19, 20, 22)" },
} as const;

const html = (page: Page) => page.locator("html");

signedIn.describe("themes", () => {
  signedIn("the server HTML already carries the saved accent and paper, so nothing flashes", async ({ request }) => {
    const res = await request.get("/today", { headers: { cookie: `${sessionHeader().cookie}; accent=cobalt; paper=cream; density=compact` } });
    const body = await res.text();
    const tag = body.match(/<html[^>]*>/)?.[0] ?? "";
    expect(tag).toContain('data-accent="cobalt"');
    expect(tag).toContain('data-paper="cream"');
    expect(tag).toContain('data-density="compact"');

    const plain = await request.get("/today", { headers: { cookie: `${sessionHeader().cookie}; accent=nonsense` } });
    const plainTag = (await plain.text()).match(/<html[^>]*>/)?.[0] ?? "";
    expect(plainTag).not.toContain("data-accent");
    expect(plainTag).not.toContain("data-paper");
  });

  signedIn("the public pages take the device's choice too", async ({ page, context, baseURL }) => {
    await context.clearCookies();
    await context.addCookies([
      { name: "accent", value: "violet", url: baseURL },
      { name: "paper", value: "grey", url: baseURL },
      { name: "theme", value: "light", url: baseURL },
    ]);
    await page.goto("/login");
    await expect(html(page)).toHaveAttribute("data-accent", "violet");
    expect(await drawn(page, "paper", "backgroundColor")).toBe(PAPERS.grey.light);
  });

  for (const theme of ["light", "dark"] as const) {
    signedIn(`each accent and paper applies at once and survives a reload, in ${theme}`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: "theme", value: theme, url: baseURL }]);
      await page.goto("/settings");
      await hydrated(page);
      expect(await drawn(page, "accent")).toBe(ACCENTS.verdigris[theme]);
      expect(await drawn(page, "paper", "backgroundColor")).toBe(PAPERS.chalk[theme]);

      for (const [name, value] of Object.entries(ACCENTS)) {
        await page.getByRole("radio", { name: name[0].toUpperCase() + name.slice(1) }).check();
        await expect.poll(() => drawn(page, "accent")).toBe(value[theme]);
      }
      for (const [name, value] of Object.entries(PAPERS)) {
        await page.getByRole("group", { name: "Paper" }).getByRole("button", { name: name[0].toUpperCase() + name.slice(1) }).click();
        await expect.poll(() => drawn(page, "paper", "backgroundColor")).toBe(value[theme]);
      }

      // Last chosen: Magenta on Grey. A reload keeps both, and the Settings show them chosen.
      await page.reload();
      await expect(html(page)).toHaveAttribute("data-accent", "magenta");
      await expect(html(page)).toHaveAttribute("data-paper", "grey");
      expect(await drawn(page, "accent")).toBe(ACCENTS.magenta[theme]);
      await expect(page.getByRole("radio", { name: "Magenta" })).toBeChecked();
      await expect(page.getByRole("group", { name: "Paper" }).getByRole("button", { name: "Grey" })).toHaveAttribute("aria-pressed", "true");
    });
  }

  signedIn("the accent is chosen from the keyboard, and Reset brings back the defaults", async ({ page, context, baseURL }) => {
    await page.goto("/settings");
    await hydrated(page);
    await page.getByRole("radio", { name: "Verdigris" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Cobalt" })).toBeChecked();
    await expect(html(page)).toHaveAttribute("data-accent", "cobalt");

    await page.getByRole("group", { name: "Density" }).getByRole("button", { name: "Compact" }).click();
    expect(await drawn(page, "block-y", "paddingTop")).toBe("1px");

    await page.getByRole("button", { name: "Reset accent, paper and density" }).click();
    await expect(html(page)).not.toHaveAttribute("data-accent", /.+/);
    await expect(page.getByRole("radio", { name: "Verdigris" })).toBeChecked();
    expect(await drawn(page, "block-y", "paddingTop")).toBe("3px");
    await expect(page.getByRole("button", { name: "Reset accent, paper and density" })).toBeDisabled();
    const cookies = (await context.cookies(baseURL)).map((c) => c.name);
    expect(cookies).not.toContain("accent");
    expect(cookies).not.toContain("paper");
  });

  for (const { accent, paper, theme } of [
    { accent: "cobalt", paper: "cream", theme: "dark" },
    { accent: "magenta", paper: "grey", theme: "light" },
    { accent: "violet", paper: "cream", theme: "light" },
  ] as const) {
    signedIn(`axe finds nothing serious with ${accent} on ${paper} in ${theme}`, async ({ page, context, baseURL }) => {
      await context.addCookies(
        [
          ["accent", accent],
          ["paper", paper],
          ["theme", theme],
        ].map(([name, value]) => ({ name, value, url: baseURL })),
      );
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const path of ["/settings", "/today", "/week"]) {
        await page.goto(path);
        await hydrated(page);
        expect(await axe(page), path).toEqual([]);
      }
    });
  }
});
