import { expect, type Locator, type Page, test } from "@playwright/test";
import { chooseCategory } from "./choose-category";
import { createTransactions } from "./create-transactions";
import { makeGroupOfTwo } from "./group-of-two";
import { homeHeading } from "./home";
import { expectPressableSwitches } from "./pressable-areas";

test.use({ timezoneId: "Asia/Tokyo" });

const NOW = "2027-01-14T03:00:00Z";
// 同じDBを使うほかのテストの月に出ないように、幅ごとに別の年を使う。
const inYear = (monthAndDay: string) =>
  `${test.info().project.name.startsWith("mobile") ? 2093 : 2094}-${monthAndDay}`;
const NEW = "/transactions/new";

const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const choice = (page: Page, group: string, name: string) =>
  page
    .getByRole("group", { name: group, exact: true })
    .getByRole("radio", { name, exact: true });
const share = (page: Page, name: string) =>
  page
    .getByRole("definition")
    .and(page.locator(`dt:text-is("${name}の負担") + dd`));

async function pickCategory(page: Page, name: string) {
  await page.getByRole("button", { name: /^カテゴリ: / }).click();
  await page.getByRole("dialog").getByRole("button", { name }).click();
  await expect(button(page, `カテゴリ: ${name}`)).toBeFocused();
}

// 保存の答えを待ち、保存されたものの編集画面を開き直す。
async function saveAndReopen(page: Page) {
  const saved = page.waitForResponse(
    (response) =>
      ["POST", "PUT"].includes(response.request().method()) &&
      response.url().includes("/transactions"),
  );
  await button(page, "保存").click();
  const response = await saved;
  expect(response.ok()).toBe(true);
  const { id } = await response.json();
  await expect(homeHeading(page)).toBeVisible();
  await page.goto(`/transactions/${id}/edit`);
  return id as string;
}

async function openAsTwo(page: Page, names: readonly [string, string]) {
  await page.clock.setFixedTime(new Date(NOW));
  const context = await page.context().browser()?.newContext();
  if (!context) throw new Error("ブラウザがありません");
  await makeGroupOfTwo(page, await context.newPage(), names);
  await context.close();
}

test("3つの分け方の支出を保存し、編集画面で同じ内容になり、削除できる", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  await page.goto(`/?month=${inYear("03")}&day=${inYear("03-11")}`);
  await page.getByRole("link", { name: "この日に追加" }).click();
  await page.getByRole("radio", { name: "支出" }).check();
  await expect(page.getByRole("radio", { name: "支出" })).toBeFocused();
  await expect(field(page, "日付")).toHaveValue(inYear("03-11"));

  // 途中を直しても、カーソルは打った数字の後に残る。
  await field(page, "金額").pressSequentially("501");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("00");
  await page.keyboard.press("Backspace");
  await expect(field(page, "金額")).toHaveValue("5,001");
  expect(
    await field(page, "金額").evaluate(
      (input) => (input as HTMLInputElement).selectionStart,
    ),
  ).toBe(4);
  await chooseCategory(page, "食費");
  await expect(share(page, "たろう")).toHaveText("￥5,001");
  // 二人のグループにだけ出る切り替え。
  await expectPressableSwitches(
    page.getByRole("group", { name: "負担の分け方", exact: true }),
  );
  await field(page, "メモ").fill("記念日");

  // 続けて押しても、1件だけ作る。
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const saved = page.waitForResponse(
    (response) => response.request().method() === "POST",
  );
  await button(page, "保存").dblclick();
  const { id } = await (await saved).json();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(
    `/?month=${inYear("03")}&day=${inYear("03-11")}`,
  );
  expect(posts).toHaveLength(1);

  await page.goto(`/transactions/${id}/edit`);
  await expect(heading(page, "支出を編集")).toBeVisible();
  await expect(field(page, "金額")).toHaveValue("5,001");
  await expect(field(page, "日付")).toHaveValue(inYear("03-11"));
  await expect(choice(page, "カテゴリ", "食費")).toBeChecked();
  await expect(choice(page, "負担の分け方", "一人")).toBeChecked();
  await expect(field(page, "メモ")).toHaveValue("記念日");

  await choice(page, "負担の分け方", "割り勘").check();
  await expect(share(page, "たろう")).toHaveText("￥2,501");
  await saveAndReopen(page);
  await expect(choice(page, "負担の分け方", "割り勘")).toBeChecked();
  await expect(share(page, "はなこ")).toHaveText("￥2,500");

  await choice(page, "負担の分け方", "カスタム").check();
  await field(page, "はなこの負担").fill("２０００円");
  await expect(field(page, "はなこの負担")).toHaveValue("2,000");
  await expect(field(page, "たろうの負担")).toHaveValue("3,001");
  await saveAndReopen(page);
  await expect(choice(page, "負担の分け方", "カスタム")).toBeChecked();
  await expect(field(page, "たろうの負担")).toHaveValue("3,001");
  await expect(field(page, "はなこの負担")).toHaveValue("2,000");

  // 相手の分だけを記録する。
  await field(page, "たろうの負担").fill("0");
  await saveAndReopen(page);
  await expect(field(page, "たろうの負担")).toHaveValue("0");
  await expect(field(page, "はなこの負担")).toHaveValue("5,001");

  await button(page, "支出を削除").click();
  await button(page, "削除する").click();
  await expect(homeHeading(page)).toBeVisible();
  await page.goto(`/transactions/${id}/edit`);
  await expect(page.getByRole("alert")).toHaveText(
    "この記録は削除されています",
  );
});

