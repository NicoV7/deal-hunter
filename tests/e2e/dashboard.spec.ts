import { test, expect } from "@playwright/test";
import { config } from "dotenv";

// Load the real Neon DATABASE_URL so the seeder (and the dev server it shares a
// DB with) operate on the same Postgres. Seeding is idempotent
// (onConflictDoNothing), so re-running the suite does not duplicate rows.
config({ path: ".env.local" });

test.beforeAll(async () => {
  const { getDb } = await import("../../lib/db/client");
  const { seedDb } = await import("../../lib/db/seed");
  await seedDb(getDb());
});

test("dashboard renders seeded deal cards", async ({ page }) => {
  await page.goto("/");

  const cards = page.getByTestId("deal-card");
  // Seed inserts 8 listings, each with a rating.
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThanOrEqual(8);

  // A known seeded title is on the page.
  await expect(page.getByText("Herman Miller Aeron Size B")).toBeVisible();
});

test("a verdict filter narrows the visible deals", async ({ page }) => {
  await page.goto("/");

  const cards = page.getByTestId("deal-card");
  await expect(cards.first()).toBeVisible();
  const initial = await cards.count();
  expect(initial).toBeGreaterThanOrEqual(8);

  // Narrow to "great" only. Seed has exactly two great deals
  // (iPhone 13 and PlayStation 5).
  await page.getByTestId("filter-verdict").selectOption("great");

  await expect(cards).toHaveCount(2);
  expect(await cards.count()).toBeLessThan(initial);
  await expect(page.getByText("iPhone 13 128GB — Unlocked, Excellent")).toBeVisible();
});

test("the search box shows a pending state on submit", async ({ page }) => {
  await page.goto("/");

  await page.getByTestId("search-input").fill("cheap standing desk under 200");
  await page.getByTestId("search-submit").click();

  // The pending indicator is set synchronously on submit, before the network
  // round-trip resolves, so this is deterministic regardless of API outcome.
  await expect(page.getByTestId("search-pending")).toBeVisible();
});
