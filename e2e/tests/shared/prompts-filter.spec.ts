import type { Page } from "@playwright/test";
import { expect, test } from "../../test";
import { brandUrl, PROMPT_IDS } from "../../fixtures";

const PICKED_PROMPT = "How do I optimize content for LLM citations?";

async function pickPrompt(page: Page) {
  await page.getByRole("button", { name: "Prompts", exact: true }).click();
  const picker = page.getByRole("dialog");
  await picker.getByPlaceholder("Search prompts...").fill("optimize");
  await picker.getByRole("button", { name: PICKED_PROMPT }).click();
  await expect(page).toHaveURL(new RegExp(`prompts=${PROMPT_IDS.unbranded1}`));
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
}

test.describe("Prompts Filter", () => {
  test("narrows Citations to the picked prompt's sources", async ({ page }) => {
    await page.goto(`${brandUrl()}/citations`);
    await expect(page.getByText("techblog.io").first()).toBeVisible({ timeout: 30_000 });

    await pickPrompt(page);

    await expect(page.getByText("techblog.io")).toHaveCount(0);
    await expect(page.getByText("moz.com").first()).toBeVisible();
  });

  test("narrows Query Fan-Out to the picked prompt's searches", async ({ page }) => {
    await page.goto(`${brandUrl()}/query-fan-out`);
    const otherPrompt = page.getByRole("button", { name: /What is the best AI monitoring tool/ });
    await expect(otherPrompt).toBeVisible({ timeout: 30_000 });

    await pickPrompt(page);

    await expect(otherPrompt).toHaveCount(0);
    await expect(page.getByRole("button", { name: PICKED_PROMPT })).toBeVisible();
  });

  test("narrows Share of Voice to the picked prompt's answers", async ({ page }) => {
    await page.goto(`${brandUrl()}/share-of-voice`);
    const leaderboard = page.getByRole("table");
    await expect(leaderboard.getByText("Competitor Alpha")).toBeVisible({ timeout: 30_000 });

    await pickPrompt(page);

    await expect(leaderboard.getByText("Competitor Alpha")).toHaveCount(0);
    await expect(leaderboard.getByText("Test Organization")).toBeVisible();
  });
});