test("収入を保存し、編集画面で同じ内容になる", async ({ page }) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  await page.goto(`${NEW}?kind=income&day=${inYear("04-25")}`);
  await field(page, "金額").fill("260000");
  await chooseCategory(page, "給与");
  await choice(page, "受け取った人", "はなこ").check();
  await saveAndReopen(page);

  await expect(heading(page, "収入を編集")).toBeVisible();
  await expect(field(page, "金額")).toHaveValue("260,000");
  await expect(field(page, "日付")).toHaveValue(inYear("04-25"));
  await expect(choice(page, "カテゴリ", "給与")).toBeChecked();
  await expect(choice(page, "受け取った人", "はなこ")).toBeChecked();
  await expect(page.getByRole("group", { name: "負担の分け方" })).toBeHidden();

  await button(page, "収入を削除").click();
  await button(page, "削除する").click();
  await expect(homeHeading(page)).toBeVisible();
});

test("幅320pxで、長い名前と大きな金額でも、はみ出さず重ならない", async ({
  page,
}) => {
  await openAsTwo(page, ["あ".repeat(20), "W".repeat(20)]);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(NEW);
  await field(page, "金額").fill("99999999");
  await field(page, "メモ").fill("W".repeat(300));

  for (const method of ["一人", "割り勘", "カスタム"]) {
    await choice(page, "負担の分け方", method).check();
    if (method === "カスタム") {
      await field(page, `${"W".repeat(20)}の負担`).fill("99999999");
    }
    const { width, clipped, boxes } = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      // 種類と分け方の名前、金額は、省略されずに読める。
      clipped: [
        ...document.querySelectorAll<HTMLElement>(
          "fieldset .truncate, form input:not([type=radio], [type=date])",
        ),
      ]
        .filter((element) => element.scrollWidth > element.clientWidth)
        .map((element) => element.textContent),
      boxes: [
        ...document.querySelectorAll(
          "dt, dd, form label:not(fieldset *) > input, form label:not(fieldset *):not(:has(input)), form div > input",
        ),
      ].map((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      }),
    }));
    expect(width).toBe(320);
    // 省略してよいのは、人の名前だけ。
    expect(clipped.filter((text) => !/^(あ|W)+$/.test(text ?? ""))).toEqual([]);
    for (const [index, a] of boxes.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(16);
      expect(a.right).toBeLessThanOrEqual(304);
      for (const b of boxes.slice(index + 1)) {
        const apart =
          a.right <= b.left ||
          b.right <= a.left ||
          a.bottom <= b.top ||
          b.bottom <= a.top;
        expect(apart, `${JSON.stringify(a)} ${JSON.stringify(b)}`).toBe(true);
      }
    }
  }
  // iOSが入力のときに拡大しない大きさにする。
  for (const name of ["金額", "日付", "メモ", `${"W".repeat(20)}の負担`]) {
    const size = await field(page, name).evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    );
    expect(size).toBeGreaterThanOrEqual(16);
  }
});

test("金額の取り消しとやり直しで、入れていない金額にならない", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  await page.goto(NEW);
  const press = async (key: string, input: Locator, value: string) => {
    // 一度に戻る量はブラウザによって違うので、多めに押す。
    for (let count = 0; count < 6; count++) {
      await page.keyboard.press(key);
      await expect(input).toHaveValue(value);
    }
  };
  const check = async (input: Locator) => {
    await input.click();
    await page.keyboard.type("1234");
    await press("ControlOrMeta+z", input, "1,234");
    await press("ControlOrMeta+Shift+z", input, "1,234");
    await input.fill("");
    await page.keyboard.type("5000");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await press("ControlOrMeta+z", input, "50");
    // その後も、続きから入力できる。
    await page.keyboard.type("67");
    await expect(input).toHaveValue("5,067");
    await press("ControlOrMeta+z", input, "5,067");
    await press("ControlOrMeta+Shift+z", input, "5,067");
  };

  await check(field(page, "金額"));
  await choice(page, "負担の分け方", "カスタム").check();
  await check(field(page, "はなこの負担"));
  await expect(field(page, "たろうの負担")).toHaveValue("0");
  await expect(field(page, "金額")).toHaveValue("5,067");
});

