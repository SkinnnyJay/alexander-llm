import { test, expect } from "@playwright/test"

test("dashboard loads and shows Compendium heading", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Compendium" })).toBeVisible()
})

test("dashboard has search input (zero-state or populated)", async ({ page }) => {
  await page.goto("/")
  const searchInput = page.getByLabel("Search wiki pages")
  await expect(searchInput).toBeVisible()
})

test("primary nav links to vault and research", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Vault" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Research" })).toBeVisible()
})

test("research page explains LabWiki and Docker requirement", async ({ page }) => {
  await page.goto("/research")
  await expect(page.getByRole("heading", { name: "LabWiki" })).toBeVisible()
  await expect(page.getByText(/Requires Docker/i)).toBeVisible()
})
