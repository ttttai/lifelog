import { expect, type Page, test } from "@playwright/test";
import { createEvents } from "./create-events";
import { logIn } from "./login";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo" });

const NOW = "2027-01-14T03:00:00Z";
const EXPIRED = "ログインの期限が切れました。入力中の内容は残っています";
// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
const day = () =>
  `${test.info().project.name === "mobile" ? 2097 : 2098}-06-10`;

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const loginHeading = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "LifeLog" });

// 開いたまま期限が切れた状態にして、ウィンドウに戻る。
async function expire(page: Page) {
  await page.context().clearCookies();
  // 切れる前に始まった読み込みが残っていると、戻っても読み直さないことがある。
  await expect(async () => {
    await page.evaluate(() =>
      window.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(page.getByText(EXPIRED)).toBeVisible({ timeout: 500 });
  }).toPass();
}

/** ログインの画面だけを、マウスでもキーボードでも使える。 */
async function expectOnlyLogin(page: Page) {
  await expect(loginHeading(page)).toBeFocused();
  // 読み上げに出るのは、ログインの画面だけ。
  await expect(page.getByRole("heading")).toHaveCount(1);
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(button(page, /user1@example\.com/)).toBeVisible();
  const buttons = page.getByRole("button");
  const count = await buttons.count();
  // 端まで進むと、最初に戻る。
  for (let index = 0; index <= count; index += 1) {
    await page.keyboard.press("Tab");
    await expect(buttons.nth(index % count)).toBeFocused();
  }
  await page.keyboard.press("Escape");
  await expect(page.getByText(EXPIRED)).toBeVisible();
}

test("保存するときに切れていても、ログインすると入力が残っていて、保存できる", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  await page.goto(`/events/new?day=${day()}`);
  await page.getByLabel("予定名").fill("期限切れの健診");
  await page.getByLabel("メモ").fill("保険証を持っていく");
  await page.context().clearCookies();
  await button(page, "保存").click();

  await expect(page.getByText(EXPIRED)).toBeVisible();
  await expectOnlyLogin(page);
  await logIn(page);

  await expect(button(page, "保存")).toBeFocused();
  await expect(page.getByLabel("予定名")).toHaveValue("期限切れの健診");
  await expect(page.getByLabel("メモ")).toHaveValue("保険証を持っていく");
  await expect(page.getByText("保存できませんでした")).toBeVisible();

  const saved = page.waitForResponse(
    (response) => response.request().method() === "POST",
  );
  await button(page, "保存").click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const event = await response.json();
  expect(event).toMatchObject({
    title: "期限切れの健診",
    note: "保険証を持っていく",
  });
  await expect(page).not.toHaveURL(/events\/new/);
  await page.request.delete(`${new URL(response.url()).pathname}/${event.id}`);
});

test("カテゴリを選ぶ画面を開いたまま切れても、ログインして続きから使える", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  await page.goto(`/events/new?day=${day()}`);
  await page.getByLabel("予定名").fill("健診");
  await button(page, /^カテゴリ: /).click();
  await button(page, "＋ カテゴリを追加").click();
  const sheet = page.getByRole("dialog", { name: "カテゴリを追加" });
  await sheet.getByLabel("名前").fill("通院");
  await expire(page);

  await expectOnlyLogin(page);
  await logIn(page);

  await expect(sheet.getByLabel("名前")).toBeFocused();
  await expect(sheet.getByLabel("名前")).toHaveValue("通院");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("予定名")).toHaveValue("健診");
  await page.getByLabel("予定名").click();
  await expect(page.getByLabel("予定名")).toBeFocused();
});

test("削除を確かめる画面で切れても、ログインしてもう一度削除できる", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  await createEvents(page, [{ title: "期限切れの予定", startDate: day() }]);
  await page.goto(`/?day=${day()}`);
  await page.getByRole("dialog").getByText("期限切れの予定").click();
  await button(page, "予定を削除").click();
  const dialog = page.getByRole("alertdialog");
  await page.context().clearCookies();
  await button(page, "削除する").click();

  await expect(page.getByText(EXPIRED)).toBeVisible();
  await expectOnlyLogin(page);
  await logIn(page);

  await expect(dialog.getByRole("alert")).toContainText("削除できませんでした");
  await expect(button(page, "削除する")).toBeFocused();
  await button(page, "削除する").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("期限切れの予定")).toHaveCount(0);
});