test("文字を200%にしても、大きな金額と名前が枠に収まり、横にはみ出さない", async ({
  page,
}) => {
  await openAsTwo(page, ["開発用の利用者", "はなこ"]);
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await page.goto(NEW);
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await field(page, "金額").fill("99999999");

    // 記号と数字の上下がそろい、すべての桁が見える。
    const amount = await field(page, "金額").evaluate((input) => {
      const sign = document.createRange();
      sign.selectNodeContents(
        input.closest(".relative")?.querySelector("[aria-hidden]") as Element,
      );
      const center = ({ top, height }: DOMRect) => top + height / 2;
      const { paddingBottom, borderBottomWidth } = getComputedStyle(input);
      const box = input.getBoundingClientRect();
      const digits =
        box.top +
        (box.height -
          Number.parseFloat(paddingBottom) -
          Number.parseFloat(borderBottomWidth)) /
          2;
      return {
        gap: Math.abs(center(sign.getBoundingClientRect()) - digits),
        hidden: input.scrollWidth - input.clientWidth,
      };
    });
    expect(amount.gap).toBeLessThanOrEqual(2);
    expect(amount.hidden).toBeLessThanOrEqual(0);

    for (const method of ["割り勘", "カスタム"]) {
      await choice(page, "負担の分け方", method).check();
      if (method === "カスタム") {
        await field(page, "開発用の利用者の負担").fill("99999999");
      }
      const result = await page.evaluate(() => {
        const panel = document.querySelector(
          "form .bg-surface.rounded-\\[10px\\]",
        );
        if (!panel) throw new Error("負担額の枠がありません");
        const { left, right } = panel.getBoundingClientRect();
        return {
          page: document.documentElement.scrollWidth - innerWidth,
          outside: [...panel.querySelectorAll("*")].filter((element) => {
            const box = element.getBoundingClientRect();
            return box.left < left || box.right > right;
          }).length,
          hidden: [...panel.querySelectorAll("input")].filter(
            (input) => input.scrollWidth > input.clientWidth,
          ).length,
        };
      });
      expect(result).toEqual({ page: 0, outside: 0, hidden: 0 });
      // 名前は、1文字ずつ折り返さない。
      const name = page.getByText("開発用の利用者の負担", { exact: true });
      expect((await name.boundingBox())?.width).toBeGreaterThan(150);
    }
  }
});

test("「すべてのカテゴリ」と、正しくない負担額は、背景との明るさの比が4.5以上になる", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  await page.goto(NEW);
  const contrast = (target: Locator) =>
    target.evaluate((element) => {
      const luminance = (color: string) => {
        const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? [])
          .slice(0, 3)
          .map((value) => {
            const channel = Number(value) / 255;
            return channel <= 0.04045
              ? channel / 12.92
              : ((channel + 0.055) / 1.055) ** 2.4;
          });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      let behind: Element | null = element;
      while (
        behind &&
        getComputedStyle(behind).backgroundColor === "rgba(0, 0, 0, 0)"
      ) {
        behind = behind.parentElement;
      }
      const text = luminance(getComputedStyle(element).color);
      const background = behind
        ? luminance(getComputedStyle(behind).backgroundColor)
        : 1;
      return (
        (Math.max(text, background) + 0.05) /
        (Math.min(text, background) + 0.05)
      );
    });

  expect(
    await contrast(button(page, "すべてのカテゴリ")),
  ).toBeGreaterThanOrEqual(4.5);
  await field(page, "金額").fill("5000");
  await choice(page, "負担の分け方", "カスタム").check();
  await field(page, "たろうの負担").fill("6000");
  await button(page, "保存").click();
  await expect(field(page, "たろうの負担")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(await contrast(field(page, "たろうの負担"))).toBeGreaterThanOrEqual(
    4.5,
  );
});

test("支出を追加すると詳細とマスと月の合計に出て、メンバーを選ぶと負担額になる", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  const day = inYear("06-22");
  const { group } = await (await page.request.get("/api/me")).json();
  const { categories } = await (
    await page.request.get(`/api/groups/${group.id}/categories?kind=expense`)
  ).json();
  const fixedCosts = `/api/groups/${group.id}/fixed-costs`;
  const fixed = await page.request.post(fixedCosts, {
    data: {
      id: crypto.randomUUID(),
      name: "駐車場",
      amount: 9001,
      categoryId: categories[0].id,
      split: { method: "half" },
      dayOfMonth: 22,
      startMonth: inYear("06"),
    },
  });
  expect(fixed.status()).toBe(201);
  await page.goto(`/?month=${inYear("06")}&view=account-book`);
  const cell = page.getByRole("button", { name: /^6月22日/ });
  const summary = page.getByTestId("month-summary");
  const dialog = page.getByRole("dialog");
  await expect(cell).toContainText("9,001");

  await cell.click();
  await page.getByRole("link", { name: "この日に追加" }).click();
  await expect(choice(page, "追加するもの", "支出")).toBeChecked();
  await expect(field(page, "日付")).toHaveValue(day);
  await field(page, "金額").fill("5000");
  await chooseCategory(page, "食費");
  await choice(page, "負担の分け方", "割り勘").check();
  await field(page, "メモ").fill("昼食");
  const saved = page.waitForResponse(
    (response) => response.request().method() === "POST",
  );
  await button(page, "保存").click();
  const { id } = await (await saved).json();

  const row = dialog.getByRole("link", { name: /昼食/ });
  await expect(row).toContainText("食費・割り勘");
  await expect(dialog.getByText("支出 ￥14,001")).toBeVisible();
  await expect(dialog.getByRole("listitem")).toHaveCount(2);
  // 編集を開いて戻ると、詳細に戻る。
  await row.click();
  await expect(heading(page, "支出を編集")).toBeVisible();
  await page.goBack();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(cell).toContainText("14,001");
  await expect(summary).toContainText("支出￥14,001");

  await choice(page, "表示するメンバー", "はなこ").check();
  await expect(cell).toContainText("7,000");
  await expect(summary).toContainText("支出￥7,000");
  await cell.click();
  await expect(row).toContainText("￥2,500");

  await page.request.delete(`/api/groups/${group.id}/transactions/${id}`);
  const { id: fixedId } = await fixed.json();
  await page.request.delete(`${fixedCosts}/${fixedId}`);
});

