import { expect, type Page, test } from "@playwright/test";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo" });

const NOW = "2027-01-14T03:00:00Z";
const EXPIRED = "ログインの期限が切れました。入力中の内容は残っています";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

/** Accessの期限が切れたときの応答。ヘッダーで伝わらなければ、ログイン画面に転送される。 */
const responses = {
  "401": { status: 401, contentType: "text/html", body: "<!doctype html>" },
  転送: {
    status: 302,
    headers: { Location: "https://team.example.com/cdn-cgi/access/login" },
  },
};

async function typeAndExpire(page: Page, how: keyof typeof responses) {
  await openCalendar(page, NOW);
  await page.goto("/events/new?day=2097-07-10");
  await page.getByLabel("予定名").fill("健診");
  await page.route("**/api/**", (route) => route.fulfill(responses[how]));
  await button(page, "保存").click();
  await expect(page.getByText(EXPIRED)).toBeVisible();
}

for (const how of ["401", "転送"] as const) {
  test(`入力の途中でAccessの期限が切れても、ログインし直すと続けられる（${how}）`, async ({
    page,
    context,
  }) => {
    await typeAndExpire(page, how);

    await button(page, "続きから使う").click();
    await expect(page.getByRole("alert")).toHaveText(
      "まだログインできていません。新しいタブでログインしてください",
    );

    const login = page.getByRole("link", { name: "新しいタブでログイン" });
    const [tab] = await Promise.all([
      context.waitForEvent("page"),
      login.click(),
    ]);
    await expect(
      tab.getByRole("heading", { name: "ログインしました" }),
    ).toBeVisible();
    // もう一度押しても、タブは増えない。
    await login.click();
    await expect(
      tab.getByRole("heading", { name: "ログインしました" }),
    ).toBeVisible();
    expect(context.pages()).toHaveLength(2);

    await page.unroute("**/api/**");
    await button(page, "続きから使う").click();

    await expect(page.getByText(EXPIRED)).toHaveCount(0);
    await expect(page.getByLabel("予定名")).toHaveValue("健診");
    await expect(button(page, "保存")).toBeFocused();
  });
}

test("ログインして元の画面に戻るだけでも、続けられる", async ({ page }) => {
  await typeAndExpire(page, "401");
  await page.unroute("**/api/**");

  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange")),
  );

  await expect(page.getByText(EXPIRED)).toHaveCount(0);
  await expect(page.getByLabel("予定名")).toHaveValue("健診");
});

test("開いたときに期限が切れていたら、「ログイン」を出したままにする", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/api/**", (route) => {
    requests += 1;
    return route.fulfill(responses["401"]);
  });
  await page.goto("/");
  await expect(button(page, "ログイン")).toBeVisible();

  // 読み直しを繰り返していれば、この間に増える。
  await page.waitForTimeout(500);

  expect(requests).toBe(2);
  await expect(button(page, "ログイン")).toBeVisible();
});

test("公開した環境でログアウトすると、Accessのログアウトに移る", async ({
  page,
}) => {
  await openCalendar(page, NOW);
  await page.goto("/settings");
  await page.route("**/api/local-login", (route) =>
    route.fulfill({ status: 404, json: { error: { code: "not_found" } } }),
  );
  await page.route("**/cdn-cgi/access/logout*", (route) =>
    route.fulfill({ contentType: "text/html", body: "ログアウト" }),
  );

  await button(page, "ログアウト").click();

  await page.waitForURL("**/cdn-cgi/access/logout*");
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(
    `${new URL(page.url()).origin}/`,
  );
});
