import { test, expect } from "@playwright/test"

test("dashboard loads and shows Compendium heading", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Compendium" })).toBeVisible()
})

test("dashboard has search input (zero-state or populated)", async ({ page }) => {
  await page.goto("/")
  // The search input has aria-label="Search wiki pages"
  const searchInput = page.getByLabel("Search wiki pages")
  await expect(searchInput).toBeVisible()
})