// 家計簿の画面だけで使う年。
const inScreenYear = (monthAndDay: string) =>
  `${test.info().project.name.startsWith("mobile") ? 2095 : 2096}-${monthAndDay}`;
const chosenTab = (page: Page, name: string) =>
  expect(choice(page, "表示する内容", name)).toBeChecked();

test("カテゴリ別から明細に進み、編集して戻ると、同じ位置と絞り込みに戻る", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  const remove = await createTransactions(page, [
    ...Array.from({ length: 24 }, (_, index) => ({
      date: inScreenYear(`06-${String(index + 1).padStart(2, "0")}`),
      amount: 1000 + index,
      note: `買い物${index + 1}`,
    })),
    {
      date: inScreenYear("06-10"),
      amount: 98_000,
      note: "家賃",
      category: "住居",
    },
    { kind: "income", date: inScreenYear("06-25"), amount: 260_000 },
  ]);
  await page.goto(`/?month=${inScreenYear("06")}`);
  await page.getByRole("link", { name: "家計簿", exact: true }).click();
  await expect(page).toHaveURL(`/account-book?month=${inScreenYear("06")}`);
  await choice(page, "表示するメンバー", "たろう").check();
  const main = page.getByRole("main");
  await expect(main.getByRole("listitem")).toHaveText([
    /住居.*￥98,000/,
    /食費.*￥24,276/,
  ]);
  await expect(page.getByTestId("month-summary")).toHaveText(
    "支出￥122,276収入￥260,000収支＋￥137,724",
  );

  await main.getByRole("link", { name: /食費/ }).click();
  await chosenTab(page, "明細");
  await expect(main.getByRole("listitem")).toHaveCount(24);
  await expect(main.getByText("合計 ￥24,276")).toBeVisible();
  await expect(main.getByRole("heading", { level: 2 }).first()).toHaveText(
    /^6月24日/,
  );

  // 下の方の行から編集し、保存しても取り消しても、同じ位置に戻る。
  const url = page.url();
  const row = main.getByRole("link", { name: /買い物6/ });
  await row.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const scrollY = () => page.evaluate(() => window.scrollY);
  const position = await scrollY();
  expect(position).toBeGreaterThan(300);
  // カテゴリを押してすぐ同じ場所を押すと、ダブルタップの2回目として無視される。
  await page.waitForTimeout(500);
  await row.click();
  await expect(heading(page, "支出を編集")).toBeVisible();
  expect(await scrollY()).toBe(0);
  await button(page, "キャンセル").click();
  await expect(row).toBeInViewport();
  await expect(page).toHaveURL(url);
  expect(await scrollY()).toBe(position);

  await row.click();
  await expect(field(page, "金額")).toHaveValue("1,005");
  await field(page, "金額").fill("2005");
  const saved = page.waitForResponse(
    (response) => response.request().method() === "PUT",
  );
  await button(page, "保存").click();
  expect((await saved).ok()).toBe(true);
  await expect(row).toContainText("￥2,005");
  await expect(row).toBeInViewport();
  await expect(page).toHaveURL(url);
  expect(await scrollY()).toBe(position);
  await expect(main.getByText("合計 ￥25,276")).toBeAttached();

  // 「戻る」で、カテゴリ別に戻る。
  await page.goBack();
  await chosenTab(page, "カテゴリ別");
  await expect(main.getByRole("listitem")).toHaveCount(2);
  await page.goForward();
  await button(page, "食費の絞り込みを外す").click();
  await expect(main.getByRole("listitem")).toHaveCount(26);
  await expect(choice(page, "表示するメンバー", "たろう")).toBeChecked();

  await remove();
});