test("ログインの画面が出ている間に「進む」でシートを開いても、ログインするまで出ない", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  await page.goto(`/events/new?day=${day()}`);
  await button(page, /^カテゴリ: /).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expire(page);

  await page.goForward();
  await expect
    .poll(() => page.evaluate(() => JSON.stringify(history.state)))
    .toContain("formSheet");
  await expectOnlyLogin(page);
  await expect(page.locator("[role=dialog]")).toHaveCount(1);
  await logIn(page);

  const sheet = page.getByRole("dialog", { name: "カテゴリ" });
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(sheet.locator(":focus")).toHaveCount(1);
});

const SECRET = "内緒の予定";

/** 種類を切り替えて、入力を引き継いだ画面にする。 */
async function typeAndSwitch(page: Page) {
  await openCalendar(page, NOW);
  await page.goto(`/events/new?day=${day()}`);
  await page.getByLabel("予定名").fill(SECRET);
  await page.getByRole("radio", { name: "Todo" }).check();
  await expect(page.getByLabel("タイトル")).toHaveValue(SECRET);
}

/** 画面にも、端末に残る履歴にも、前の入力がない。 */
async function expectNoSecret(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const values = await page
    .locator("input, textarea")
    .evaluateAll((fields) =>
      (fields as HTMLInputElement[]).map(({ value }) => value),
    );
  expect(values).not.toContain(SECRET);
  await expect(page.getByText(SECRET)).toHaveCount(0);
  expect(
    await page.evaluate(() => JSON.stringify(window.history.state)),
  ).not.toContain(SECRET);
}

test("切れた後に別の人がログインすると、前の人の入力は「戻る」でも出ない", async ({
  page,
}) => {
  await typeAndSwitch(page);
  await button(page, /^紐づく予定: /).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expire(page);

  await logIn(page, "user2@example.com");

  await expectNoSecret(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  // シートを開いていた間の操作の制限も残らない。
  await page.getByRole("textbox").first().click();
  await expect(page.getByRole("textbox").first()).toBeFocused();
  await page.goBack();
  await expectNoSecret(page);
});

/** 設定に移る。スマホの追加の画面にはメニューがないので、履歴を1つ足して移る。 */
async function openSettings(page: Page) {
  await page.evaluate(() => {
    window.history.pushState({}, "", "/settings");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(button(page, "ログアウト")).toBeVisible();
}

for (const [who, email] of [
  ["同じ人", "user1@example.com"],
  ["別の人", "user2@example.com"],
] as const) {
  test(`自分でログアウトすると、${who}がログインして「戻る」で開いても、入力は出ない`, async ({
    page,
  }) => {
    await typeAndSwitch(page);
    await openSettings(page);
    await button(page, "ログアウト").click();
    await logIn(page, email);
    await expect(button(page, "ログアウト")).toBeVisible();

    await page.goBack();

    await expect(page).not.toHaveURL(/settings/);
    await expectNoSecret(page);
  });
}

for (const how of ["期限が切れた", "ログアウトした"]) {
  test(`${how}後に別の人がログインしたら、前の人が待たせていた変更は送らない`, async ({
    page,
  }) => {
    await openCalendar(page, NOW);
    await page.goto("/settings");
    await page.getByRole("link", { name: /カテゴリ/ }).click();
    await page.getByRole("radio", { name: "支出" }).check();
    // 並び替えのテストと重ならないように、カテゴリは変えない。
    let answerFirst: () => void = () => {};
    const sent: string[] = [];
    await page.route("**/visibility", async (route) => {
      sent.push(route.request().url());
      if (sent.length === 1) {
        await new Promise<void>((resolve) => {
          answerFirst = resolve;
        });
      }
      await route.fulfill({
        status: 500,
        json: { error: { code: "internal" } },
      });
    });
    const switches = page.getByRole("button", { name: /を非表示にする$/ });
    await expect(switches.nth(1)).toBeVisible();
    const names = await switches.evaluateAll((all) =>
      all.slice(0, 2).map((each) => each.getAttribute("aria-label") ?? ""),
    );
    for (const name of names) {
      await button(page, name).press("Enter");
      await expect(button(page, name)).toHaveCount(0);
    }
    expect(sent).toHaveLength(1);

    if (how === "期限が切れた") {
      await page.context().clearCookies();
      await page.getByRole("radio", { name: "収入" }).check();
      await expect(page.getByText(EXPIRED)).toBeVisible();
    } else {
      await page.goBack();
      await button(page, "ログアウト").click();
    }
    await logIn(page, "user2@example.com");
    answerFirst();
    // 残っていれば、答えが届いてすぐに送る。
    await page.waitForTimeout(500);

    expect(sent).toHaveLength(1);
  });
}
