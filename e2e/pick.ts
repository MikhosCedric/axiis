import { expect, type Locator, type Page } from "@playwright/test";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A picker's chip (src/components/picker.tsx), named "<label>: <current choice>". */
export function picker(scope: Locator | Page, label: string): Locator {
  return scope.getByRole("button", { name: new RegExp(`^${escape(label)}: `) });
}

/** Opens the picker called `label` inside `scope` and picks the entry that reads `option`, with the mouse. */
export async function pick(scope: Locator | Page, label: string, option: string): Promise<void> {
  const chip = picker(scope, label);
  await chip.click();
  const menu = scope.getByRole("menu", { name: label, exact: true });
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitemradio", { name: option, exact: true }).or(menu.getByRole("menuitem", { name: option, exact: true })).click();
}