test("記録のない月に、メニューの追加から支出を足すと、この画面に戻って出る", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  const path = `/account-book?month=${inScreenYear("08")}`;
  await page.goto(path);
  const main = page.getByRole("main");
  await expect(main.getByRole("status")).toHaveText("この月の記録はありません");
  await expect(main.getByRole("link", { name: "＋ 支出を追加" })).toBeVisible();

  await page
    .getByRole("navigation")
    .getByRole("link", { name: "追加" })
    .click();
  await expect(choice(page, "追加するもの", "支出")).toBeChecked();
  // メニューの追加には、見ている月に関わらず今日が入る。
  await expect(field(page, "日付")).toHaveValue("2027-01-14");
  await field(page, "日付").fill(inScreenYear("08-01"));
  await field(page, "金額").fill("5000");
  await chooseCategory(page, "食費");
  const saved = page.waitForResponse(
    (response) => response.request().method() === "POST",
  );
  await button(page, "保存").click();
  const { id } = await (await saved).json();
  await expect(page).toHaveURL(path);
  await expect(main.getByRole("link", { name: /食費.*￥5,000/ })).toBeVisible();

  const { group } = await (await page.request.get("/api/me")).json();
  await page.request.delete(`/api/groups/${group.id}/transactions/${id}`);
});

test("幅320pxでも、大きな金額と5つのメニューが収まる", async ({ page }) => {
  await openAsTwo(page, ["あ".repeat(20), "W".repeat(20)]);
  const remove = await createTransactions(page, [
    { date: inScreenYear("10-01"), amount: 99_999_999, note: "W".repeat(60) },
    { date: inScreenYear("10-02"), amount: 99_999_999, category: "住居" },
    { date: inScreenYear("10-03"), amount: 1, category: "日用品" },
    { kind: "income", date: inScreenYear("10-03"), amount: 99_999_999 },
  ]);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(`/account-book?month=${inScreenYear("10")}`);
  const main = page.getByRole("main");
  await expect(main.getByRole("listitem")).toHaveCount(3);
  const measure = () =>
    page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      // 画面の外に出た文と、枠に入りきらない文。
      outside: [...document.querySelectorAll("main *, nav a")]
        .filter((element) => {
          const { left, right, width } = element.getBoundingClientRect();
          return width > 0 && (left < 0 || right > innerWidth);
        })
        .map((element) => element.textContent),
      menu: [...document.querySelectorAll<HTMLElement>("nav li")]
        .filter((item) => item.offsetWidth > 0)
        .map((item) => {
          const text = document.createRange();
          text.selectNodeContents(item);
          const box = item.getBoundingClientRect();
          const { left, right, height } = text.getBoundingClientRect();
          return left >= box.left && right <= box.right && height <= 60;
        }),
      summary: (() => {
        const row = document.querySelector("[data-testid=month-summary]");
        return row && row.scrollWidth - row.clientWidth;
      })(),
    }));
  const fits = {
    width: 320,
    outside: [],
    menu: [true, true, true, true, true],
    summary: 0,
  };
  await expect(async () => expect(await measure()).toEqual(fits)).toPass();

  await choice(page, "表示する内容", "明細").check();
  await expect(main.getByRole("heading", { level: 2 })).toHaveCount(2);
  await expect(async () => expect(await measure()).toEqual(fits)).toPass();
  await remove();
});

test("文字を200%にしても、横にはみ出さず、絞り込みの名前は1文字ずつ折り返さない", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  const month = inScreenYear("11");
  const remove = await createTransactions(
    page,
    Array.from({ length: 12 }, (_, index) => ({
      date: `${month}-${10 + index}`,
      amount: 99_999_999,
    })),
  );
  const main = page.getByRole("main");
  const enlarge = () =>
    page.addStyleTag({ content: "html { font-size: 200% }" });
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    await page.goto(`/account-book?month=${month}`);
    await enlarge();
    await expect(main.getByRole("listitem")).toHaveCount(1);
    await expect(async () => expect(await overflow()).toBe(0)).toPass();

    await main.getByRole("link", { name: /食費/ }).click();
    const chip = button(page, "食費の絞り込みを外す");
    await expect(main.getByText("合計 ￥1,199,999,988")).toBeVisible();
    await expect(async () => {
      expect(await overflow()).toBe(0);
      const name = await chip.getByText("食費").evaluate((element) => {
        const text = document.createRange();
        text.selectNodeContents(element);
        return text.getClientRects().length;
      });
      expect(name).toBe(1);
    }).toPass();
  }
  await remove();
});

test("カテゴリを押して選び直すのを繰り返し、読み込み直しても、「戻る」1回で前の画面に戻る", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  const month = inScreenYear("12");
  const remove = await createTransactions(page, [
    { date: `${month}-10`, amount: 1000 },
  ]);
  const main = page.getByRole("main");
  const path = `/account-book?month=${month}`;
  await page.goto(`/?month=${month}`);
  await page.getByRole("link", { name: "家計簿", exact: true }).click();
  for (const reloads of [false, true, true]) {
    // ダブルタップの2回目は、明細にも前の画面にも届かない。
    await main.getByRole("link", { name: /食費/ }).dblclick();
    await expect(main.getByText("合計 ￥1,000")).toBeVisible();
    if (reloads) await page.reload();
    // 見た目の中央を2回押す。
    const box = await main.getByText("カテゴリ別").boundingBox();
    if (!box) throw new Error("切り替えがありません");
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveURL(path);
    await chosenTab(page, "カテゴリ別");
  }
  // 「進む」で絞り込みに戻って外しても、同じ内容は並ばない。
  await page.goForward();
  await button(page, "食費の絞り込みを外す").click();
  await expect(page).toHaveURL(`${path}&tab=entries`);
  await chosenTab(page, "明細");
  await page.goBack();
  await expect(page).toHaveURL(`/?month=${month}`);
  await remove();
});

