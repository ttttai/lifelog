import { expect, type Page } from "@playwright/test";
import { homeHeading } from "./home";
import { ensureGroup, logIn } from "./login";

// 時計を固定してから、カレンダーを開く。
export async function openCalendar(page: Page, now: string, path = "/") {
  await page.clock.setFixedTime(new Date(now));
  await page.goto("/");
  await logIn(page);
  await ensureGroup(page);
  await page.goto(path);
  await expect(homeHeading(page)).toBeVisible();
}
