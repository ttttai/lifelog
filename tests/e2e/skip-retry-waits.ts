import { expect, type Locator, type Page } from "@playwright/test";

/**
 * 読み込みは、間を空けて3回試し直してから失敗になる。その間を実際には待たずに、
 * 画面の時計を進めて、失敗の表示が出るまで続ける。先に page.clock を使っておく。
 * 時計は同じコンテキストの画面すべてで進み、読み込み中の画面があれば時間切れになる。
 */
export async function skipRetryWaits(page: Page, shown: Locator, name = "") {
  await expect(async () => {
    await page.clock.fastForward(4000);
    await expect(shown, name).toBeVisible({ timeout: 200 });
  }).toPass({ timeout: 20_000, intervals: [50] });
}
