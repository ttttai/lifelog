import { expect, test } from "@playwright/test";
import { openCalendar } from "./open-calendar";

test.use({ timezoneId: "Asia/Tokyo" });

const NOW = "2027-01-14T03:00:00Z";
const HEADERS = {
  "content-security-policy": [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; "),
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

for (const path of ["/", "/settings"]) {
  test(`画面の応答にセキュリティのヘッダーが付く: ${path}`, async ({
    request,
  }) => {
    const response = await request.get(path);

    expect(response.status()).toBe(200);
    expect(response.headers()).toMatchObject(HEADERS);
  });
}

test("主な画面を開いても、ヘッダーで止められるものがない", async ({ page }) => {
  const violations: string[] = [];
  await page.exposeFunction("reportViolation", (violation: string) =>
    violations.push(violation),
  );
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const { reportViolation } = window as unknown as {
        reportViolation: (violation: string) => void;
      };
      reportViolation(
        `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}`,
      );
    });
  });
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });

  await openCalendar(page, NOW);
  await page.goto("/?day=2097-08-10");
  await expect(page.getByRole("dialog")).toBeVisible();
  // 日付の欄、カテゴリのシート、その中の追加の画面。
  await page.goto("/events/new?day=2097-08-10");
  await page.getByLabel("開始日").click();
  await page.keyboard.press("Escape");
  await button(/^カテゴリ: /).click();
  await button("＋ カテゴリを追加").click();
  await expect(
    page.getByRole("dialog", { name: "カテゴリを追加" }),
  ).toBeVisible();
  for (const path of [
    "/todos",
    "/account-book",
    "/transactions/new",
    "/fixed-costs/new",
    "/settings",
    "/settings/categories",
    "/login-complete",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
  }

  expect(violations).toEqual([]);
});
