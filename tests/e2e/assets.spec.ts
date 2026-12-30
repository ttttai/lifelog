import { expect, type Page, test } from "@playwright/test";
import { createTransactions } from "./create-transactions";
import { makeGroupOfTwo } from "./group-of-two";

test.use({ timezoneId: "Asia/Tokyo" });

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const month = (page: Page, name: string) =>
  page.getByRole("radio", { name, exact: true });

async function openAsTwo(page: Page) {
  await page.clock.setFixedTime(new Date("2027-01-31T03:00:00Z"));
  const context = await page.context().browser()?.newContext();
  if (!context) throw new Error("ブラウザがありません");
  await makeGroupOfTwo(page, await context.newPage(), ["たろう", "はなこ"]);
  await context.close();
}

async function addAccount(
  page: Page,
  { name, kind, owner }: { name: string; kind: string; owner: string },
  amount: string,
) {
  await page.getByLabel("名前", { exact: true }).fill(name);
  await page.getByRole("radio", { name: kind, exact: true }).check();
  await page.getByRole("radio", { name: owner, exact: true }).check();
  await page.getByLabel("1月末の金額").fill(amount);
  await button(page, "保存").click();
}

test("口座を追加して月末の金額を記録し、翌月は変わった口座だけ直せる", async ({
  page,
}) => {
  await openAsTwo(page);
  await page.goto("/account-book");
  await page.getByRole("link", { name: "資産 月末の金額を記録" }).click();
  await page.getByRole("link", { name: "1月末の資産を記録" }).click();
  await button(page, "＋ 口座を追加").click();
  await addAccount(
    page,
    { name: "A銀行", kind: "銀行口座", owner: "たろう" },
    "10000",
  );
  await expect(heading(page, "1月末の資産")).toBeVisible();
  await button(page, "＋ 口座を追加").click();
  await addAccount(
    page,
    { name: "C証券", kind: "証券", owner: "ふたり" },
    "5000",
  );
  await expect(heading(page, "1月末の資産")).toBeVisible();
  await button(page, "保存").click();
  await expect(month(page, "2027年1月末 ￥15,000")).toBeChecked();

  // 翌月は前の月の金額が入っている。
  await page.clock.setFixedTime(new Date("2027-02-28T03:00:00Z"));
  await page.goto("/assets");
  await page.getByRole("link", { name: "2月末の資産を記録" }).click();
  await expect(page.getByLabel("C証券 ふたり")).toHaveValue("5,000");
  await page.getByLabel("A銀行 たろう").fill("12000");
  await button(page, "保存").click();
  await expect(month(page, "2027年2月末 ￥17,000")).toBeChecked();
  await expect(month(page, "2027年1月末 ￥15,000")).toBeVisible();

  // ふたりの口座は、メンバーの資産に入れない。
  await page.getByRole("radio", { name: "たろう", exact: true }).check();
  await expect(month(page, "2027年2月末 ￥12,000")).toBeChecked();

  // カードの金額は隠せ、開き直しても隠れたままになる。
  await page.goto("/account-book");
  const card = page.getByRole("link", { name: /^資産（2月末）/ });
  await expect(card).toContainText("￥17,000");
  // 見ている月に合わせて、その月の金額を出す。
  await button(page, "前の月").click();
  await expect(
    page.getByRole("link", { name: "資産（1月末） ￥15,000" }),
  ).toBeVisible();
  await button(page, "次の月").click();
  await button(page, "資産額を隠す").click();
  await expect(card).not.toContainText("17,000");
  await page.reload();
  await expect(card).toBeVisible();
  await expect(card).not.toContainText("17,000");
});

test("統計で月ごとの収支を見て、その月の家計簿を開ける", async ({ page }) => {
  await openAsTwo(page);
  await createTransactions(page, [
    { kind: "income", amount: 3000, date: "2026-11-25" },
    { kind: "expense", amount: 1000, date: "2026-11-30" },
  ]);
  await page.goto("/account-book");
  await page.getByRole("link", { name: "統計 月ごとの収支" }).click();
  await expect(heading(page, "統計")).toBeVisible();
  await button(page, "前の年").click();
  await page.getByRole("link", { name: /^11月.*＋￥2,000$/ }).click();
  await expect(heading(page, "2026年11月")).toBeVisible();
});