test("予算を決めると残りが出て、明細から戻れる。幅320pxと200%の文字でもはみ出さない", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  const month = inScreenYear("09");
  const remove = await createTransactions(page, [
    { date: `${month}-10`, amount: 26_000 },
    { date: `${month}-11`, amount: 3000, category: "日用品" },
  ]);
  const main = page.getByRole("main");
  await page.goto(`/account-book?month=${month}`);
  await choice(page, "表示する内容", "予算").check();
  await main.getByRole("link", { name: "予算を決める" }).click();
  await button(page, "＋ カテゴリを追加").click();
  await page.getByRole("dialog").getByRole("button", { name: "食費" }).click();
  await expect(field(page, "食費の予算")).toBeFocused();
  await page.keyboard.type("20000");
  await field(page, "バッファの予算").fill("10000");
  await button(page, "保存").click();

  await expect(page).toHaveURL(`/account-book?month=${month}&tab=budget`);
  await expect(main.getByRole("listitem")).toHaveText([
    /食費.*￥6,000 超過/,
    /バッファ.*日用品.*あと ￥7,000/,
  ]);
  await main.getByRole("link", { name: /食費/ }).click();
  await expect(main.getByText("合計 ￥26,000")).toBeVisible();
  await page.goBack();
  await chosenTab(page, "予算");

  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of [
    `/account-book?month=${month}&tab=budget`,
    `/budgets/${month}`,
  ]) {
    await page.goto(path);
    await expect(main.getByText("バッファ").first()).toBeVisible();
    await expect(async () => expect(await overflow()).toBe(0)).toPass();
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await expect(async () => expect(await overflow()).toBe(0)).toPass();
  }

  // 4つの切り替えの名前は、どの幅でも省略しない。
  await page.goto(`/account-book?month=${inScreenYear("12")}`);
  const tabs = page.getByRole("group", { name: "表示する内容", exact: true });
  for (const width of [320, 375, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const clipped = () =>
      tabs
        .locator("span.truncate")
        .evaluateAll((names) =>
          names
            .filter((name) => name.scrollWidth > name.clientWidth)
            .map((name) => name.textContent),
        );
    await expect(async () => {
      expect(await clipped()).toEqual([]);
      expect(await overflow()).toBe(0);
    }).toPass();
  }
  await page.goto(`/budgets/${month}`);

  // 先の月にも効き続けるので、やめる。
  await button(page, "食費の予算を外す").click();
  await field(page, "バッファの予算").fill("0");
  await button(page, "保存").click();
  await expect(main.getByText("まだ予算がありません")).toBeVisible();
  await remove();
});

// 固定費だけで使う年。先の月にも出続けるので、テストの終わりに必ず消す。
const inFixedCostYear = (monthAndDay: string) =>
  `${test.info().project.name.startsWith("mobile") ? 2085 : 2086}-${monthAndDay}`;
const FIXED_COSTS_TAB = "/account-book?tab=fixed-costs";

async function pickMonth(page: Page, name: string, month: string) {
  const [year = "", number = ""] = month.split("-");
  const selects = page.getByRole("group", { name, exact: true });
  await selects.getByLabel("年").selectOption(year);
  await selects.getByLabel("月").selectOption(number);
}

// 押した後、固定費の書き込みの答えを待つ。
async function pressAndWait(page: Page, name: string, method: string) {
  const answered = page.waitForResponse(
    (response) =>
      response.request().method() === method &&
      response.url().includes("/fixed-costs"),
  );
  await button(page, name).click();
  const response = await answered;
  expect(response.ok()).toBe(true);
  return response;
}

