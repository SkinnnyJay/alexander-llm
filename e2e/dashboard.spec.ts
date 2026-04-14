import { test, expect } from "@playwright/test"

test("dashboard loads and shows Compendium heading", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Compendium" })).toBeVisible()
})
