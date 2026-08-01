import { test, expect } from "@playwright/test";

// Phase 2 e2e: assumes the dashboard renders <Chat/> (components/chat.tsx) on `/`.
// Exercises the real /api/chat streaming route end-to-end.
test("chat panel streams an assistant reply", async ({ page }) => {
  await page.goto("/");

  // Open the floating chat launcher.
  await page.getByTestId("chat-launcher").click();
  await expect(page.getByTestId("chat-panel")).toBeVisible();

  // Send a message.
  const input = page.getByTestId("chat-input");
  await input.fill("Hi, what kinds of deals can you help me find?");
  await page.getByTestId("chat-send").click();

  // The user's message is echoed into the transcript immediately.
  await expect(page.getByTestId("message-user")).toContainText("deals");

  // An assistant message appears and accumulates streamed text.
  const assistant = page.getByTestId("message-assistant").first();
  await expect(assistant).toBeVisible({ timeout: 30000 });
  await expect(assistant).not.toBeEmpty({ timeout: 30000 });
});
