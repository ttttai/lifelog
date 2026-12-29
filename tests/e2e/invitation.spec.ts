import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { logIn } from "./login";

// 利用者は3人だけで、グループは画面から消せないので、DBを空にしてから始める。
// ほかのテストの後に1つずつ動かすように、playwright.config.tsで順番を決めている。
function clearGroups() {
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@lifelog/api",
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      ".wrangler/e2e",
      "--command",
      "DELETE FROM invitations; DELETE FROM memberships; DELETE FROM groups;",
    ],
    { stdio: "pipe", env: { ...process.env, WRANGLER_HIDE_BANNER: "true" } },
  );
}

test("招待リンクを開いた人がログインして参加でき、使ったリンクは断られる", async ({
  browser,
  page,
  viewport,
}) => {
  clearGroups();
  const openAs = async () => (await browser.newContext({ viewport })).newPage();

  await page.goto("/");
  await logIn(page, "user1@example.com");
  await page.getByLabel("あなたの表示名").fill("たろう");
  await page.getByLabel("グループ名").fill("ふたりの家");
  await page.getByRole("button", { name: "グループを作る" }).click();

  await expect(page.getByRole("heading", { name: "相手を招待" })).toBeVisible();
  const link = await page.getByText("/invite/").innerText();
  expect(link).toMatch(/^http:\/\/localhost:8787\/invite\/[A-Za-z0-9_-]{43}$/);
  await page.getByRole("button", { name: "カレンダーへ進む" }).click();
  await expect(page.getByRole("heading", { name: "ふたりの家" })).toBeVisible();

  const partner = await openAs();
  await partner.goto(link);
  await logIn(partner, "user2@example.com");
  await expect(partner).toHaveURL(link);
  await expect(
    partner.getByRole("heading", { name: "「ふたりの家」に参加" }),
  ).toBeVisible();
  await expect(
    partner.getByText("たろうさんから招待されています"),
  ).toBeVisible();
  await partner.getByLabel("あなたの表示名").fill("はなこ");
  await partner.getByRole("button", { name: "参加する" }).click();

  await expect(partner).toHaveURL("/");
  for (const name of ["たろう", "はなこ"]) {
    await expect(partner.getByText(name)).toBeVisible();
  }
  await page.reload();
  await expect(page.getByText("はなこ")).toBeVisible();

  const stranger = await openAs();
  await stranger.goto(link);
  await logIn(stranger, "user3@example.com");
  await expect(
    stranger.getByRole("heading", {
      name: "この招待リンクは使用済みです。新しいリンクを作ってもらってください",
    }),
  ).toBeVisible();
  await stranger.getByRole("link", { name: "はじめの設定へ" }).click();
  await expect(
    stranger.getByRole("heading", { name: "はじめの設定" }),
  ).toBeVisible();

  await partner.context().close();
  await stranger.context().close();
});