test("毎月31日の家賃が、カレンダー、合計、カテゴリ別に入り、途中の月から変えても前の月は変わらない", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  await page.goto(FIXED_COSTS_TAB);
  await page.getByRole("link", { name: "＋ 固定費を追加" }).click();
  await expect(heading(page, "固定費を追加")).toBeVisible();
  await field(page, "名前").fill("家賃");
  await field(page, "金額").fill("98000");
  // カテゴリを選んだ直後に近くを押すと、ダブルタップの2回目とみなされるので、先に選ぶ。
  await choice(page, "負担の分け方", "割り勘").check();
  await pickCategory(page, "住居");
  await field(page, "毎月の日付").selectOption("31日");
  await pickMonth(page, "いつから", inFixedCostYear("01"));
  await pressAndWait(page, "保存", "POST");
  await expect(page).toHaveURL(FIXED_COSTS_TAB);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("region", { name: "これから始まる固定費" }),
  ).toContainText("家賃");

  // カレンダーでは、31日のない月は月末に出る。
  const summary = page.getByTestId("month-summary");
  const cell = (name: string) =>
    page.getByRole("button", { name: new RegExp(`^${name}`) });
  await page.goto(`/?month=${inFixedCostYear("01")}&view=account-book`);
  await expect(cell("1月31日")).toContainText("98,000");
  await button(page, "次の月").click();
  await expect(cell("2月28日")).toContainText("98,000");
  await expect(summary).toContainText("支出￥98,000");
  await choice(page, "表示するメンバー", "はなこ").check();
  await expect(cell("2月28日")).toContainText("49,000");

  // 4月の詳細から開くと、4月から変える編集になる。
  await page.goto(`/?month=${inFixedCostYear("04")}&view=account-book`);
  await cell("4月30日").click();
  await page.getByRole("dialog").getByRole("link", { name: /家賃/ }).click();
  await expect(heading(page, "固定費を編集")).toBeVisible();
  await field(page, "金額").fill("100000");
  await expect(
    page.getByText("3月までの金額は￥98,000のまま変わりません"),
  ).toBeVisible();
  await pressAndWait(page, "保存", "PUT");
  await expect(page.getByRole("dialog")).toContainText("￥100,000");
  await page.keyboard.press("Escape");
  await expect(cell("4月30日")).toContainText("100,000");
  await button(page, "前の月").click();
  await expect(cell("3月31日")).toContainText("98,000");

  await page.goto(`/account-book?month=${inFixedCostYear("03")}`);
  await expect(main.getByRole("listitem")).toHaveText([/住居.*￥98,000/]);
  await choice(page, "表示する内容", "固定費").check();
  await expect(main.getByRole("listitem")).toContainText("4月から￥100,000");
  await expect(main.getByText("合計 ￥98,000")).toBeVisible();

  // 3月で終わると、4月には出ない。取り消すと、前の変更も戻る。
  await main.getByRole("link", { name: /家賃/ }).click();
  await button(page, "この固定費を終了").click();
  await pickMonth(page, "最後の月", inFixedCostYear("03"));
  await pressAndWait(page, "終了する", "PUT");
  await expect(button(page, "終了を取り消す")).toBeFocused();
  await button(page, "キャンセル").click();
  await button(page, "次の月").click();
  await expect(
    main.getByRole("region", { name: "終了した固定費" }),
  ).toContainText("年3月まで");
  await expect(summary).toContainText("支出￥0");
  await main.getByRole("link", { name: /家賃/ }).click();
  await pressAndWait(page, "終了を取り消す", "PUT");
  await button(page, "キャンセル").click();
  await expect(main.getByText("合計 ￥100,000")).toBeVisible();

  await main.getByRole("link", { name: /家賃/ }).click();
  await button(page, "固定費を削除").click();
  await pressAndWait(page, "削除する", "DELETE");
  await expect(main.getByRole("status")).toHaveText(
    "この月の固定費はありません",
  );
  await expect(summary).toContainText("支出￥0");
});

test("固定費の一覧とフォームは、幅320pxでも、文字を200%にしても、はみ出さない", async ({
  page,
}) => {
  await openAsTwo(page, ["あ".repeat(20), "W".repeat(20)]);
  const { group } = await (await page.request.get("/api/me")).json();
  const { categories } = await (
    await page.request.get(`/api/groups/${group.id}/categories?kind=expense`)
  ).json();
  const path = `/api/groups/${group.id}/fixed-costs`;
  const created = await page.request.post(path, {
    data: {
      id: crypto.randomUUID(),
      name: "W".repeat(100),
      amount: 99_999_999,
      categoryId: categories[0].id,
      split: { method: "half" },
      dayOfMonth: 31,
      startMonth: inFixedCostYear("01"),
    },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  await page.setViewportSize({ width: 320, height: 568 });
  // 横にはみ出した要素と、中身が隠れた選択欄。
  const measure = () =>
    page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      outside: [...document.querySelectorAll("main *")]
        .filter((element) => {
          const { left, right, width } = element.getBoundingClientRect();
          return width > 1 && (left < 0 || right > innerWidth);
        })
        .map(({ textContent }) => textContent),
      clipped: [...document.querySelectorAll("select")].filter(
        (select) => select.scrollWidth > select.clientWidth,
      ).length,
    }));
  const fits = { width: 320, outside: [], clipped: 0 };

  await page.goto(`${FIXED_COSTS_TAB}&month=${inFixedCostYear("01")}`);
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await expect(async () => expect(await measure()).toEqual(fits)).toPass();

  await page.goto(`/fixed-costs/${id}/edit`);
  await expect(field(page, "金額")).toHaveValue("99,999,999");
  await field(page, "金額").fill("99999998");
  await expect(async () => expect(await measure()).toEqual(fits)).toPass();
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await expect(async () => expect(await measure()).toEqual(fits)).toPass();

  await button(page, "この固定費を終了").click();
  await expect(async () => expect(await measure()).toEqual(fits)).toPass();
  // 確認の画面は、中身がはみ出すと横に動く。
  expect(
    await page
      .getByRole("alertdialog")
      .evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth),
  ).toBe(0);

  await page.request.delete(`${path}/${id}`);
});

