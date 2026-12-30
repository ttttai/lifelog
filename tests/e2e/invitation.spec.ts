import { expect, test } from "@playwright/test";
import { clearGroups } from "./clear-groups";
import { homeHeading } from "./home";
import { logIn } from "./login";

// グループを消すので、ほかのテストの後に1つずつ動かすように、
// playwright.config.tsで順番を決めている。
test("招待リンクを開いた人がログインして参加でき、使ったリンクは断られる", async ({
  browser,
  baseURL,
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
  const { origin, pathname } = new URL(link);
  expect(origin).toBe(baseURL);
  expect(pathname).toMatch(/^\/invite\/[A-Za-z0-9_-]{43}$/);
  expect(link).toBe(origin + pathname);
  await page.getByRole("button", { name: "カレンダーへ進む" }).click();
  await expect(homeHeading(page)).toBeVisible();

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
  await expect(homeHeading(partner)).toBeVisible();
  await partner.goto("/settings/members");
  for (const name of ["たろう", "はなこ"]) {
    await expect(partner.getByText(name)).toBeVisible();
  }
  await page.goto("/settings/members");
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
