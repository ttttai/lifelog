import { defineConfig, devices } from "@playwright/test";

const BASE_URL = "http://localhost:8787";
const SETTINGS = "**/settings.spec.ts";
const CATEGORIES = "**/categories.spec.ts";
const EVENT_CATEGORIES = "**/event-categories.spec.ts";
const INVITATION = "**/invitation.spec.ts";
const SWITCHES = "**/calendar-switches.spec.ts";
const ACCOUNT_BOOK = "**/account-book.spec.ts";
const ASSETS = "**/assets.spec.ts";
const ACCEPTANCE = "**/acceptance.spec.ts";

const chromium = (width: number, height: number) => ({
  ...devices["Desktop Chrome"],
  viewport: { width, height },
});

// iPhoneと同じWebKitで、ブラウザによって違いが出やすい、画面の大きさ、押し方、入力欄と、
// 仕様書の受け入れ条件を確かめる。手元ではブラウザの追加が要るので、CIだけで動かす。
const webkit = (
  name: string,
  testMatch: string | string[],
  dependencies: string[] = [],
) =>
  process.env.CI
    ? [
        {
          name,
          testMatch,
          dependencies,
          use: {
            ...devices["Desktop Safari"],
            viewport: { width: 375, height: 812 },
          },
        },
      ]
    : [];
const webkitCalendar = webkit("webkit", [
  "**/calendar.spec.ts",
  "**/day-sheet.spec.ts",
  "**/calendar-keyboard.spec.ts",
  "**/segmented-control.spec.ts",
  "**/double-tap.spec.ts",
  "**/large-text.spec.ts",
]);
const webkitSwitches = webkit("webkit-switches", SWITCHES, ["switches"]);

export default defineConfig({
  // tests/layer-rulesの*.test.tsは違反の見本なので、実行しない。
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  // CIのログで、時間のかかるテストがわかるようにする。
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "mobile",
      testIgnore: [
        SETTINGS,
        CATEGORIES,
        EVENT_CATEGORIES,
        INVITATION,
        SWITCHES,
        ACCOUNT_BOOK,
        ASSETS,
        ACCEPTANCE,
      ],
      use: chromium(375, 812),
    },
    {
      name: "desktop",
      testIgnore: [
        SETTINGS,
        CATEGORIES,
        EVENT_CATEGORIES,
        INVITATION,
        SWITCHES,
        ACCOUNT_BOOK,
        ASSETS,
        ACCEPTANCE,
      ],
      use: chromium(1280, 800),
    },
    ...webkitCalendar,
    // 設定のテストは同じ利用者の表示名を書き換えるので、幅ごとに順番に実行する。
    {
      name: "mobile-settings",
      testMatch: SETTINGS,
      use: chromium(375, 812),
    },
    {
      name: "desktop-settings",
      testMatch: SETTINGS,
      dependencies: ["mobile-settings"],
      use: chromium(1280, 800),
    },
    // 並び替えは、その間に同じグループにカテゴリが増えると断られるので、幅ごとに順番に実行する。
    {
      name: "mobile-categories",
      testMatch: CATEGORIES,
      use: chromium(375, 812),
    },
    {
      name: "desktop-categories",
      testMatch: CATEGORIES,
      dependencies: ["mobile-categories"],
      use: chromium(1280, 800),
    },
    // カテゴリを足すので、並び替えのテストとは重ねない。
    {
      name: "mobile-event-categories",
      testMatch: EVENT_CATEGORIES,
      dependencies: ["desktop-categories"],
      use: chromium(375, 812),
    },
    {
      name: "desktop-event-categories",
      testMatch: EVENT_CATEGORIES,
      dependencies: ["mobile-event-categories"],
      use: chromium(1280, 800),
    },
    // 招待のテストはグループを消すので、ほかのテストがすべて終わってから動かす。
    {
      name: "mobile-invitation",
      testMatch: INVITATION,
      dependencies: [
        "mobile",
        "desktop",
        "desktop-settings",
        "desktop-event-categories",
        ...webkitCalendar.map(({ name }) => name),
      ],
      use: chromium(375, 812),
    },
    {
      name: "desktop-invitation",
      testMatch: INVITATION,
      dependencies: ["mobile-invitation"],
      use: chromium(1280, 800),
    },
    // 切り替えのテストもグループを消すので、招待の後に動かす。幅はテストの中で変える。
    {
      name: "switches",
      testMatch: SWITCHES,
      dependencies: ["desktop-invitation"],
      use: chromium(375, 812),
    },
    ...webkitSwitches,
    // 二人のグループを作り直すので、切り替えのテストの後に、幅ごとに順番に動かす。
    {
      name: "mobile-account-book",
      testMatch: ACCOUNT_BOOK,
      dependencies: ["switches", ...webkitSwitches.map(({ name }) => name)],
      use: chromium(375, 812),
    },
    {
      name: "desktop-account-book",
      testMatch: ACCOUNT_BOOK,
      dependencies: ["mobile-account-book"],
      use: chromium(1280, 800),
    },
    {
      name: "mobile-assets",
      testMatch: ASSETS,
      dependencies: ["desktop-account-book"],
      use: chromium(375, 812),
    },
    {
      name: "desktop-assets",
      testMatch: ASSETS,
      dependencies: ["mobile-assets"],
      use: chromium(1280, 800),
    },
    // 受け入れ条件のテストもグループを作り直すので、最後に1つずつ動かす。
    {
      name: "mobile-acceptance",
      testMatch: ACCEPTANCE,
      dependencies: ["desktop-assets"],
      use: chromium(375, 812),
    },
    {
      name: "desktop-acceptance",
      testMatch: ACCEPTANCE,
      dependencies: ["mobile-acceptance"],
      use: chromium(1280, 800),
    },
    ...webkit("webkit-acceptance", ACCEPTANCE, ["desktop-acceptance"]),
  ],
  webServer: {
    // 手元のデータを消さないように、専用の場所のDBを毎回作り直す。
    command: "pnpm --filter @lifelog/api run preview:e2e",
    env: { WRANGLER_HIDE_BANNER: "true" },
    url: `${BASE_URL}/api/health`,
    // 起動済みのサーバーは、古いビルドを配信しているかもしれないので使わない。
    reuseExistingServer: false,
  },
});