test("年、月、日付、カテゴリの欄は、キーボードで選んだときに枠が付く", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  const expectOutline = async (target: Locator) => {
    await target.focus();
    await expect(target).toBeFocused();
    await expect(target).toHaveCSS("outline-style", "solid");
    await expect(target).toHaveCSS("outline-width", "2px");
  };
  const category = page.getByRole("button", { name: /^カテゴリ: / });

  await page.goto("/fixed-costs/new");
  await expect(heading(page, "固定費を追加")).toBeVisible();
  await page.keyboard.press("Tab");
  await expectOutline(category);
  await expectOutline(field(page, "毎月の日付"));
  const months = page.getByRole("group", { name: "いつから", exact: true });
  await expectOutline(months.getByLabel("年"));
  await expectOutline(months.getByLabel("月"));

  await page.goto(`${NEW}?kind=expense`);
  await expect(field(page, "日付")).toBeVisible();
  await page.keyboard.press("Tab");
  await expectOutline(button(page, "すべてのカテゴリ"));
  await expectOutline(field(page, "日付"));
});

test("PCでは、家計簿の表示の切り替えの名前が省略されない", async ({ page }) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/account-book");
  await expect(async () =>
    expect(
      await page
        .getByRole("main")
        .locator("header .truncate")
        .evaluateAll((names) =>
          names.map((name) => name.scrollWidth <= name.clientWidth),
        ),
    ).toEqual(Array(7).fill(true)),
  ).toPass();
});

test("よく使うカテゴリは4列に並び、長い名前も枠に収まり、並んでいないものは最後の枠に入る", async ({
  page,
}) => {
  await openAsTwo(page, ["たろう", "はなこ"]);
  const { group } = await (await page.request.get("/api/me")).json();
  const longName = "子どもの習い事と学校で使うもの全部とおやつ";
  expect(longName.length).toBeGreaterThanOrEqual(20);
  const created = await page.request.post(
    `/api/groups/${group.id}/categories`,
    {
      data: { kind: "expense", name: longName.slice(0, 20), color: "pink" },
    },
  );
  expect(created.status()).toBe(201);
  const own = page.viewportSize();
  if (!own) throw new Error("画面の大きさがありません");
  await page.goto(NEW);
  const tiles = page.getByRole("group", { name: "カテゴリ", exact: true });
  await expect(tiles.getByRole("radio")).toHaveCount(7);

  await button(page, "すべてのカテゴリ").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: longName.slice(0, 20) })
    .click();
  await expect(tiles.getByRole("radio")).toHaveCount(7);
  await expect(tiles.getByRole("radio").last()).toBeChecked();
  await expect(button(page, "すべてのカテゴリ")).toBeFocused();

  for (const width of own.width < 768 ? [320, own.width] : [own.width]) {
    await page.setViewportSize({ width, height: own.height });
    const result = await tiles.evaluate((group) => {
      const cells = [...group.querySelectorAll("label > span, button")];
      return {
        page: document.documentElement.scrollWidth - innerWidth,
        columns: new Set(
          cells.map((cell) => Math.round(cell.getBoundingClientRect().left)),
        ).size,
        spilled: cells.filter(
          (cell) =>
            cell.scrollWidth > cell.clientWidth ||
            cell.scrollHeight > cell.clientHeight,
        ).length,
      };
    });
    expect(result).toEqual({ page: 0, columns: 4, spilled: 0 });
  }
});

test.describe("指で操作する端末", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("「カスタム」の負担額を押すと、キーパッドに隠れない位置で打てる", async ({
    page,
  }) => {
    await openAsTwo(page, ["たろう", "はなこ"]);
    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto(NEW);
    const keypad = page.getByRole("group", { name: "金額のキーパッド" });
    const key = (name: string) =>
      keypad.getByRole("button", { name, exact: true });
    for (const name of ["5", "00", "0"]) await key(name).tap();
    await choice(page, "負担の分け方", "カスタム").tap();
    await expect(keypad).toBeHidden();
    await page.evaluate(() => scrollTo(0, 0));

    await page.getByText("はなこの負担").tap();
    await expect(keypad).toBeVisible();
    const [input, keys] = await Promise.all([
      field(page, "はなこの負担").boundingBox(),
      keypad.boundingBox(),
    ]);
    if (!input || !keys) throw new Error("表示されていません");
    expect(input.y + input.height).toBeLessThan(keys.y);
    for (const name of ["2", "00", "0"]) await key(name).tap();
    await expect(field(page, "はなこの負担")).toHaveValue("2,000");
    await expect(field(page, "たろうの負担")).toHaveValue("3,000");
  });
});
